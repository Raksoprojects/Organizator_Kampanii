import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from '../server/store.mjs'
import {atlasSymbols,routeDistance,validMapPoint} from '../public/atlas-model.js'

function atlas(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const images=['Zatoka','Port'].map((caption,i)=>({file:String(i).repeat(64)+'.png',caption}))
  const markers=images.map(({file,caption},i)=>({
    file,label:caption,target:'',x:i,y:1-i,
    ...(i?{layer:'Straż',note:'Tu zaczeka oddział.',symbol:'fort',color:'#a79B58'}:{})
  }))
  const mapRoutes=images.map(({file},i)=>({
    file,id:'trasa-'+i,label:'Droga '+i,layer:'Szlaki',color:'#178cab',note:'Tylko w dzień',
    points:[{x:0,y:0},{x:1,y:.5},{x:1,y:1}]
  }))
  const mapScales=images.map(({file},i)=>({file,unit:i?'m':'km',perWidth:i?300:2.5}))
  const fields={markers,mapRoutes,mapScales}
  const {id}=store.save('world',{kind:'mapa',title:'Okolica',images,...fields})
  const get=(scope='world')=>store.entry(scope,id)
  const edit=(scope,patch)=>store.write(scope,{id,version:get(scope).version,...patch}).entry
  return {db,store,id,images,...fields,get,edit}
}

test('atlas zachowuje stare i nowe pinezki, osobne skale i przebieg tras po edycji opisu i ponownym odczycie',t=>{
  const {db,id,markers,mapRoutes,mapScales,edit}=atlas(t)
  edit('world',{summary:'Przeprawa przy latarni'})
  const entry=createStore(db).entry('world',id)
  assert.deepEqual(entry.markers,markers)
  assert.deepEqual(entry.mapRoutes,mapRoutes)
  assert.deepEqual(entry.mapScales,mapScales)
  assert.equal(entry.summary,'Przeprawa przy latarni')
  const pins=atlasSymbols.map(symbol=>({...markers[0],symbol}))
  assert.deepEqual(edit('world',{markers:pins}).markers,pins)
})

test('plansze rozpoznaje plik, a usunięcie ostatniej kopii czyści tylko jej oznaczenia w bieżącej kampanii',t=>{
  const {store,get,edit,images}=atlas(t)
  const {id:scope}=store.changeCampaign({name:'Pierwsza'})
  const {id:other}=store.changeCampaign({name:'Druga'})
  const world=get()
  assert.deepEqual(get(scope),world)
  edit(scope,{images:[images[1],images[0],images[0]]})
  const reordered=edit(scope,{images:[images[1],images[0]]})
  const remaining=edit(scope,{images:[images[1]]})
  const restored=edit(scope,{images})
  for(const key of ['markers','mapRoutes','mapScales']){
    assert.deepEqual(reordered[key],world[key])
    assert.deepEqual(remaining[key],[world[key][1]])
    assert.deepEqual(restored[key],remaining[key])
  }
  assert.deepEqual(get(),world)
  assert.deepEqual(get(other),world)
  assert.equal(restored.override,true)
  store.save(scope,restored,'revert')
  assert.deepEqual(get(scope),world)
})

test('odczyt wcześniejszej mapy pomija osierocone trasy, skale i pinezki także przed kolejnym zapisem',t=>{
  const {store,get,images}=atlas(t)
  const original=get()
  store.importVault('port','Port',[{...original,images:[images[0]]}])
  for(const row of [store.entry('port',original.id),store.read('port')[0]]){
    for(const key of ['markers','mapRoutes','mapScales'])assert.deepEqual(row[key],[original[key][0]])
  }
})

test('zapis ze starej wersji mapy nie nadpisuje zmian z drugiego urządzenia ani nowszego wpisu świata',t=>{
  const {store,get,edit}=atlas(t)
  const {id:scope}=store.changeCampaign({name:'Pierwsza'})
  const old=get(scope)
  const world=edit('world',{mapRoutes:[]})
  assert.throws(()=>store.write(scope,{...old,mapScales:[]}),{status:409})
  assert.deepEqual(get(scope),world)
  const first=edit(scope,{markers:[]})
  const next=edit(scope,{mapScales:[]})
  const version=store.version()
  assert.throws(()=>store.write(scope,{...first,mapRoutes:old.mapRoutes}),{status:409})
  assert.equal(store.version(),version)
  assert.deepEqual(get(scope),next)
  assert.deepEqual(get(),world)
})

