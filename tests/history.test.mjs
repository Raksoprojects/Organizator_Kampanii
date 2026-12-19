import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createStore } from '../server/store.mjs'
import { chapterOf, dateKey, timelineGroup, placementIndex } from '../public/dates.js'

function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const {id:scope}=store.changeCampaign({name:'Port'})
  const add=info=>store.save(scope,{kind:'wydarzenie',title:'Most',...info}).id
  const get=id=>store.entry(scope,id)
  const transfer=(ids,to,extra={})=>store.transfer(scope,{base:store.version(),ids,to,...extra})
  return {store,scope,add,get,transfer}
}

test('niepewne, dawne i względne daty nie zmieniają statusu',()=>{
  const keys=['2000 przed KI','−300 KI','5 KI','ok. 2300 KI','2301–2304 KI','23 Czasu Zbiorów 2523'].map(date=>dateKey({date}))
  assert.ok(keys.every((x,i)=>x&&(!i||x>keys[i-1])))
  assert.equal(dateKey({date:'pierwszy dzień'}),'')
  assert.equal(dateKey({date:'pierwszy dzień',sortYear:2523}),dateKey({date:'2523 KI'}))
  assert.equal(timelineGroup({kind:'wydarzenie',date:'-300 KI',status:''}),'wydarzenie')
  assert.equal(timelineGroup({kind:'sesja',status:'rozegrana'}),'sesja')
  assert.equal(timelineGroup({kind:'wydarzenie',status:'potwierdzone'}),'historia')
})
test('grupowanie respektuje numer rozdziału i ręczną poprawkę',t=>{
  const {store,scope,add,get}=setup(t)
  const item={kind:'wydarzenie',meta:{rozdzial:['Rozdział VII: Burza']}}
  assert.equal(chapterOf(item),7)
  assert.equal(chapterOf({...item,chapter:2}),2)
  assert.equal(chapterOf({...item,chapter:0}),0)
  assert.equal(placementIndex([{chapter:6},{chapter:7},{chapter:8}],item),2)
  const a=add({chapter:6,order:1}),b=add({chapter:8,order:2})
  const {id}=store.write(scope,{...item,title:'Grzmot',placement:{mode:'date'}},'save',store.version())
  assert.deepEqual([a,id,b].map(k=>get(k).order),[1,2,3])
})
test('przeniesienie grupy zachowuje treść, relacje, prywatność i rozdzielenie sesji',t=>{
  const {store,scope,add,get,transfer}=setup(t)
  const a=add({date:'2100 KI',status:'potwierdzone',order:1})
  const b=add({date:'2500 KI',status:'rozegrane',order:2})
  const sessionId=add({kind:'sesja',status:'rozegrana',order:4})
  const c=add({body:'Zapis',gm:'ukryty',known:'widzieli bramę',status:'propozycja',order:5,chapter:7,date:'o świcie',related:[a],meta:{tylko_mg:true}})
  const d=add({order:6})
  const base=store.version()
  transfer([c,d],'historia',{date:'2300 KI',sessionId})
  assert.deepEqual([a,c,d,b].map(id=>get(id).order),[1,2,3,4])
  assert.equal(get(c).status,'potwierdzone')
  assert.deepEqual(get(c).related,[a,sessionId])
  assert.equal(get(c).gm,'ukryty')
  assert.equal(get(c).known,'widzieli bramę')
  assert.equal(get(c).meta.tylko_mg,true)
  assert.equal(get(sessionId).order,4)
  assert.throws(()=>transfer([a],'wydarzenie',{base}),{status:409})
  const before=store.read(scope)
  assert.throws(()=>transfer([a,sessionId],'wydarzenie'),{status:400})
  assert.deepEqual(store.read(scope),before)
  transfer([c],'wydarzenie')
  assert.equal(get(c).date,'o świcie')
  assert.equal(get(c).status,'propozycja')
  assert.equal(get(c).chapter,7)
  assert.deepEqual(get(c).related,[a])
  transfer([c],'historia',{mode:'before',target:a})
  assert.equal(get(c).order,1)
  assert.equal(get(a).order,2)
})
