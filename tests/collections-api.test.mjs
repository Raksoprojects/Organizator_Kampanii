import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { application } from '../server/app.mjs'
import { createAuth } from '../server/auth.mjs'
import { createCollections } from '../server/collections.mjs'
import { createStore } from '../server/store.mjs'

const empty={rev:0,folders:[]}
const folder=(id,entries=[],parent='')=>({id,title:'Kategoria '+id,parent,icon:'folder',description:'',entries})

function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const collections=createCollections(db,store)
  const {id:campaign}=store.changeCampaign({name:'Zaginiona wyprawa'})
  const {id:other}=store.changeCampaign({name:'Szlak soli'})
  const shared=store.write('world',{kind:'lokacja',title:'Gospoda'}).entry
  const privateCard=store.write(campaign,{kind:'sekret',title:'Dług strażnika'}).entry
  return {db,store,collections,campaign,other,shared,privateCard}
}

test('spis zachowuje kolejność i wiele przypisań bez zmiany kart ani innych kampanii',t=>{
  const {db,store,collections,campaign,other,shared,privateCard}=setup(t)
  const version=store.version()
  const ids=[privateCard.id,shared.id]
  const folders=[folder('b',ids),folder('a',[shared.id],'b'),folder('c',ids.slice().reverse())]
  assert.deepEqual(collections.read(campaign),empty)
  assert.deepEqual(collections.write(campaign,{rev:0,folders}),{rev:1,folders})
  assert.deepEqual(createCollections(db,store).read(campaign),{rev:1,folders})
  for(const scope of ['world',other]){
    assert.throws(()=>collections.write(scope,{rev:0,folders}),{status:400})
    assert.deepEqual(collections.read(scope),empty)
    collections.write(scope,{rev:0,folders:[folder('b',[shared.id])]})
  }
  assert.deepEqual(collections.read(campaign),{rev:1,folders})
  assert.deepEqual(collections.write(campaign,{rev:1,folders:[]}),{rev:2,folders:[]})
  assert.equal(store.version(),version)
  assert.deepEqual(store.entry(campaign,privateCard.id),privateCard)
  assert.deepEqual(store.entry(campaign,shared.id),shared)
})

test('spis odrzuca pętle, błędne pola i duplikaty, a nieudany zapis nie zmienia rewizji',t=>{
  const {collections,campaign,shared}=setup(t)
  const root=folder('root',[shared.id])
  const chain=n=>Array.from({length:n},(_,i)=>folder('f'+i,[],i?'f'+(i-1):''))
  const many=n=>Array.from({length:n},(_,i)=>folder('k'+i))
  const invalid=[
    null,{},[null],[root,root],[folder('a',[],'b')],[folder('a',[],'a')],
    [folder('a',[],'b'),folder('b',[],'c'),folder('c',[],'a')],chain(13),many(501),
    ...[{id:'źródło'},{id:'a/b'},{id:'x'.repeat(81)},{title:' '},{title:'a'.repeat(101)},
      {description:'x'.repeat(1201)},{icon:'brak'},{entries:'a'},{entries:['nie-ma']},
      {entries:[shared.id,shared.id]},{entries:[null]}].map(bad=>[{...root,...bad}])
  ]
  for(const folders of invalid)assert.throws(()=>collections.write(campaign,{rev:0,folders}),{status:400})
  for(const rev of [-1,0.5,'0',undefined])assert.throws(()=>collections.write(campaign,{rev,folders:[]}),{status:400})
  assert.deepEqual(collections.read(campaign),empty)
  const folders=[...chain(12),...many(487),{...root,id:'x'.repeat(80),title:'x'.repeat(100),description:'x'.repeat(1200)}]
  assert.deepEqual(collections.write(campaign,{rev:0,folders}),{rev:1,folders})
})

test('archiwizacja kampanii blokuje dostęp do spisu i zapis zmian',t=>{
  const {store,collections,campaign}=setup(t)
  store.changeCampaign({id:campaign,archived:true})
  assert.throws(()=>collections.read(campaign),{status:404})
  assert.throws(()=>collections.write(campaign,empty),{status:404})
})

test('spis pamięta przypisania kart w koszu i zabrania nowych aż do przywrócenia',t=>{
  const {store,collections,campaign,shared,privateCard}=setup(t)
  const ids=[shared.id,privateCard.id]
  const original=folder('a',ids)
  collections.write(campaign,{rev:0,folders:[original]})
  const deleted=[shared,privateCard].map(e=>store.write(e.scope,e,'delete').entry)
  const renamed={...original,title:'Dawny zajazd'}
  collections.write(campaign,{rev:1,folders:[renamed]})
  for(const id of ids){
    assert.throws(()=>collections.write(campaign,{rev:2,folders:[renamed,folder('b',[id])]}),{status:400})
  }
  assert.deepEqual(collections.read(campaign),{rev:2,folders:[renamed]})
  for(const e of deleted)store.write(e.scope,e,'restore')
  const folders=[renamed,folder('b',ids)]
  assert.deepEqual(collections.write(campaign,{rev:2,folders}),{rev:3,folders})
})

test('tylko MG czyta i zapisuje spis, a spóźniona zmiana z drugiego urządzenia zwraca 409',async t=>{
  const {db,campaign,shared}=setup(t)
  const auth=createAuth(db),password='testowe hasło do spisu'
  const gm=auth.setup('Mistrz',password)
  auth.addPlayer(gm,'Gracz',password)
  const owner=auth.login('Mistrz',password).token,player=auth.login('Gracz',password).token
  const server=createServer(application(db,'.tmp'))
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/collections'
  async function request(token,status,data){
    const headers=token?{cookie:'kroniki='+token}:{}
    const response=data
      ?await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Kroniki':'1'},body:JSON.stringify({scope:campaign,...data})})
      :await fetch(url+'?scope='+encodeURIComponent(campaign),{headers})
    assert.equal(response.status,status)
    assert.equal(response.headers.get('cache-control'),'no-store')
    const result=await response.json()
    if(status>=400){
      assert.deepEqual(Object.keys(result),['error'])
      assert.doesNotMatch(result.error,/Zdrada w gospodzie/)
    }
    return result
  }
  const folders=[{...folder('tropy',[shared.id]),title:'Zdrada w gospodzie'}]
  const old=await request(owner,200)
  assert.deepEqual(old,empty)
  const next=await request(owner,200,{rev:old.rev,folders})
  assert.deepEqual(next,{rev:1,folders})
  for(const [token,status] of [['',401],[player,403]]){
    await request(token,status)
    await request(token,status,{rev:next.rev,folders:[]})
  }
  await request(owner,409,old)
  assert.deepEqual(await request(owner,200),next)
})
