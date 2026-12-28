import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { application } from '../server/app.mjs'

const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

async function fixture(t){
  const tmp=resolve('.tmp')
  mkdirSync(tmp,{recursive:true})
  assert.ok(lstatSync(tmp).isDirectory())
  const prefix=join(tmp,'atlas-travel-')
  const folder=mkdtempSync(prefix)
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,folder))
  t.after(async()=>{
    await new Promise(done=>server.close(done))
    db.close()
    assert.ok(resolve(folder).startsWith(prefix))
    rmSync(folder,{recursive:true,force:true})
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  function client(){
    let cookie=''
    return async (path,data,status=200)=>{
      const method=data===undefined?'GET':'POST'
      const response=await fetch(origin+'/api/'+path,{
        method,headers:{cookie,origin,'x-kroniki':'1','content-type':'application/json'},
        body:JSON.stringify(data)
      })
      assert.equal(response.status,status,method+' '+path)
      assert.equal(response.headers.get('cache-control'),'no-store')
      const issued=response.headers.get('set-cookie')
      if(issued)cookie=issued.split(';')[0]
      const body=await response.json()
      if(status>=400)assert.deepEqual(Object.keys(body),['error'])
      return body
    }
  }
  const gm=client()
  await gm('setup',{login:'Mistrz',password:'testowe hasło dla MG'})
  return {gm,client,folder}
}

test('tylko MG odczytuje odległości i tempo podróży, również gdy nie ma jeszcze danych',async t=>{
  const {gm,client,folder}=await fixture(t)
  const credentials={login:'Gracz',password:'testowe hasło gracza'}
  await gm('player',credentials)
  const guest=client(),player=client()
  await player('login',credentials)
  const empty={routes:[],speeds:[]}
  const travel={
    routes:[{from:'Szary Port',to:'Stara Grobla',type:'river',miles:42,page:1}],
    speeds:[{name:'Prom',type:'river',mi:[[15,20],[10,15],[5,10]],km:[[24,32],[16,24],[8,16]]}]
  }
  const version=await gm('version')
  for(const expected of [empty,travel]){
    if(expected===travel)writeFileSync(join(folder,'travel.json'),JSON.stringify({...travel,privateNote:'Tajny bród'}))
    assert.deepEqual(await gm('travel'),expected)
    await guest('travel',undefined,401)
    await player('travel',undefined,403)
    assert.deepEqual(await player('shares'),[])
  }
  assert.deepEqual(await gm('version'),version)
})

test('pozycje drużyny i bohatera wiążą kartę z drugą mapą tylko w wybranej kampanii',async t=>{
  const {gm}=await fixture(t)
  const {id:scope}=await gm('campaign',{name:'Wyprawa'})
  const {id:other}=await gm('campaign',{name:'Patrol'})
  const {file}=await gm('image',{image,map:true})
  const create=(scope,entry)=>gm('entry',{scope,entry})
  const {id:mapTarget}=await create(scope,{kind:'mapa',title:'Plan grobli',images:[{file}]})
  const {id:location}=await create(scope,{kind:'lokacja',title:'Grobla'})
  const {id:hero}=await create(scope,{kind:'bg',title:'Iga'})
  const original={file,x:.6,y:.5,symbol:'town',label:'Szary Port',target:''}
  const {entry:world}=await create('world',{kind:'mapa',title:'Wybrzeże',images:[{file}],markers:[original]})
  const read=async scope=>(await gm('state?scope='+scope)).entries
  const readMap=async scope=>(await read(scope)).find(e=>e.id===world.id)
  assert.deepEqual(await readMap(scope),world)
  const partyPin={file,x:.1,y:.3,symbol:'party',label:'Drużyna',target:location,mapTarget}
  const heroPin={file,x:.2,y:.4,symbol:'hero',label:'Zwiad',target:hero,mapTarget}
  const markers=[original,partyPin,heroPin]
  const {entry:local}=await create(scope,{id:world.id,version:world.version,markers})
  assert.equal(local.scope,scope)
  assert.equal(local.override,true)
  assert.deepEqual((await readMap(scope)).markers,markers)
  const current={id:local.id,version:local.version}
  for(const invalid of [{symbol:'unknown'},{mapTarget:42}]){
    await gm('entry',{scope,entry:{...current,markers:[{...partyPin,...invalid}]}},400)
    assert.deepEqual(await readMap(scope),local)
  }
  const moved=[original,{...partyPin,x:.9},heroPin]
  const {entry:updated}=await create(scope,{...current,markers:moved})
  assert.deepEqual((await readMap(scope)).markers,moved)
  assert.deepEqual(await read('world'),[world])
  assert.deepEqual(await read(other),[world])
  await gm('entry',{scope,action:'revert',entry:{id:updated.id,version:updated.version}})
  assert.deepEqual(await readMap(scope),world)
})
