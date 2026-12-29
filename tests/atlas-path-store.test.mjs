import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from '../server/store.mjs'

const file='a'.repeat(64)+'.jpg',other='b'.repeat(64)+'.jpg'
const route={file,id:'trakt',label:'Trakt',points:[{x:0,y:.5},{x:1,y:.3}]}
const party={file,label:'Drużyna',target:'',symbol:'party',x:.1,y:.8,note:'Postój przy moście'}
const map={kind:'mapa',title:'Szlak',images:[{file},{file:other}],mapRoutes:[route]}

function atlas(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  return createStore(db)
}

test('powiązana trasa przechodzi z planu do przebytej drogi tylko w wybranej kampanii',t=>{
  const store=atlas(t)
  const {id:scope}=store.changeCampaign({name:'Wyprawa'})
  const {id:target}=store.write(scope,{kind:'sesja',title:'Przeprawa'})
  const {entry:world}=store.write('world',map)
  assert.deepEqual(world.mapRoutes,[route])
  const plan={...route,stage:'planned',target}
  const {entry:local}=store.write(scope,{...world,mapRoutes:[plan]})
  assert.deepEqual(local.mapRoutes,[plan])
  const done={...plan,stage:'travelled'}
  const {entry}=store.write(scope,{...local,mapRoutes:[done],markers:[party]})
  assert.deepEqual(store.entry(scope,world.id).mapRoutes,[done])
  assert.deepEqual(store.entry('world',world.id),world)
  assert.throws(()=>store.write(scope,{...local,mapRoutes:[route]}),{status:409})
  assert.deepEqual(store.write(scope,{...entry,mapRoutes:[route]}).entry.mapRoutes,[route])
})

test('błędny status lub odnośnik odrzuca całą zmianę, a obszar nie otrzymuje statusu trasy',t=>{
  const store=atlas(t)
  const {entry}=store.write('world',map)
  const version=store.version()
  for(const patch of [{stage:'done'},{stage:''},{stage:null},{stage:['planned']},{target:42},{target:'x'.repeat(513)}]){
    assert.throws(()=>store.write('world',{...entry,mapRoutes:[{...route,...patch}],markers:[party]}),{status:400})
  }
  assert.equal(store.version(),version)
  assert.deepEqual(store.entry('world',entry.id),entry)
  const region={...route,kind:'region',stage:'planned',target:'port',points:[...route.points,{x:.5,y:.8}]}
  const [saved]=store.write('world',{...entry,mapRoutes:[region]}).entry.mapRoutes
  assert.equal(saved.target,'port')
  assert.ok(!('stage' in saved))
})

test('znacznik drużyny jest unikatowy na każdej planszy, a bohaterowie mogą pozostać razem',t=>{
  const store=atlas(t)
  const hero={...party,symbol:'hero'}
  const markers=[party,{...party,file:other},hero,hero]
  assert.throws(()=>store.write('world',{...map,markers:[party,party]}),{status:400})
  const {entry}=store.write('world',{...map,markers})
  assert.deepEqual(entry.markers,markers)
  assert.throws(()=>store.write('world',{...entry,markers:[...markers,{...party,x:.7}]}),{status:400})
  assert.deepEqual(store.entry('world',entry.id),entry)
})

test('stare duplikaty zachowują notatki, można je stopniowo usunąć, ale nie mnożyć',t=>{
  const store=atlas(t)
  const markers=[party,{...party,x:.4,note:'Odwiedzony obóz'},{...party,x:.7,note:'Wieża'}]
  store.importVault('dolina','Dolina',[{...map,id:'szlak',markers}])
  const old=store.entry('dolina','szlak')
  const {entry}=store.write('dolina',{...old,title:'Szlak północny'})
  assert.deepEqual(entry.markers,markers)
  const {entry:fewer}=store.write('dolina',{...entry,markers:markers.slice(1)})
  assert.deepEqual(fewer.markers,markers.slice(1))
  assert.throws(()=>store.write('dolina',{...fewer,markers}),{status:400})
  const fixed=[markers[1],{...markers[2],symbol:'hero'}]
  assert.deepEqual(store.write('dolina',{...fewer,markers:fixed}).entry.markers,fixed)
})
