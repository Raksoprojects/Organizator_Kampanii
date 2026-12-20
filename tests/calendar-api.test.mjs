import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { application } from '../server/app.mjs'
import { createCalendar } from '../server/calendar.mjs'
import { createStore } from '../server/store.mjs'

const empty={rev:0,today:null,reminders:[]}
const onceOnly={id:'a',title:'Odprawa',text:'Tylko dla MG',day:400,repeat:'once'}
const initial={rev:0,today:400,reminders:[
  onceOnly,
  {id:'b',title:'Jarmark',text:'',day:3_999_999,repeat:'yearly'},
  {id:'c',title:'Patrol',text:'Port',day:799,repeat:'interval',interval:4000}
]}

function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const {id:scope}=store.changeCampaign({name:'Port'})
  return {db,store,scope,calendar:createCalendar(db,store)}
}

test('kalendarze świata i kampanii mają osobne wersje i nie zmieniają wpisów ani wersji katalogu',t=>{
  const {db,store,scope,calendar}=fixture(t)
  const other=store.changeCampaign({name:'Góry'}).id
  store.save(scope,{kind:'wydarzenie',title:'Patrol',status:'planowane',date:'1 KI'})
  const before=store.read(scope),version=store.version()
  assert.deepEqual(calendar.read(scope),empty)
  const saved=calendar.write(scope,initial)
  assert.deepEqual(saved,{...initial,rev:1})
  assert.deepEqual(calendar.read('world'),empty)
  assert.deepEqual(calendar.read(other),empty)
  calendar.write('world',{...empty,today:800})
  assert.deepEqual(calendar.read(other),empty)
  assert.throws(()=>calendar.write(scope,empty),{status:409})
  assert.deepEqual(createCalendar(db,store).read(scope),saved)
  const shifted=calendar.write(scope,{...saved,today:3_999_999,shift:7})
  assert.deepEqual(shifted,{...initial,today:3_999_999,shift:7,rev:2})
  assert.deepEqual(calendar.read(scope),shifted)
  assert.deepEqual(calendar.write(scope,{...empty,rev:2,shift:0}),{...empty,rev:3})
  assert.deepEqual(calendar.read('world'),{...empty,rev:1,today:800})
  assert.deepEqual(store.read(scope),before)
  assert.equal(store.version(),version)
})

test('archiwizacja kampanii blokuje dostęp do kalendarza i zachowuje jego zawartość',t=>{
  const {store,scope,calendar}=fixture(t)
  const saved=calendar.write(scope,initial)
  store.changeCampaign({id:scope,archived:true})
  for(const id of [scope,'brak']){
    assert.throws(()=>calendar.read(id),{status:404})
    assert.throws(()=>calendar.write(id,saved),{status:404})
  }
  store.changeCampaign({id:scope,archived:false})
  assert.deepEqual(calendar.read(scope),saved)
})

test('błędne daty, powtórzenia i inne nieprawidłowe dane nie nadpisują zapisu',t=>{
  const {scope,calendar}=fixture(t)
  const saved=calendar.write(scope,initial)
  const invalid=patch=>assert.throws(()=>calendar.write(scope,{...saved,...patch}),{status:400})
  for(const rev of [-1,1.5,'1',undefined])invalid({rev})
  for(const shift of [null,-1,8,'1',0.5])invalid({shift})
  for(const today of [399,4_000_000,400.5,'400',undefined])invalid({today})
  for(const patch of [
    {id:''},{id:1},{id:'a\0'},{title:' '},{title:'a'.repeat(141)},{text:null},{text:'b'.repeat(2001)},
    {day:null},{day:399},{day:4_000_000},{day:400.5},{repeat:'daily'},{interval:1},
    ...[undefined,0,4001,1.5,'1'].map(interval=>({repeat:'interval',interval}))
  ])invalid({reminders:[{...onceOnly,...patch}]})
  const full=Array.from({length:300},(_,i)=>({...onceOnly,id:String(i),repeat:'interval',interval:1}))
  for(const reminders of [null,{},[null],[onceOnly,onceOnly],[...full,onceOnly]])invalid({reminders})
  assert.deepEqual(calendar.read(scope),saved)
  assert.deepEqual(calendar.write(scope,{...saved,reminders:full}).reminders,full)
})

test('HTTP pozwala tylko MG odczytywać i zmieniać kalendarz',async t=>{
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,'.'))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  let cookie=''
  async function request(path,data,status=200){
    const response=await fetch(origin+'/api/'+path,{
      method:data?'POST':'GET',headers:{cookie,origin,'content-type':'application/json','x-kroniki':'1'},
      body:JSON.stringify(data)
    })
    const issued=response.headers.get('set-cookie')
    if(issued)cookie=issued.split(';')[0]
    const result=await response.json()
    assert.equal(response.status,status,result.error)
    return result
  }
  const path='calendar?scope=world',payload={...initial,scope:'world'}
  await request(path,undefined,401)
  await request('calendar',payload,401)
  await request('setup',{login:'Mistrz',password:'testowe hasło dla MG'})
  assert.deepEqual(await request(path),empty)
  await request('calendar',initial,400)
  assert.deepEqual(await request('calendar',payload),{...initial,rev:1})
  await request('calendar',payload,409)
  assert.deepEqual(await request(path),{...initial,rev:1})
  const player={login:'Gracz',password:'testowe hasło gracza'}
  await request('player',player)
  await request('login',player)
  await request(path,undefined,403)
  await request('calendar',{...empty,rev:1,scope:'world'},403)
  assert.deepEqual(await request('shares'),[])
})
