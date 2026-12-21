import test from 'node:test'
import assert from 'node:assert/strict'
import {relationSession} from '../public/relation-session.js'
import {neighborhood} from '../public/relation-map.js'

const edge={from:'a',to:'b',kind:'sibling',id:'ab',note:'A'}
const state=(rev,edges=[edge],hidden=[])=>({rev,edges,hidden})
const conflict=()=>Promise.reject(Object.assign(Error('konflikt'),{status:409}))

test('równoległa edycja innej więzi ponawia zapis z aktualną wersją',async()=>{
  let server=state('1:0'),view,writes=[]
  const session=relationSession({scope:'g',active:()=>true,api:(url,data)=>{
    if(!data)return server
    writes.push(data.rev)
    return data.rev===server.rev?state('1:2',[data.edge,server.edges[1]]):conflict()
  }},data=>view=data,()=>false)
  await session.check()
  const second={...edge,id:'cd',from:'c',to:'d'}
  server=state('1:1',[edge,second])
  const edited={...edge,note:'B'}
  await session.save({op:'save',edge:edited})
  assert.deepEqual(writes,['1:0','1:1'])
  assert.deepEqual(view.edges,[edited,second])
})

test('konflikt na tym samym wpisie zachowuje nowszą notatkę, ukrycie i usunięcie',async()=>{
  for(const remote of [state('2:0',[{...edge,note:'inna'}]),state('1:1',[],[edge]),state('2:0',[])]){
    let server=state('1:0'),view,writes=0
    const session=relationSession({scope:'g',active:()=>true,api:(url,data)=>{
      if(!data)return server
      writes++
      return conflict()
    }},data=>view=data,()=>false)
    await session.check()
    server=remote
    await assert.rejects(session.save({op:'delete',id:edge.id}),/innym urządzeniu/)
    assert.equal(writes,1)
    assert.equal(session.busy(),false)
    await session.check()
    assert.deepEqual(view,remote)
  }
})

test('spóźniona odpowiedź na odświeżenie nie cofa zapisu ani nie aktualizuje zamkniętego widoku',async()=>{
  let server=state('0:0',[]),view
  const session=relationSession({scope:'g',active:()=>true,api:(url,data)=>data?state('0:1'):server},data=>view=data,()=>false)
  await session.check()
  const delayed=Promise.withResolvers()
  server=delayed.promise
  const polling=session.check()
  await session.save({op:'save',edge})
  delayed.resolve(state('0:0',[]))
  await polling
  assert.equal(view.rev,'0:1')
  server=state('0:2',[])
  const last=session.check()
  session.stop()
  await last
  assert.equal(view.rev,'0:1')
})

test('diagram respektuje odległość, zachowuje wszystkie połączenia w obrębie wycinka i ogranicza rozmiar',()=>{
  const graph=[edge,{from:'b',to:'c'},{from:'a',to:'d'},{from:'d',to:'b'},{from:'e',to:'f'}]
  assert.deepEqual(neighborhood('a',graph,1),{ids:['a','b','d'],edges:[edge,graph[2],graph[3]],clipped:false})
  assert.deepEqual(neighborhood('a',graph,2,3).clipped,true)
  assert.deepEqual(neighborhood('x',graph).ids,['x'])
  assert.deepEqual(neighborhood('a',graph).ids,['a','b','d','c'])
})