test('błędny styl, punkt lub plik nie zapisuje nawet poprawnej części zmiany mapy',t=>{
  const {store,get,edit,markers:[pin],mapRoutes:[route]}=atlas(t)
  const original=get(),version=store.version()
  const invalid=patch=>assert.throws(()=>edit('world',{title:'Niezapisana',...patch}),{status:400})
  for(const style of [{color:'#abc'},{color:'red'},{layer:'x'.repeat(61)},{note:'x'.repeat(2001)},{file:'błędny.png'}]){
    invalid({markers:[{...pin,...style}]})
    invalid({mapRoutes:[{...route,...style}]})
  }
  for(const point of [null,{x:0},{x:'0',y:0},{x:-.01,y:.1},{x:1,y:1.01},{x:NaN,y:0}]){
    invalid({markers:[point&&{...pin,x:point.x,y:point.y}]})
    invalid({mapRoutes:[{...route,points:[{x:0,y:0},point]}]})
  }
  invalid({markers:[{...pin,symbol:'nieznany'}]})
  invalid({markers:Array(1001).fill(pin)})
  assert.equal(store.version(),version)
  assert.deepEqual(get(),original)
})

test('trasy mają unikatowe identyfikatory, od 2 do 200 punktów oraz limit 100 tras na kartę',t=>{
  const {edit,mapRoutes:[route]}=atlas(t)
  const points=Array.from({length:200},(_,i)=>({x:i/199,y:.4}))
  const routes=Array.from({length:100},(_,i)=>({...route,id:'r_'+i,points:i?points.slice(0,2):points}))
  assert.deepEqual(edit('world',{mapRoutes:routes}).mapRoutes,routes)
  const invalid=mapRoutes=>assert.throws(()=>edit('world',{mapRoutes}),{status:400})
  for(const patch of [{id:''},{id:'A/B'},{id:'r'.repeat(101)},{label:' '},{points:[points[0]]},{points:[...points,points[0]]}]){
    invalid([{...route,...patch}])
  }
  invalid([route,route])
  invalid([...routes,route])
  invalid([null])
  invalid({})
})

test('skala wymaga jednej dodatniej, skończonej długości na planszę oraz jednostki',t=>{
  const {edit,mapScales:[scale]}=atlas(t)
  const invalid=mapScales=>assert.throws(()=>edit('world',{mapScales}),{status:400})
  for(const perWidth of [0,-1,'4',NaN,Infinity,null])invalid([{...scale,perWidth}])
  for(const unit of [' ','x'.repeat(13),42])invalid([{...scale,unit}])
  invalid([scale,scale])
  invalid([null])
  invalid([{...scale,file:'brak'}])
  invalid(null)
})

test('długość trasy sumuje odcinki i uwzględnia proporcje obrazu oraz skalę',()=>{
  const a={x:0,y:0},b={x:1,y:0},c={x:1,y:1}
  assert.ok(validMapPoint(a)&&validMapPoint(c))
  assert.equal(routeDistance([a,b,c],.5,1200),1800)
  assert.equal(routeDistance([a,b,c],2,1200),3600)
  assert.equal(routeDistance([a,c],.75,4),5)
  assert.equal(routeDistance([c,a,a,c],.75),2.5)
  assert.equal(routeDistance([a],1),0)
  assert.equal(routeDistance([],1),0)
  for(const bad of [0,-1,NaN,Infinity]){
    assert.equal(routeDistance([a,b],bad),null)
    assert.equal(routeDistance([a,b],1,bad),null)
  }
  assert.equal(routeDistance([a,{x:1.1,y:1}],1),null)
  assert.equal(routeDistance([a,b,c],1,Number.MAX_VALUE),null)
})
