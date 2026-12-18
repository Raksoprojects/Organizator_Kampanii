import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export const kinds = ['wątek','sesja','wydarzenie','konsekwencja','bn','bg','lokacja','frakcja','przedmiot','stworzenie','sekret','notatka','indeks','źródło','szablon','mapa']
export const fail = (status, message) => { throw Object.assign(new Error(message), {status}) }
function str(value, limit = 512) {
  if (typeof value !== 'string' || value.length > limit) fail(400, 'Nieprawidłowa długość tekstu.')
  return value.trim()
}
const title = name => str(name, 350) || fail(400, 'Podaj nazwę.')
const list = a => [...new Set(a.map(t=>str(t,1024)).filter(Boolean))]
export function openDB(folder) {
  mkdirSync(join(folder,'files'),{recursive:true})
  const db = new DatabaseSync(join(folder, 'kroniki.sqlite'))
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;')
  return db
}
export function createStore(db) {
  db.exec('CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, title TEXT NOT NULL, archived INTEGER DEFAULT 0);'+
    'CREATE TABLE IF NOT EXISTS entries(scope TEXT, id TEXT, contents TEXT, rev INTEGER DEFAULT 1, deleted INTEGER DEFAULT 0, updated TEXT, PRIMARY KEY(scope,id));'+
    "CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value INTEGER); INSERT OR IGNORE INTO settings VALUES ('version',1);")
  const get=(q,...a)=>db.prepare(q).get(...a)
  const run=(q,...a)=>db.prepare(q).run(...a)
  const all=(q,...a)=>db.prepare(q).all(...a)
  const bump=()=>run("UPDATE settings SET value=value+1 WHERE key='version'")
  const version=()=>get("SELECT value FROM settings WHERE key='version'").value
  const campaigns=()=>all('SELECT * FROM campaigns ORDER BY rowid')
  const campaign=id=>id==='world'||get('SELECT id FROM campaigns WHERE id=? AND archived=0',id)||fail(404,'Kampania niedostępna.')
  const record=(scope,id)=>get('SELECT * FROM entries WHERE scope=? AND id=?',scope,id)
  const view=row=>row&&({...JSON.parse(row.contents),scope:row.scope,id:row.id,version:row.scope+'_'+row.rev,deleted:!!row.deleted,updated:row.updated})
  const effective=(scope,id)=>record(scope,id)||record('world',id)
  function read(scope) {
    campaign(scope)
    const result=new Map()
    for(const row of all("SELECT * FROM entries WHERE scope='world' OR scope=? ORDER BY scope='world' DESC",scope)) {
      const e=view(row)
      if(result.has(e.id)) e.override=true
      result.set(row.id,e)
    }
    return [...result.values()].filter(e=>!e.deleted || e.scope===scope)
  }
  function changeCampaign({id,name,archived}) {
    if(!id) {
      id=randomUUID()
      run('INSERT INTO campaigns(id,title) VALUES(?,?)',id,title(name))
    } else {
      if (!get('SELECT id FROM campaigns WHERE id=?',id)) fail(404,'Nie ma tej kampanii.')
      if (typeof archived==='boolean') run('UPDATE campaigns SET archived=? WHERE id=?',+archived,id)
      else run('UPDATE campaigns SET title=? WHERE id=?',title(name),id)
    }
    bump()
    return {id}
  }
  function importVault(scope, name, entries) {
    let count=0
    const insert=db.prepare('INSERT OR IGNORE INTO entries(scope,id,contents) VALUES(?,?,?)')
    db.exec('BEGIN IMMEDIATE')
    try {
      run('INSERT OR IGNORE INTO campaigns(id,title) VALUES(?,?)',scope,title(name))
      for(const row of entries) count+=insert.run(scope,row.id,JSON.stringify(row)).changes
      bump()
      db.exec('COMMIT')
    } catch(e) {db.exec('ROLLBACK');throw e}
    return count
  }
  function save(scope,input,action='save') {
    campaign(scope)
    const id=input.id||randomUUID()
    const old=view(effective(scope,id))
    if(input.id&&!old) fail(404,'Nie odnaleziono wpisu.')
    if(old&&old.version!==input.version) fail(409,'Wpis zmienił się na innym urządzeniu. Zachowaj swój tekst i odśwież widok przed połączeniem zmian.')
    if(action==='revert' && scope!=='world' && record('world',id) && old?.scope===scope) {
      run('DELETE FROM entries WHERE scope=? AND id=?',scope,id)
      bump()
      return {id}
    }
    const e=old?{...old}:{id,meta:{},body:'',path:'',aliases:[],tags:[],related:[],date:'',status:'',next:'',order:0}
    if(action==='save'){
      if(old?.deleted) fail(400,'Najpierw przywróć wpis z kosza.')
      for(const k of ['body','date','status','next','notes','realDate']) if(k in input) {
        const value=input[k]
        if(typeof value!=='string'||value.length>8_000_000) fail(400,'Treść jest za długa.')
        e[k]=value
      }
      if(input.kind!==undefined) e.kind=input.kind
      if(!kinds.includes(e.kind)) fail(400,'Wybierz rodzaj wpisu.')
      e.title=title(input.title??e.title)
      if(input.meta!==undefined) {
        if(!input.meta||typeof input.meta!=='object'||Array.isArray(input.meta)) fail(400,'Metadane powinny być obiektem.')
        e.meta=input.meta
      }
      if(input.order!==undefined) e.order=Number(input.order)||0
      if(input.pinned!==undefined) e.pinned=!!input.pinned
      for(const k of ['aliases','tags','related']) if(k in input) {
        if(!Array.isArray(input[k])) fail(400,'Nieprawidłowa lista.')
        e[k]=list(input[k])
      }
      if(old && old.title!==e.title) e.aliases=list([...(e.aliases||[]),old.title])
      if(input.positions) {
        e.positions={}
        for(const [key,p] of Object.entries(input.positions)) if(/^[a-zA-Z0-9_-]+$/.test(key)&&Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)) e.positions[key]=p
      }
    } else if(old && ['delete','restore'].includes(action)) e.deleted=action==='delete'
    else fail(400,'Niedostępna operacja.')
    const {scope:_,version:__,deleted,updated,...contents}=e
    run('INSERT INTO entries(scope,id,contents,deleted,updated,rev) VALUES(?,?,?,?,?,?) ON CONFLICT(scope,id) DO UPDATE SET contents=excluded.contents, deleted=excluded.deleted, rev=excluded.rev, updated=excluded.updated',scope,id,JSON.stringify(contents),+!!deleted,new Date().toISOString(),version()+1)
    bump()
    return {id}
  }
  return {campaigns,campaign,changeCampaign,importVault,save,read,version,entry:(scope,id)=>{campaign(scope);return view(effective(scope,id))}}
}
