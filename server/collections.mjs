import {fail} from './store.mjs'

const icons=new Set(['folder','book-open','map','users','scroll','flag','castle','gem','key-round','swords','compass','feather'])

function check(valid,message='Sprawdź dane spisu treści.'){
  if(!valid)fail(400,message)
}
const key=value=>typeof value==='string'&&value.length<=512&&value.trim()&&!value.includes('\0')
const folderId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value)

function validate(folders,previous,entries,scope){
  check(Array.isArray(folders)&&folders.length<=500,'Spis może zawierać do 500 kategorii.')
  const tree=new Map()
  const prior=new Map(previous.map(f=>[f.id,new Set(f.entries)]))
  const added=new Set()
  for(const item of folders){
    check(item&&typeof item==='object'&&!Array.isArray(item))
    const {id,title,parent='',icon='folder',description='',entries=[]}=item
    check(folderId(id)&&!tree.has(id),'Każda kategoria musi mieć własny identyfikator.')
    check(parent===''||folderId(parent),'Sprawdź kategorię nadrzędną.')
    check(key(title)&&title.length<=100,'Podaj nazwę kategorii do 100 znaków.')
    check(typeof description==='string'&&description.length<=1200&&!description.includes('\0'),'Opis kategorii może mieć do 1200 znaków.')
    check(icons.has(icon),'Wybierz ikonę kategorii.')
    check(Array.isArray(entries)&&entries.every(key),'Sprawdź karty w kategorii.')
    check(new Set(entries).size===entries.length,'Karta powtarza się w tej samej kategorii.')
    // Po przywróceniu karty z kosza jej wcześniejsze przypisania znów będą widoczne.
    for(const entry of entries)if(!prior.get(id)?.has(entry))added.add(entry)
    tree.set(id,{id,title:title.trim(),parent,icon,description:description.trim(),entries:[...entries]})
  }
  for(const folder of tree.values()){
    const path=new Set([folder.id])
    for(let id=folder.parent;id;id=tree.get(id).parent){
      check(tree.has(id),'Brakuje kategorii nadrzędnej.')
      check(!path.has(id),'Kategorie nie mogą tworzyć pętli.')
      path.add(id)
      check(path.size<=12,'Spis może mieć do 12 poziomów.')
    }
  }
  if(added.size){
    // Najpierw wspólne karty, potem wersje kampanii. Nie wczytuj treści całej biblioteki.
    const active=new Set()
    for(const row of entries.iterate(scope)){
      if(row.deleted)active.delete(row.id)
      else active.add(row.id)
    }
    for(const id of active)added.delete(id)
    check(!added.size,'Wybrana karta jest niedostępna. Sprawdź kampanię i kosz.')
  }
  return [...tree.values()]
}

export function createCollections(db,store){
  db.exec(`CREATE TABLE IF NOT EXISTS collections(
    scope TEXT PRIMARY KEY, rev INTEGER NOT NULL, folders TEXT NOT NULL
  ) STRICT`)
  const get=db.prepare('SELECT rev,folders FROM collections WHERE scope=?')
  const entries=db.prepare("SELECT id,deleted FROM entries WHERE scope='world' OR scope=? ORDER BY scope='world' DESC")
  const put=db.prepare(`INSERT INTO collections(scope,rev,folders) VALUES(?,?,?)
    ON CONFLICT(scope) DO UPDATE SET rev=excluded.rev,folders=excluded.folders`)
  function read(scope){
    check(key(scope))
    store.campaign(scope)
    const row=get.get(scope)
    return row?{rev:row.rev,folders:JSON.parse(row.folders)}:{rev:0,folders:[]}
  }
  function write(scope,data){
    check(Number.isSafeInteger(data?.rev)&&data.rev>=0)
    db.exec('BEGIN IMMEDIATE')
    try{
      const current=read(scope)
      if(current.rev!==data.rev)fail(409,'Spis treści zmienił się na innym urządzeniu. Wczytaj nowszą wersję.')
      const folders=validate(data.folders,current.folders,entries,scope)
      const rev=current.rev+1
      put.run(scope,rev,JSON.stringify(folders))
      db.exec('COMMIT')
      return {rev,folders}
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {read,write}
}
