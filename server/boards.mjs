import { randomUUID } from 'node:crypto'
import { fail } from './store.mjs'
import { imagePattern } from './images.mjs'

function check(valid,message='Sprawdź dane tablicy.'){
  if(!valid)fail(400,message)
}
function text(value,limit){
  check(typeof value==='string'&&value.length<=limit&&!value.includes('\0'))
  return value
}
function key(value){
  check(text(value,512).trim())
  return value
}
function boardState(state){
  const title=text(state?.title,160).trim()
  check(title,'Podaj nazwę tablicy.')
  check(Array.isArray(state.nodes)&&state.nodes.length<=200,'Tablica może zawierać do 200 elementów.')
  check(Array.isArray(state.edges)&&state.edges.length<=500,'Tablica może zawierać do 500 połączeń.')
  const nodeIds=new Set(),edgeIds=new Set()
  const nodes=state.nodes.map(node=>{
    const id=key(node?.id)
    check(!nodeIds.has(id),'Na tablicy powtarza się identyfikator elementu.')
    nodeIds.add(id)
    const {kind,color,x,y}=node
    check(['card','note','image'].includes(kind))
    check(['gold','red','blue','green','violet'].includes(color))
    check([x,y].every(n=>Number.isFinite(n)&&Math.abs(n)<=100000))
    const item={id,kind,color,x,y}
    if(node.title!==undefined)item.title=text(node.title,160)
    if(node.text!==undefined)item.text=text(node.text,4000)
    // Karta może być tymczasowo w koszu. Zachowaj odnośnik po jej przywróceniu.
    if(kind==='card')item.cardId=key(node.cardId)
    if(kind==='image'){
      check(typeof node.file==='string'&&imagePattern.test(node.file),'Nieprawidłowy plik obrazu.')
      item.file=node.file
    }
    return item
  })
  const edges=state.edges.map(edge=>{
    const id=key(edge?.id)
    check(!edgeIds.has(id),'Na tablicy powtarza się identyfikator połączenia.')
    edgeIds.add(id)
    const {from,to,label}=edge
    check(from!==to&&nodeIds.has(from)&&nodeIds.has(to),'Wybierz dwa różne elementy z tej tablicy.')
    return {id,from,to,label:text(label,120)}
  })
  return {title,nodes,edges}
}

export function createBoards(db,store){
  db.exec(`
    CREATE TABLE IF NOT EXISTS boards(
      scope TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, archived INTEGER NOT NULL,
      updated TEXT NOT NULL, title TEXT NOT NULL, nodes INTEGER NOT NULL, edges INTEGER NOT NULL,
      contents TEXT NOT NULL, PRIMARY KEY(scope,id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS boards_by_scope ON boards(scope,archived,updated DESC);
  `)
  // Lista i zapis kolejnej wersji nie wymagają odczytu poprzedniej zawartości.
  const summaries=db.prepare('SELECT id,rev,archived,updated,title,nodes,edges FROM boards WHERE scope=? ORDER BY archived,updated DESC,rowid DESC')
  const get=db.prepare('SELECT id,rev,archived,updated,contents FROM boards WHERE scope=? AND id=?')
  const revision=db.prepare('SELECT rev,archived FROM boards WHERE scope=? AND id=?')
  const insert=db.prepare('INSERT INTO boards(scope,id,rev,archived,updated,title,nodes,edges,contents) VALUES(?,?,1,0,?,?,?,?,?)')
  const update=db.prepare('UPDATE boards SET rev=rev+1,updated=?,title=?,nodes=?,edges=?,contents=? WHERE scope=? AND id=?')
  const archive=db.prepare('UPDATE boards SET rev=rev+1,updated=?,archived=? WHERE scope=? AND id=?')
  function list(scope){
    store.campaign(key(scope))
    return summaries.all(scope).map(row=>({...row,archived:!!row.archived}))
  }
  function read(scope,id){
    store.campaign(key(scope))
    const row=get.get(scope,key(id))
    if(!row)fail(404,'Brak takiej tablicy.')
    return {id,rev:row.rev,archived:!!row.archived,updated:row.updated,state:JSON.parse(row.contents)}
  }
  function write(scope,{id,rev,op,state}){
    check(['save','archive','restore'].includes(op)&&Number.isSafeInteger(rev)&&rev>=0)
    const create=id===undefined
    if(create){
      check(op==='save'&&rev===0)
      id=randomUUID()
    }else key(id)
    db.exec('BEGIN IMMEDIATE')
    try{
      store.campaign(key(scope))
      if(!create){
        const row=revision.get(scope,id)
        if(!row)fail(404,'Brak takiej tablicy.')
        if(row.rev!==rev)fail(409,'Tablica zmieniła się na innym urządzeniu. Zachowaj swoje zmiany i wczytaj nowszą wersję.')
        if(row.archived&&op!=='restore')fail(409,'Tablica jest w archiwum. Najpierw ją przywróć.')
        if(!row.archived&&op==='restore')fail(409,'Tablica jest już aktywna.')
      }
      const updated=new Date().toISOString()
      if(op==='save'){
        const data=boardState(state)
        const values=[updated,data.title,data.nodes.length,data.edges.length,JSON.stringify(data)]
        if(create)insert.run(scope,id,...values)
        else update.run(...values,scope,id)
      }else archive.run(updated,Number(op==='archive'),scope,id)
      db.exec('COMMIT')
      return {id,rev:rev+1}
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {list,read,write}
}
