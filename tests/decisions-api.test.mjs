import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { existsSync,linkSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,unlinkSync,writeFileSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { application } from '../server/app.mjs'
import { backupDecisions } from '../server/decisions.mjs'
import { createDemoServer } from '../scripts/demo.mjs'

const owner={login:'Mistrz',password:'testowe hasło dla MG'}

function temporaryFolder(t){
  const tmp=resolve('.tmp')
  mkdirSync(tmp,{recursive:true})
  assert.ok(lstatSync(tmp).isDirectory())
  const prefix=join(tmp,'decisions-tests-')
  const folder=mkdtempSync(prefix)
  t.after(()=>{
    assert.ok(resolve(folder).startsWith(prefix))
    rmSync(folder,{recursive:true,force:true})
  })
  return folder
}

async function listen(server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  return function client(){
    let cookie=''
    return async function request(path,data,status=200){
      const method=data===undefined?'GET':'POST'
      const response=await fetch(origin+'/api/'+path,{
        method,headers:{cookie,origin,'content-type':'application/json','x-kroniki':'1'},
        body:JSON.stringify(data)
      })
      const issued=response.headers.get('set-cookie')
      if(issued)cookie=issued.split(';')[0]
      const result=await response.json()
      assert.equal(response.status,status,[method,path,result.error].join(' '))
      if(status>=400)assert.deepEqual(Object.keys(result),['error'])
      return result
    }
  }
}

async function fixture(t){
  const folder=temporaryFolder(t)
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,folder))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  const client=await listen(server)
  const gm=client()
  await gm('setup',owner)
  const {id:scope}=await gm('campaign',{name:'Port'})
  return {gm,client,folder,root:join(folder,'ustalenia'),scope,route:'decisions?scope='+scope}
}

test('demo po restarcie przywraca przykład z Graufeld i nie korzysta z plików ustaleń',async t=>{
  const folder=temporaryFolder(t)
  const root=join(folder,'ustalenia'),file=join(root,'graufeld.md')
  mkdirSync(root)
  writeFileSync(file,'Dawny zapis demo')
  const scope='graufeld',route='decisions?scope='+scope
  let initial
  for(let run=0;run<2;run++){
    const server=createDemoServer(folder)
    try{
      const client=await listen(server),gm=client()
      const example=await gm(route)
      assert.match(example.text,/P01 · Klucz do wieży/)
      assert.match(example.text,/P02 · Wachta na rzece/)
      assert.match(example.text,/Jost jest bratem Elsy/)
      assert.equal((await gm('decisions?scope=world')).text,'')
      if(run===0){
        initial=example
        const update={scope,rev:example.rev,text:'Zmiana tylko w pamięci'}
        const saved=await gm('decisions',update)
        assert.equal(saved.text,update.text)
        assert.deepEqual(await gm(route),saved)
        await gm('decisions',update,409)
        await gm('decisions',{scope,rev:saved.rev,text:'a\0b'},400)
        await gm('decisions?scope=brak',undefined,404)
      }else assert.deepEqual(example,initial)
    }finally{
      await new Promise(resolve=>server.close(resolve))
    }
    assert.deepEqual(readdirSync(root),['graufeld.md'])
    assert.equal(readFileSync(file,'utf8'),'Dawny zapis demo')
  }
})

test('ustalenia są dostępne wyłącznie dla MG, osobno dla świata i każdej kampanii',async t=>{
  const {gm,client,scope,route,root}=await fixture(t)
  const credentials={login:'Gracz',password:'testowe hasło gracza'}
  const player=client()
  await gm('player',credentials)
  await player('login',credentials)
  const {id:other}=await gm('campaign',{name:'Rzeka'})
  const initial=await gm(route)
  assert.equal(initial.text,'')
  assert.equal(typeof initial.rev,'string')
  assert.deepEqual(await gm(route),initial)
  assert.ok(!existsSync(root))
  const world=await gm('decisions',{scope:'world',rev:initial.rev,text:'Świat'})
  assert.deepEqual(await gm(route),initial)
  const text='# MG\r\n\r\n- Łódź ⚓  \r\n'
  const saved=await gm('decisions',{scope,rev:initial.rev,text})
  assert.deepEqual(saved,{rev:saved.rev,text})
  assert.notEqual(saved.rev,initial.rev)
  assert.equal(readFileSync(join(root,scope+'.md'),'utf8'),text)
  assert.equal(readFileSync(join(root,'world.md'),'utf8'),world.text)
  for(const [request,status] of [[client(),401],[player,403]]){
    await request(route,undefined,status)
    await request('decisions',{scope,rev:saved.rev,text:'zmiana'},status)
    await request('decisions?scope=world',undefined,status)
  }
  assert.deepEqual(await player('shares'),[])
  assert.deepEqual(await gm('decisions?scope='+other),initial)
  assert.deepEqual(await gm('decisions?scope=world'),world)
  assert.deepEqual(await gm(route),saved)
})

