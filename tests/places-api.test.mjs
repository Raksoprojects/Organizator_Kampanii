import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { application } from '../server/app.mjs'
import { createAuth } from '../server/auth.mjs'
import { createStore } from '../server/store.mjs'
import { extractPlaces } from '../scripts/import-places.mjs'
import { placeReader, placesApi } from '../server/places.mjs'

function fixture(){
  const place={id:'las-1',name:'Dębowy Las',type:'las',aliases:['Stary Bór']}
  const entry={id:'droga',kind:'miejsce',title:'Dębowy Las',summary:'Ławka przy rozwidleniu.',
    facts:{Kupcy:'Złotnicy'},places:['las-1','las-1','dolina'],refs:[{src:'spis',page:21,pageEnd:23}],
    quote:'POZA INDEKSEM'}
  return {
    places:[{id:'dolina',name:'Dolina',type:'kraina'},{...place,parent:'dolina'},
      {id:'studnia',name:'Studnia',type:'miejsce',parent:'las-1'}],
    entries:[
      {id:'pusty',title:'Bez miejsca',summary:'POZA INDEKSEM',places:[]},
      {...entry,id:'sekret',title:'Gospoda',kind:'bn',summary:'Prywatna wskazówka',spoiler:true},
      {...entry,id:'wyprawa',title:'Podróż',kind:'przygoda',summary:'Przeprawa promem.',refs:[{src:'zeszyt'}]},
      entry,
    ],
    sources:[{id:'spis',title:'Księga dróg',short:'Drogi',edition:'1ed',tier:'opis',file:'POZA INDEKSEM'},
      {id:'zeszyt',title:'Zapiski',tier:'inne',campaign:'Przykład'}],
    tiers:{opis:{rank:1,label:'Opis miejsc'}},
  }
}

test('import indeksu deduplikuje miejsca i ogranicza zakres danych',()=>{
  const source=fixture(),before=structuredClone(source)
  const result=extractPlaces(source)
  assert.deepEqual(source,before)
  assert.deepEqual(result,extractPlaces(before))
  assert.deepEqual(result.places[1].aliases,['Stary Bór'])
  assert.equal(result.places[2].parent,'las-1')
  assert.equal(result.topics.length,3)
  assert.deepEqual(result.topics[2].places,['las-1','dolina'])
  assert.deepEqual(result.topics[2].refs,[{src:'spis',page:21,pageEnd:23}])
  assert.doesNotMatch(JSON.stringify(result),/POZA INDEKSEM/)
})

test('podgląd pinezki pomija sekrety, scenariusze i wzmianki o innych miejscach',()=>{
  const data=extractPlaces(fixture())
  const brief=id=>placeReader(data)(new URLSearchParams({id,brief:'1'}))
  assert.deepEqual(brief('las-1'),{name:'Dębowy Las',type:'las',parent:'Dolina',count:3,
    summary:'Ławka przy rozwidleniu.',source:'Drogi',page:21})
  assert.equal(brief('dolina').summary,undefined)
  data.topics.at(-1).spoiler=true
  assert.equal(brief('las-1').summary,undefined)
  data.topics.at(-1).spoiler=false
  data.sources.find(s=>s.id==='spis').scenario=true
  assert.equal(brief('las-1').summary,undefined)
})

test('import odrzuca zduplikowane klucze, cykl w hierarchii i zerwane odnośniki',()=>{
  for(const damage of [
    d=>d.places.push(d.places[0]),
    d=>d.places[0].parent='studnia',
    d=>d.places[2].parent='brak',
    d=>d.entries.push(d.entries[1]),
    d=>d.entries[2].places=['brak'],
    d=>d.entries[2].refs=[{src:'brak'}],
    d=>d.entries=[d.entries[0]],
  ]){
    const data=fixture()
    damage(data)
    assert.throws(()=>extractPlaces(data))
  }
})

test('opis miejsca ma pierwszeństwo, wzmianki, scenariusze i spoilery zachowują oznaczenia',()=>{
  const read=placeReader(extractPlaces(fixture()))
  const query=s=>read(new URLSearchParams('id=las-1'+s))
  const {items,counts}=query('')
  assert.deepEqual(items.map(i=>i.id),['droga','wyprawa','sekret'])
  assert.equal(items[0].refs[0].label,'Opis miejsc')
  assert.equal(items[0].refs[0].pageEnd,23)
  assert.equal(items[1].scenario,true)
  assert.equal(items[2].spoiler,true)
  assert.deepEqual(counts,{all:3,places:1,people:1,lore:0,story:1,other:0})
  assert.equal(query('&group=people').items[0].id,'sekret')
  assert.equal(query('&q=LAWKA').total,1)
  assert.equal(query('&q=zlotnicy').total,3)
  assert.equal(query('&q=ksiega').total,2)
  assert.equal(query('&group=story&q=ksiega').total,0)
  assert.equal(read(new URLSearchParams('id=studnia')).total,0)
})

