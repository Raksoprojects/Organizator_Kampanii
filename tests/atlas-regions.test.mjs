import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from '../server/store.mjs'
import {regionArea,validRegion} from '../public/atlas-model.js'

const a={x:0,y:0},b={x:1,y:0},c={x:1,y:1},d={x:0,y:1}
const square=[a,b,c,d]
const file='d'.repeat(64)+'.jpg'
const region={file,id:'port',label:'Port',kind:'region',points:square}
const crossing=[a,b,d,{x:.8,y:.5}]
const circle=n=>Array.from({length:n},(_,i)=>{
  const angle=i*2*Math.PI/n
  return {x:.5+.45*Math.cos(angle),y:.5+.45*Math.sin(angle)}
})

test('pole obszaru uwzględnia proporcje obrazu, kwadrat skali i wklęsłe granice w obu kierunkach',()=>{
  assert.equal(regionArea(square,.5,20),200)
  assert.equal(regionArea([a,b,c],2,10),100)
  const bay=[a,b,c,{x:.5,y:.5},d]
  for(const boundary of [bay,bay.toReversed()]){
    assert.ok(validRegion(boundary))
    assert.equal(regionArea(boundary,.5,20),150)
  }
  for(const invalid of [0,-1,'1',NaN,Infinity]){
    assert.equal(regionArea(square,invalid),null)
    assert.equal(regionArea(square,1,invalid),null)
  }
  assert.equal(regionArea(square,1,Number.MAX_VALUE),null)
})

test('granica wymaga od 3 do 200 różnych punktów na mapie i dodatniego pola',()=>{
  for(const boundary of [null,{},[],[a,b],[a,b,c,a],[a,b,{x:-.1,y:.3}],
    [a,null,c],[a,b,{x:.5,y:NaN}],[a,b,{x:.5,y:0}],
    [a,{x:.1,y:.3},{x:.3,y:.9}],circle(201)]){
    assert.equal(validRegion(boundary),false)
    assert.equal(regionArea(boundary,1),null)
  }
  assert.ok(validRegion([a,b,d]))
  assert.ok(validRegion([a,{x:.5,y:0},b,c,d]))
  assert.ok(validRegion(circle(200)))
})

test('walidacja sprawdza ostatni odcinek, skrzyżowania, styczność i nakładające się odcinki',()=>{
  for(const boundary of [crossing,[a,c,b,d],[a,b,c,{x:.4,y:0},d],
    [a,b,{x:.6,y:0},c,d],[a,b,c,{x:.7,y:0},{x:.3,y:0},d]]){
    assert.equal(validRegion(boundary),false)
    assert.equal(validRegion(boundary.toReversed()),false)
  }
})

function atlas(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const {entry}=store.write('world',{kind:'mapa',title:'Miasto',images:[{file}],mapRoutes:[region]})
  const write=patch=>store.write('world',{id:entry.id,version:entry.version,...patch}).entry
  return {store,entry,write}
}

test('obszary zapisują powiązania, styl i krycie, pozostawiając zwykłe trasy bez zmian',t=>{
  const {store,entry,write}=atlas(t)
  assert.deepEqual(entry.mapRoutes,[{...region,opacity:25,target:''}])
  const detailed={...region,layer:'Dzielnice',target:'karta-portu',color:'#9F3a34',fill:'#ffeab5',opacity:80,note:'Brama od rzeki'}
  const route={id:'droga',label:'Trakt',file,points:[a,b]}
  const updated=write({mapRoutes:[detailed,route]})
  assert.deepEqual(store.entry('world',entry.id).mapRoutes,[detailed,route])
  const archived=store.write('world',{id:entry.id,version:updated.version,images:[]}).entry
  assert.deepEqual(archived.mapRoutes,[])
})

test('błędne granice, krycie i odnośnik nie zmieniają zapisanej wersji planszy',t=>{
  const {store,entry,write}=atlas(t)
  const version=store.version()
  for(const patch of [{points:crossing},{points:[a,b]},{points:circle(201)},{kind:'other'},
    {label:' '},{target:42},{target:'x'.repeat(513)},{fill:'red'},{fill:'#fff'},
    {opacity:4},{opacity:81},{opacity:10.1},{opacity:'25'},{opacity:null}]){
    assert.throws(()=>write({mapRoutes:[{...region,...patch}]}),{status:400})
  }
  assert.throws(()=>write({mapRoutes:[region,{file,id:region.id,label:'Droga',points:[a,b]}]}),{status:400})
  assert.equal(store.version(),version)
  assert.deepEqual(store.entry('world',entry.id),entry)
  assert.equal(write({mapRoutes:[{...region,opacity:5}]}).mapRoutes[0].opacity,5)
})
