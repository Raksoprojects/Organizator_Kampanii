import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { application } from '../server/app.mjs'

const owner={login:'Mistrz',password:'testowe hasło dla MG'}
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

async function fixture(t){
  const tmp=resolve('.tmp')
  mkdirSync(tmp,{recursive:true})
  assert.ok(lstatSync(tmp).isDirectory())
  const prefix=join(tmp,'atlas-api-')
  const folder=mkdtempSync(prefix)
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,folder))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    db.close()
    assert.ok(resolve(folder).startsWith(prefix))
    rmSync(folder,{recursive:true,force:true})
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  function client(){
    let cookie=''
    return async function request(path,data,status=200){
      const method=data===undefined?'GET':'POST'
      const response=await fetch(origin+'/api/'+path,{
        method,headers:{cookie,origin,'x-kroniki':'1','content-type':'application/json'},
        body:JSON.stringify(data)
      })
      assert.equal(response.status,status,method+' '+path)
      const issued=response.headers.get('set-cookie')
      if(issued)cookie=issued.split(';')[0]
      if(response.headers.get('content-type')==='image/png'){
        assert.equal(response.headers.get('cache-control'),'no-store')
        return Buffer.from(await response.arrayBuffer())
      }
      const result=await response.json()
      if(status>=400)assert.deepEqual(Object.keys(result),['error'])
      return result
    }
  }
  const gm=client()
  await gm('setup',owner)
  const {id:scope}=await gm('campaign',{name:'Port'})
  const {file}=await gm('image',{image})
  const {id:target}=await gm('entry',{scope,entry:{kind:'lokacja',title:'Kryjówka'}})
  const {entry:map}=await gm('entry',{scope,entry:{
    kind:'mapa',title:'Podziemia portu',body:'Wejście od nabrzeża.',gm:'Otwiera je strażnik.',
    images:[{file,caption:'Tajny plan'}],
    markers:[{file,target,label:'Przejście',x:.1,y:.3,symbol:'secret',layer:'Bandyci',note:'Zasadzka o świcie.'}],
    mapRoutes:[{id:'r1',file,label:'Droga ucieczki',layer:'Bandyci',note:'Pod mostem.',color:'#ff8800',
      points:[{x:.1,y:.3},{x:.8,y:.5}]}],
    mapScales:[{file,unit:'m',perWidth:600}]
  }})
  return {gm,client,scope,map,state:'state?scope='+scope,photo:'image?file='+file}
}

test('gracz otrzymuje wyłącznie wskazany tekst, a obraz, pinezki, trasy i uwagi MG pozostają prywatne',async t=>{
  const {gm,client,scope,map,state,photo}=await fixture(t)
  const credentials={login:'Gracz',password:'testowe hasło gracza'}
  const account=await gm('player',credentials)
  const player=client()
  await player('login',credentials)
  const fragment={title:'Przystań',body:map.body}
  const [share]=await gm('publish',{entryId:map.id,campaignId:scope,playerIds:[account.id],...fragment})
  const visible=[{...fragment,id:share.id,created:share.created}]
  assert.deepEqual(await player('shares'),visible)
  assert.deepEqual(await gm(photo),Buffer.from(image.split(',')[1],'base64'))
  const saved=await gm(state)
  for(const [request,status] of [[client(),401],[player,403]]){
    await request(state,undefined,status)
    await request(photo,undefined,status)
    await request('entry',{scope,entry:{id:map.id,version:map.version,markers:[],mapRoutes:[]}},status)
  }
  assert.deepEqual(await gm(state),saved)
  await gm('entry',{scope,entry:{id:map.id,version:map.version,body:'Zmiana prywatna',markers:[]}})
  assert.deepEqual(await player('shares'),visible)
  await gm('revoke',{id:share.id})
  assert.deepEqual(await player('shares'),[])
})

test('telefon MG po konflikcie odczytuje nowszą mapę i aktualizuje skalę z zachowaniem pinezek i trasy',async t=>{
  const {gm,client,scope,map,state}=await fixture(t)
  const phone=client()
  await phone('login',owner)
  const readMap=async request=>(await request(state)).entries.find(e=>e.id===map.id)
  const stale=await readMap(phone)
  assert.deepEqual(stale,map)
  const markers=[{...map.markers[0],x:.5,note:'Straż zmienia wartę.'}]
  const mapRoutes=[{...map.mapRoutes[0],points:[{x:.5,y:.3},{x:.6,y:.4},{x:.8,y:.5}]}]
  const updated=await gm('entry',{scope,entry:{id:map.id,version:map.version,markers,mapRoutes}})
  const mapScales=[{...stale.mapScales[0],perWidth:850}]
  await phone('entry',{scope,entry:{id:stale.id,version:stale.version,mapScales}},409)
  assert.deepEqual(await phone('version'),{version:updated.version})
  const latest=await readMap(phone)
  assert.deepEqual(latest,updated.entry)
  assert.deepEqual(latest.mapScales,map.mapScales)
  await phone('entry',{scope,entry:{id:latest.id,version:latest.version,mapScales}})
  const final=await readMap(gm)
  assert.notEqual(final.version,latest.version)
  assert.deepEqual(final.mapScales,mapScales)
  assert.deepEqual(final.markers,markers)
  assert.deepEqual(final.mapRoutes,mapRoutes)
  assert.deepEqual(await readMap(phone),final)
})
