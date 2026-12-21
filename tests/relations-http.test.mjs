import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { application } from '../server/app.mjs'

const owner={login:'Mistrz',password:'testowe hasło dla MG'}

async function fixture(t){
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,'.'))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  function client(){
    let cookie=''
    return async function request(path,data,status=200){
      const method=data===undefined?'GET':'POST'
      const response=await fetch(origin+'/api/'+path,{
        method,headers:{cookie,origin,'content-type':'application/json','x-kroniki':'1'},
        body:JSON.stringify(data)
      })
      const issued=response.headers.get('set-cookie')
      if(issued)cookie=issued.split(';')[0]
      const result=await response.json()
      assert.equal(response.status,status,[method,path,result.error].join(' '))
      if(status>=400)assert.deepEqual(Object.keys(result),['error'])
      return result
    }
  }
  const gm=client()
  await gm('setup',owner)
  const {id:scope}=await gm('campaign',{name:'Port'})
  const {id:from}=await gm('entry',{scope:'world',entry:{kind:'bn',title:'Anna'}})
  const {id:to}=await gm('entry',{scope:'world',entry:{kind:'bg',title:'Borys'}})
  const edge={from,to,kind:'parent',note:'Anna ukrywa pochodzenie Borysa.'}
  return {client,gm,scope,route:'relations?scope='+scope,edge}
}

test('HTTP chroni relacje przed gościem i graczem także po udostępnieniu karty',async t=>{
  const {client,gm,scope,route,edge}=await fixture(t)
  const player=client(),guest=client()
  const credentials={login:'Gracz',password:'testowe hasło gracza'}
  const account=await gm('player',credentials)
  await player('login',credentials)
  const saved=await gm('relations',{scope,op:'save',rev:'0:0',edge})
  const {id}=saved.edges[0]
  assert.equal(saved.edges[0].note,edge.note)
  const fragment={title:'Anna',body:'Mieszka w porcie.'}
  const [share]=await gm('publish',{campaignId:scope,entryId:edge.from,playerIds:[account.id],...fragment})
  assert.deepEqual(await player('shares'),[{...fragment,id:share.id,created:share.created}])
  for(const [request,status] of [[guest,401],[player,403]]){
    const denied=await request(route,undefined,status)
    assert.ok(!denied.error.includes(edge.note))
    await request('relations',{scope,op:'delete',rev:saved.rev,id},status)
  }
  assert.deepEqual(await gm(route),saved)
})

test('dwie sesje MG widzą zmiany świata i kampanii, a konflikt i błędne dane zachowują zapis',async t=>{
  const {client,gm,scope,route,edge}=await fixture(t)
  const phone=client()
  await phone('login',owner)
  const initial=await phone(route)
  assert.deepEqual(initial,{rev:'0:0',edges:[],hidden:[]})
  const world=await gm('relations',{scope:'world',op:'save',rev:initial.rev,edge})
  const {id}=world.edges[0]
  assert.deepEqual(world,{rev:'1:0',edges:[{...edge,id,origin:'world'}],hidden:[]})
  const local={...edge,id,kind:'adopt',note:'W Porcie to adopcja.'}
  await phone('relations',{scope,op:'save',rev:initial.rev,edge:local},409)
  assert.deepEqual(await phone(route),world)

  const saved=await phone('relations',{scope,op:'save',rev:world.rev,edge:local})
  assert.deepEqual(saved,{rev:'1:1',edges:[{...local,origin:'override'}],hidden:[]})
  await gm('relations',{scope,op:'delete',rev:world.rev,id},409)
  assert.deepEqual(await gm(route),saved)
  await gm('relations',undefined,400)
  const update={scope,op:'save',rev:saved.rev,edge:local}
  for(const patch of [{rev:1},{edge:{...local,to:edge.from}},{edge:{...local,note:'x'.repeat(2001)}}]){
    await gm('relations',{...update,...patch},400)
  }
  assert.deepEqual(await phone(route),saved)
  const restored=await gm('relations',{scope,op:'revert',rev:saved.rev,id})
  assert.deepEqual(restored,{...world,rev:'1:2'})
  assert.deepEqual(await phone(route),restored)
  assert.deepEqual(await phone('relations?scope=world'),world)
})
