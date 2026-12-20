import { fail } from './store.mjs'
import { confirmed, isOpen, timelineGroup } from '../public/dates.js'
import { createIndex } from '../public/links.js'
import { draft, recapPatch } from '../public/planner.js'

function check(test){
  if(!test)fail(400,'Sprawdź dane ekranu MG.')
}
function text(value='',limit=512){
  check(typeof value==='string'&&value.length<=limit)
  return value
}
function integer(value,min,max){
  check(Number.isSafeInteger(value)&&value>=min&&value<=max)
  return value
}
function ids(list=[]){
  check(Array.isArray(list)&&list.length<=300&&new Set(list).size===list.length)
  return list.map(id=>{check(!!id);return text(id)})
}
function initiative(value){
  if(value==null)return null
  const {round,current,actors}=value
  check(Array.isArray(actors)&&actors.length<=80)
  const names=new Set()
  const rows=actors.map(a=>{
    check(a&&a.id&&typeof a.name==='string'&&a.name.trim()&&!names.has(a.id))
    names.add(a.id)
    return {id:text(a.id),name:text(a.name,120),initiative:integer(a.initiative,-999,999),
      maxHp:integer(a.maxHp,1,9999),hp:integer(a.hp,0,a.maxHp),cardId:text(a.cardId)}
  })
  check(!current||names.has(current))
  return {round:integer(round,1,9999),current:text(current),actors:rows}
}
export function screenData(input){
  check(input&&typeof input==='object'&&!Array.isArray(input))
  const items=ids(input.items)
  const done=ids(input.done)
  check(done.every(id=>items.includes(id)))
  return {
    items,done,title:text(input.title,350),goal:text(input.goal,5000),date:text(input.date),
    ...(input.dateOrigin===undefined?{}:{dateOrigin:text(input.dateOrigin)}),
    report:text(input.report,200000),gm:text(input.gm,200000),initiative:initiative(input.initiative)
  }
}

// Osobne wersje szkiców. Dopisanie zdania ani zmiana PŻ nie wymusza
// ponownego pobrania wszystkich wpisów kampanii na pozostałych urządzeniach.
export function createScreens(db,store){
  db.exec('CREATE TABLE IF NOT EXISTS screens(scope TEXT,key TEXT,rev INTEGER NOT NULL,contents TEXT,PRIMARY KEY(scope,key))')
  const get=db.prepare('SELECT rev,contents FROM screens WHERE scope=? AND key=?')
  const put=db.prepare('INSERT INTO screens(scope,key,rev,contents) VALUES(?,?,?,?) ON CONFLICT(scope,key) DO UPDATE SET rev=excluded.rev,contents=excluded.contents')
  function read(scope,key){
    store.campaign(scope)
    if(key!=='next'){
      const entry=key&&store.entry(scope,text(key))
      if(!entry||entry.deleted||entry.kind!=='sesja')fail(404,'Nie ma takiej sesji.')
    }
    const row=get.get(scope,key)
    return {rev:row?.rev||0,state:row?.contents?JSON.parse(row.contents):null}
  }
  function write(scope,{key,rev,state,op='save',base,events=[],date}){
    check(['save','plan','finish'].includes(op))
    db.exec('BEGIN IMMEDIATE')
    try{
      const current=read(scope,key)
      if(rev!==current.rev)fail(409,'Ekran MG zmienił się na innym urządzeniu. Twoja wersja pozostała w formularzu.')
      const session=key==='next'?null:store.entry(scope,key)
      if(session&&timelineGroup(session)!=='plany')fail(409,'Ta sesja nie jest już otwartym planem.')
      const data=screenData(state)
      if(session){
        data.dateOrigin??=current.state?.dateOrigin??session.date??''
        if(state.date===undefined)data.date=session.date||''
        if(op==='finish'&&data.dateOrigin!==(session.date||''))fail(409,'Zmieniono datę na karcie sesji. Odśwież ekran i sprawdź datę.')
      }
      let saved=key
      if(op!=='save'){
        if(base!==store.version())fail(409,'Zmieniono wpisy kampanii. Odśwież ekran przed podsumowaniem.')
        if(op==='plan'&&session)fail(400,'Plan jest już zapisany.')
        const rows=store.read(scope).filter(e=>!e.deleted)
        const index=session?null:createIndex(rows)
        const byId=index?.byId??new Map(rows.map(e=>[e.id,e]))
        const items=data.items.map(id=>byId.get(id))
        if(items.some(e=>!e))fail(409,'Jedna z kart zniknęła. Usuń ją z ekranu lub przywróć z kosza.')
        const scene=e=>e.kind==='wydarzenie'&&isOpen(e)&&!confirmed(e)
        const scenes=items.filter(scene), cards=items.filter(e=>!scene(e))
        const order=1+Math.max(0,...rows.filter(e=>e.kind==='sesja').map(e=>e.order||0))
        const entry=session||{kind:'sesja',order,title:data.title.trim()||'Sesja '+order,status:'planowana',
          date:data.date.trim(),body:draft(data.goal.trim(),scenes,cards,index)}
        const related=[...new Set([...(entry.related||[]),...data.items])].filter(id=>id!==entry.id)
        const selected=ids(events)
        if(op==='finish'){
          if(!data.report.trim())fail(400,'Uzupełnij relację z rozegranej sesji.')
          if(selected.some(id=>!scenes.some(e=>e.id===id)))fail(400,'Można potwierdzić tylko otwarte sceny z planu.')
        }else check(!selected.length)
        const patch=op==='finish'?recapPatch(entry,data):{}
        const result=store.save(scope,{...(session?{id:session.id,version:session.version}:entry),related,...patch})
        saved=result.id
        data.dateOrigin=(patch.date??entry.date)||''
        if(selected.length){
          store.transfer(scope,{base:store.version(),to:'historia',sessionId:saved,
            ids:scenes.filter(e=>selected.includes(e.id)).map(e=>e.id),date:text(date).trim()})
        }
        // Unieważnij poprzednią kartę „następnej sesji” również na drugim urządzeniu.
        if(saved!==key)put.run(scope,key,rev+1,null)
      }
      const nextRev=saved===key?rev+1:1
      put.run(scope,saved,nextRev,JSON.stringify(data))
      db.exec('COMMIT')
      return {rev:nextRev,key:saved}
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {read,write}
}
