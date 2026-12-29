import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeAtlasChange,saveAtlas} from '../public/atlas-save.js'

const route={id:'most',file:'a',label:'Do mostu',stage:'planned',points:[{x:0,y:.3},{x:.5,y:.6}]}
const done={...route,stage:'travelled'}
const otherRoute={...route,id:'brama',label:'Do bramy'}
const party={file:'a',label:'Drużyna',x:0,y:.3,symbol:'party',note:'List od strażnika'}
const arrived={...party,...route.points.at(-1)}
const inn={file:'a',label:'Gospoda',x:.1,y:.3}
const map={id:'dolina',kind:'mapa',images:[{file:'a'},{file:'b'}],version:1,mapRoutes:[route],markers:[party]}
const patch={markers:[arrived],mapRoutes:[done]}

function retry(latest,saved){
  return {
    scope:'dolina',
    api:async()=>({entries:[latest]}),
    persist:async(entry,changes)=>{
      if(entry===map)throw Object.assign(Error(),{status:409})
      assert.equal(entry,latest)
      saved.push(changes)
      return {...entry,...changes}
    },
  }
}

test('po 409 oba pola trafiają do jednego zapisu z nowym indeksem trasy, a nie pinezki',async()=>{
  const latest={...map,version:2,mapRoutes:[otherRoute,route],markers:[party,inn]}
  const saved=[]
  const result=await saveAtlas(retry(latest,saved),map,patch)
  assert.deepEqual(saved,[{mapRoutes:[otherRoute,done],markers:[arrived,inn]}])
  assert.equal(result.index,1)
  assert.equal(result.entry.markers[0].note,party.note)
  assert.deepEqual(latest.markers,[party,inn])
  assert.deepEqual(latest.mapRoutes,[otherRoute,route])
})

test('utworzenie drużyny zachowuje drugą planszę i nie zmienia indeksu trasy',()=>{
  const otherParty={...party,file:'b'}
  const before={...map,markers:undefined}
  const latest={...before,markers:[inn,otherParty]}
  assert.deepEqual(mergeAtlasChange(before,patch,latest),{
    patch:{mapRoutes:[done],markers:[inn,otherParty,arrived]},index:0,
  })
})

test('zmiana trasy, pozycji, notatki lub usunięcie drużyny zatrzymuje cały zapis',async()=>{
  for(const change of [
    {mapRoutes:[{...route,target:'sesja'}]}, {mapRoutes:[]}, {mapRoutes:[done]},
    {markers:[{...party,x:.7}]}, {markers:[{...party,note:'Nowy list'}]}, {markers:[]},
    {images:[{file:'b'}]}, {deleted:true},
  ]){
    const saved=[]
    await assert.rejects(saveAtlas(retry({...map,...change},saved),map,patch),/innym urządzeniu/)
    assert.deepEqual(saved,[])
  }
})

test('drużyna już u celu nie blokuje edycji innej pinezki i nie wraca po ruchu na telefonie',()=>{
  const before={...map,markers:[arrived]}
  const latest={...map,markers:[inn,arrived]}
  assert.deepEqual(mergeAtlasChange(before,patch,latest).patch,{...patch,markers:[inn,arrived]})
  assert.throws(()=>mergeAtlasChange(before,patch,map),/innym urządzeniu/)
})

test('równoczesne dodawanie drużyny na tej samej planszy nie tworzy duplikatu',()=>{
  const before={...map,markers:[]}
  for(const change of [patch,{markers:[arrived]}]){
    assert.throws(()=>mergeAtlasChange(before,change,map),/innym urządzeniu/)
  }
  assert.throws(()=>mergeAtlasChange(map,{markers:[party,arrived]},map))
  assert.throws(()=>mergeAtlasChange({...map,markers:[inn]},{markers:[arrived]},{...map,markers:[party,inn]}))
})

test('nieznane połączenie pól lub dodatkowa edycja innego oznaczenia nie są scalane',()=>{
  assert.throws(()=>mergeAtlasChange(map,{...patch,mapScales:[]},map))
  assert.throws(()=>mergeAtlasChange(map,{...patch,markers:[arrived,inn]},map))
  assert.throws(()=>mergeAtlasChange(map,{...patch,mapRoutes:[done,otherRoute]},map))
})