test('konflikty między sesjami MG i ręczna edycja pliku nie gubią zmian, a kopia zawiera historię',async t=>{
  const {gm,client,scope,route,folder,root}=await fixture(t)
  const phone=client(),file=join(root,scope+'.md'),history=join(root,'historia')
  await phone('login',owner)
  const initial=await phone(route)
  const target=join(folder,'backup')
  backupDecisions(folder,target)
  assert.ok(!existsSync(target))
  const saved=await gm('decisions',{scope,rev:initial.rev,text:'Port'})
  await phone('decisions',{scope,rev:initial.rev,text:'Stary szkic'},409)
  assert.deepEqual(await phone(route),saved)
  writeFileSync(file,'Most')
  await gm('decisions',{scope,rev:saved.rev,text:'Wieża'},409)
  const edited=await phone(route)
  assert.equal(edited.text,'Most')
  assert.notEqual(edited.rev,saved.rev)
  assert.ok(!existsSync(history))
  const updated=await phone('decisions',{scope,rev:edited.rev,text:'Wieża'})
  assert.deepEqual(await gm(route),updated)
  await gm('decisions',{scope,rev:updated.rev,text:''})
  assert.deepEqual(await gm(route),initial)
  backupDecisions(folder,target)
  for(const dir of [root,join(target,'ustalenia')]){
    assert.deepEqual(readdirSync(dir).sort(),[scope+'.md','historia'].sort())
    assert.equal(readFileSync(join(dir,scope+'.md'),'utf8'),'')
    const copies=join(dir,'historia')
    assert.deepEqual(readdirSync(copies).map(name=>readFileSync(join(copies,name),'utf8')).sort(),['Most','Wieża'])
  }
})

test('nieprawidłowy zakres, treść lub wersja nie tworzy pliku, kampania w archiwum jest niedostępna',async t=>{
  const {gm,scope,route,root}=await fixture(t)
  const {rev}=await gm(route)
  await gm('decisions',undefined,400)
  for(const unsafe of ['','../world','..\\world','a:b','NUL','AUX','com1','x\0y']){
    await gm('decisions?scope='+encodeURIComponent(unsafe),undefined,400)
    await gm('decisions',{scope:unsafe,rev,text:'test'},400)
  }
  for(const patch of [{scope:42},{rev:1},{text:null},{text:'a\0b'},{text:'\ud800'},{text:'ą'.repeat(500_001)}])
    await gm('decisions',{scope,rev,text:'test',...patch},400)
  await gm('decisions?scope=brak',undefined,404)
  await gm('decisions',{scope:'brak',rev,text:'test'},404)
  assert.ok(!existsSync(root))
  const text='ą'.repeat(500_000)
  const saved=await gm('decisions',{scope,rev,text})
  assert.equal((await gm(route)).text,text)
  await gm('campaign',{id:scope,archived:true})
  await gm(route,undefined,404)
  await gm('decisions',{scope,rev:saved.rev,text:''},404)
  assert.equal(readFileSync(join(root,scope+'.md'),'utf8'),text)
})

test('odsyłacze i błędne pliki nie pozwalają odczytać ani nadpisać danych poza ustaleniami',async t=>{
  const {gm,scope,route,folder,root}=await fixture(t)
  const {rev}=await gm(route)
  const outside=join(folder,'inne'),source=join(outside,scope+'.md')
  const file=join(root,scope+'.md'),history=join(root,'historia')
  const linkDirectory=path=>symlinkSync(outside,path,process.platform==='win32'?'junction':'dir')
  mkdirSync(outside)
  writeFileSync(source,'Inny dokument')
  async function denied(){
    await gm(route,undefined,400)
    await gm('decisions',{scope,rev,text:'zmiana'},400)
  }
  linkDirectory(root)
  await denied()
  unlinkSync(root)
  mkdirSync(root)
  linkSync(source,file)
  await denied()
  unlinkSync(file)
  if(process.platform!=='win32'){
    symlinkSync(source,file)
    await denied()
    unlinkSync(file)
  }
  for(const bytes of [Buffer.from([0xff]),Buffer.from('a\0b')]){
    writeFileSync(file,bytes)
    await denied()
    assert.deepEqual(readFileSync(file),bytes)
  }
  writeFileSync(file,'Ustalenia')
  const saved=await gm(route)
  linkDirectory(history)
  await gm('decisions',{scope,rev:saved.rev,text:'zmiana'},400)
  assert.deepEqual(await gm(route),saved)
  assert.deepEqual(readdirSync(root).sort(),[scope+'.md','historia'].sort())
  assert.deepEqual(readdirSync(outside),[scope+'.md'])
  assert.equal(readFileSync(source,'utf8'),'Inny dokument')
  const target=join(folder,'backup')
  backupDecisions(folder,target)
  assert.deepEqual(readdirSync(join(target,'ustalenia')),[scope+'.md'])
})
