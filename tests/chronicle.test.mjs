import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from '../server/store.mjs'
import {dateKey,confirmed} from '../public/dates.js'
import {createIndex} from '../public/links.js'

test('data określa chronologię, nigdy status wydarzenia',()=>{
  const keys=['3 Czasu Zbiorów 2523','2523-08-03','03.08.2523','3 Erntezeit 2523'].map(date=>dateKey({date}))
  assert.equal(new Set(keys).size,1)
  assert.ok(keys[0])
  assert.equal(dateKey({date:'1k5 dni po spotkaniu'}),'')
  assert.equal(dateKey({date:'20–23 Czasu Zbiorów 2523'}),'02523-08-20 00:00')
  assert.ok(dateKey({date:'2523-08-04'})>keys[0])
  assert.equal(confirmed({kind:'wydarzenie',date:'2066 KI'}),false)
  assert.equal(confirmed({kind:'sesja',status:'planowana',order:13}),false)
  assert.equal(confirmed({kind:'sesja',status:'rozegrana',order:12}),true)
})
test('wstawienie, przeniesienie i pozycja według daty nie zmieniają kroniki',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const s=createStore(db)
  const {id:scope}=s.changeCampaign({name:'Próba'})
  const add=(title,date,status='planowane',placement={mode:'date'})=>s.write(scope,{title,kind:'wydarzenie',date,placement,status},'save',s.version()).id
  const get=id=>s.entry(scope,id)
  const history=add('Zapis','2523-01-02','potwierdzone')
  const before=get(history)
  const a=add('A','2523-01-01'),b=add('B','2523-01-03'),c=add('C','2523-01-02')
  const d=add('D','po bitwie')
  assert.deepEqual([a,b,c,d].map(id=>get(id).order),[1,3,2,0])
  s.write(scope,{id:d,version:get(d).version,placement:{mode:'after',target:a}},'save',s.version())
  assert.deepEqual([a,b,c,d].map(id=>get(id).order),[1,4,3,2])
  assert.throws(()=>add('Zła grupa','','planowane',{mode:'before',target:history}),{status:400})
  assert.equal(s.read(scope).length,5)
  assert.deepEqual(get(history),before)
})
test('metadane, powiązania sekretów i pinezki zachowują się po ponownym odczycie',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const file='0'.repeat(64)+'.jpg'
  const {id:a}=store.save('world',{kind:'bn',title:'Rybak'})
  const {id:b}=store.save('world',{kind:'lokacja',title:'Młyn'})
  const {id}=store.save('world',{kind:'mapa',title:'Doliny',markers:[{target:a,x:.4,y:.5,label:'Bród',file}],images:[{file,caption:'Szkic'}],reveals:[{condition:'Przeszukano [[Młyn]]',text:'Dowód',unlocked:false}],known:'Pole',gm:'Ukryte'})
  const e=store.entry('world',id)
  assert.equal(e.images[0].file,file)
  assert.deepEqual(createIndex(store.read('world')).links.get(id),new Set([a,b]))
  assert.throws(()=>store.save('world',{...e,images:[{file:'spoza.png'}]}),{status:400})
  assert.throws(()=>store.save('world',{...e,markers:[{x:1.04,y:0,file}]}),{status:400})
})