test('stronicowanie ogranicza rozmiar odpowiedzi i zachowuje kolejność',()=>{
  const source=fixture()
  source.entries=Array.from({length:29},(_,i)=>({...source.entries[3],id:'wpis-'+i}))
  const read=placeReader(extractPlaces(source))
  const ids=[]
  for(let offset=0;offset<29;){
    const page=read(new URLSearchParams({id:'las-1',offset}))
    assert.equal(page.total,29)
    assert.equal(page.offset,offset)
    assert.ok(page.pageSize>0&&page.pageSize<29)
    assert.equal(page.items.length,Math.min(29-offset,page.pageSize))
    ids.push(...page.items.map(t=>t.id))
    offset+=page.pageSize
  }
  assert.deepEqual(ids,source.entries.map(e=>e.id))
})

test('zapis lokacji z kompendium zachowuje kartę i mapę oraz pozwala odpiąć samo kompendium',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const file='c'.repeat(64)+'.jpg'
  const marker={file,label:'Las',target:'karta',mapTarget:'okolica',note:'Notatka MG',x:.3,y:.1}
  const {entry}=store.write('world',{kind:'mapa',title:'Dolina',images:[{file}],markers:[{...marker,placeId:'las-1'}]})
  assert.deepEqual(store.entry('world',entry.id).markers,[{...marker,placeId:'las-1'}])
  const save=placeId=>store.write('world',{id:entry.id,version:entry.version,markers:[{...marker,placeId}]})
  for(const invalid of ['a'.repeat(121),'las 1','Dąb','las/1',42,{}])assert.throws(()=>save(invalid),{status:400})
  assert.deepEqual(save('').entry.markers,[marker])
})

test('indeks i treść kompendium są dostępne wyłącznie dla MG, aktualizacja działa bez restartu',async t=>{
  const tmp=resolve('.tmp')
  mkdirSync(tmp,{recursive:true})
  assert.ok(lstatSync(tmp).isDirectory())
  const prefix=join(tmp,'places-api-'),folder=mkdtempSync(prefix),file=join(folder,'places.json')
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
  const origin='http://127.0.0.1:'+server.address().port+'/api/places'
  const auth=createAuth(db),password='testowe hasło do miejsc'
  const owner=auth.setup('Mistrz',password)
  auth.addPlayer(owner,'Gracz',password)
  const gm=auth.login('Mistrz',password).token,player=auth.login('Gracz',password).token
  const read=async (query='',status=200,token=gm)=>{
    const response=await fetch(origin+query,{headers:token?{cookie:'kroniki='+token}:{}})
    assert.equal(response.status,status,query)
    assert.equal(response.headers.get('cache-control'),'no-store')
    const body=await response.json()
    if(status>=400){
      assert.deepEqual(Object.keys(body),['error'])
      assert.doesNotMatch(body.error,/Prywatna wskazówka|Dębowy Las/)
    }
    return body
  }
  const empty={places:[],total:0}
  assert.deepEqual(await read(),empty)
  const data=extractPlaces(fixture())
  const demo=placesApi(folder,data)
  writeFileSync(file,JSON.stringify(data))
  for(const query of ['','?id=las-1','?id=studnia','?id=brak']){
    await read(query,401,'')
    await read(query,403,player)
  }
  const index=await read()
  assert.equal(index.total,3)
  assert.deepEqual(index.places.map(p=>p.count),[3,3,0])
  assert.doesNotMatch(JSON.stringify(index),/Prywatna wskazówka|Księga dróg/)
  assert.equal((await read('?id=las-1&group=people')).items[0].summary,'Prywatna wskazówka')
  await read('?id=brak',404)
  for(const q of ['offset=-1','offset=1.5','group=nieznana','q='+'a'.repeat(181)])await read('?id=las-1&'+q,400)
  writeFileSync(file,JSON.stringify({...data,topics:data.topics.slice(1)}))
  assert.equal((await read()).total,2)
  assert.equal((await demo(new URLSearchParams())).total,3)
  rmSync(file)
  assert.deepEqual(await read(),empty)
})
