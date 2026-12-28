import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeAtlasChange,saveAtlas} from '../public/atlas-save.js'

const a={label:'Wieża'},b={label:'Brama'},c={label:'Ratusz'}
const map={id:'map',kind:'mapa',images:[{file:'a'}],markers:[a,b],version:'world_2'}
test('układa nowe pinezki obu urządzeń obok siebie i wskazuje nowy indeks',async()=>{
  const latest={...map,version:'world_3',markers:[c,a,b]}
  const item={label:'Zamek'}
  const ctx={scope:'world',api:async()=>({entries:[latest]}),persist:async(entry,patch)=>{
    if(entry===map)throw Object.assign(Error(),{status:409})
    assert.equal(entry,latest)
    return {...entry,...patch}
  }}
  const saved=await saveAtlas(ctx,map,{markers:[a,b,item]})
  assert.deepEqual(saved.entry.markers,[c,a,b,item])
  assert.equal(saved.index,3)
})
test('zmiana innej pinezki i przestawienie kolejności nie nadpisują edycji MG',()=>{
  const latest={...map,markers:[c,a]}
  const edited={label:'Wieża pod mostem'}
  assert.deepEqual(mergeAtlasChange(map,{markers:[edited,b]},latest),{patch:{markers:[c,edited]},index:1})
  assert.deepEqual(mergeAtlasChange(map,{markers:[b]},latest).patch,{markers:[c]})
  assert.throws(()=>mergeAtlasChange(map,{markers:[a]},latest))
  assert.throws(()=>mergeAtlasChange(map,{markers:[b]},{...map,markers:[a,a,b]}))
})
test('nowa trasa przeżywa zmianę pinezek, ale nie zmianę obrazu ani ponowne użycie id',()=>{
  const patch={mapRoutes:[{id:'trakt'}]}
  assert.deepEqual(mergeAtlasChange(map,patch,{...map,markers:[c]}),{patch})
  assert.throws(()=>mergeAtlasChange(map,patch,{...map,images:[]}))
  assert.throws(()=>mergeAtlasChange(map,patch,{...map,...patch}))
  assert.throws(()=>mergeAtlasChange(map,patch,{...map,deleted:true}))
})
test('skale różnych plansz mogą zmienić się jednocześnie',()=>{
  const x={file:'x',unit:'km',perWidth:4},y={file:'y',unit:'m',perWidth:10}
  assert.deepEqual(mergeAtlasChange(map,{mapScales:[x]},{...map,mapScales:[y]}).patch.mapScales,[y,x])
  assert.throws(()=>mergeAtlasChange(map,{mapScales:[x]},{...map,mapScales:[{...x,perWidth:1}]}))
})
