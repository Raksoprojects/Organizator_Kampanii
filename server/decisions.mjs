import { isUtf8 } from 'node:buffer'
import { createHash,randomUUID } from 'node:crypto'
import { closeSync,constants,cpSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,renameSync,rmSync,writeFileSync } from 'node:fs'
import { dirname,join,resolve } from 'node:path'
import { fail } from './store.mjs'

const limit=500_000
const snapshot=text=>({rev:createHash('sha256').update(text).digest('hex'),text})
const empty=snapshot('')

function validate(text){
  if(typeof text!=='string'||text.includes('\0')||!text.isWellFormed())fail(400,'Ustalenia muszą być tekstem UTF-8 bez znaku NUL.')
  if(text.length>limit)fail(400,'Ustalenia mogą mieć do 500 000 znaków.')
}

// Sprawdzaj też katalogi pośrednie, aby nie przechodzić przez dowiązania.
function directory(path,create=false){
  const parent=dirname(path)
  if(path===process.cwd()||path===parent)return true
  if(!directory(parent,create))return false
  const stat=lstatSync(path,{throwIfNoEntry:false})
  if(stat&&!stat.isDirectory())fail(400,'Nieprawidłowy katalog ustaleń.')
  if(!stat&&create)mkdirSync(path,{mode:0o700})
  return !!stat||create
}

function load(file){
  if(!directory(dirname(file)))return null
  const stat=lstatSync(file,{throwIfNoEntry:false})
  if(!stat)return null
  if(!stat.isFile()||stat.nlink>1)fail(400,'Nieprawidłowy plik ustaleń.')
  if(stat.size>limit*3)fail(400,'Plik ustaleń jest za duży.')
  const bytes=readFileSync(file,{flag:constants.O_RDONLY|(constants.O_NOFOLLOW??0)})
  if(!isUtf8(bytes))fail(400,'Zapisz plik ustaleń w kodowaniu UTF-8.')
  const text=bytes.toString('utf8')
  validate(text)
  return snapshot(text)
}

function decisions(store,get,save){
  function check(scope){
    if(typeof scope!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(scope)||/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(scope))
      fail(400,'Nieprawidłowy identyfikator kampanii.')
    store.campaign(scope)
  }
  function read(scope){
    check(scope)
    return get(scope)??empty
  }
  function write(scope,{rev,text}){
    check(scope)
    validate(text)
    if(typeof rev!=='string')fail(400,'Brak wersji ustaleń.')
    const current=()=>{
      const state=get(scope)
      if((state??empty).rev!==rev)fail(409,'Ustalenia zmieniły się. Zachowaj swój tekst i wczytaj nowszą wersję.')
      return state
    }
    const previous=current()
    if(previous?.text===text)return previous
    const next=snapshot(text)
    save(scope,next,previous,current)
    return next
  }
  return {read,write}
}

export function createMemoryDecisions(store){
  const records=new Map()
  return decisions(store,scope=>records.get(scope),(scope,next)=>records.set(scope,next))
}

export function createDecisions(folder,store){
  const root=resolve(folder,'ustalenia')
  const path=scope=>join(root,scope+'.md')
  function save(scope,{text},previous,current){
    const file=path(scope)
    directory(root,true)
    const id=randomUUID(),temp=join(root,id+'.tmp')
    const fd=openSync(temp,'wx',0o600)
    try{
      try{
        writeFileSync(fd,text)
        fsyncSync(fd)
      }finally{closeSync(fd)}
      if(previous){
        const history=join(root,'historia')
        directory(history,true)
        const stamp=new Date().toISOString().replaceAll(':','-')
        writeFileSync(join(history,scope+'_'+stamp+'_'+id+'.md'),previous.text,{flag:'wx',mode:0o600,flush:true})
      }
      // Plik mógł się zmienić w zewnętrznym edytorze podczas zapisu kopii.
      current()
      renameSync(temp,file)
    }catch(error){
      rmSync(temp,{force:true})
      throw error
    }
  }
  return decisions(store,scope=>load(path(scope)),save)
}

export function backupDecisions(folder,target){
  const root=resolve(folder,'ustalenia')
  if(!directory(root))return
  cpSync(root,join(target,'ustalenia'),{recursive:true,filter:path=>{
    const stat=lstatSync(path)
    return stat.isDirectory()||stat.isFile()&&stat.nlink===1&&path.endsWith('.md')
  }})
}
