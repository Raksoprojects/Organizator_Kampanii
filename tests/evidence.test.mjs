import test from 'node:test'
import assert from 'node:assert/strict'
import {createIndex} from '../public/links.js'
import {evidence,seenSection} from '../public/evidence.js'
import {excerpt} from '../public/common.js'
import {timelineGroup,isOpen} from '../public/dates.js'
import {recapPatch} from '../public/planner.js'

test('rozgrywka zachowuje plan, dopisuje prywatne ustalenia i oddziela odsyłacze',()=>{
  const entry={kind:'sesja',status:'planowana',body:'## Plan scen\n[[Most]]\n\n## Na sesji — co gracze widzieli\n- …\n\n## Konsekwencje\n- …',gm:'Pierwszy sekret',related:['mapa'],meta:{status:'planowana',typ:'sesja'}}
  const patch=recapPatch(entry,{date:' 2512 ',report:'[[Brama]] jest otwarta.',gm:'Drugi sekret'})
  assert.equal(patch.status,'rozegrana')
  assert.equal(patch.meta.status,patch.status)
  assert.equal(entry.meta.status,'planowana')
  assert.equal(patch.date,'2512')
  assert.match(patch.body,/\[\[Most\]\]/)
  assert.equal(seenSection(patch.body).trim(),'[[Brama]] jest otwarta.')
  assert.equal(patch.gm,'Pierwszy sekret\n\nDrugi sekret')
  assert.equal(patch.related,undefined)
  assert.throws(()=>recapPatch(entry,{report:'  '}))
  assert.throws(()=>recapPatch({...entry,...patch},{report:'ponownie'}))
})

test('numer rozdziału prowadzi wyłącznie do jednoznacznego źródła i ustępuje nazwie karty',()=>{
  const chapter={id:'a',kind:'źródło',title:'Księga',meta:{rozdzial:'Rozdział X: Dolina'}}
  const other={...chapter,id:'b',title:'Inna księga'}
  const exact={id:'c',title:'Rozdział X'}
  assert.equal(createIndex([chapter]).resolve('Rozdział X'),chapter)
  assert.equal(createIndex([chapter,other]).resolve('Rozdział X'),null)
  assert.equal(createIndex([chapter,other,exact]).resolve('Rozdział X'),exact)
})

test('źródła wzmianki pomijają plan, kod, sekrety i nie tworzą wiedzy postaci',()=>{
  const people=['Pisarz','Opat','Tropiciel','Sędzia','Kupiec'].map((title,i)=>({kind:'bn',id:String(i),title}))
  const played={kind:'sesja',status:'rozegrana',id:'s',order:1,title:'Sąd',related:['3'],body:`
## Plan scen
[[Opat]]
## 🎲 Na sesji — co gracze widzieli
### W porcie
[[Pisarz|Pisarza]] nie było w domu. [[Pisarz]] miał alibi.
> [!sekret]- Za zamkniętymi drzwiami
> [[Tropiciel]]
~~~md
[[Kupiec]]
~~~
## Materiał MG
[[Sędzia]]`}
  const entries=[...people,played,{...played,id:'p',title:'Plan',order:2,status:'planowana',body:'## Co gracze widzieli\n[[Kupiec]]'}]
  const {sources,sessions}=evidence(entries,createIndex(entries))
  assert.deepEqual(sessions,[played])
  assert.deepEqual(sources('0').seen,[played])
  for(const id of ['1','2','3'])assert.deepEqual(sources(id),{seen:[],other:[played]})
  assert.deepEqual(sources('4'),{seen:[],other:[]})
  assert.equal(people[0].known,undefined)
  assert.equal(seenSection('## Na sesji — co gracze widzieli\r\nOkręt\r\n## Sekrety\r\nWiedźma'),'Okręt')
})

test('zamknięty dziennik nie trafia do planów, a fakty i odwołane sceny nie wracają do planera',()=>{
  assert.equal(timelineGroup({kind:'sesja',status:'zamknięty'}),null)
  assert.equal(timelineGroup({kind:'sesja',status:'planowana'}),'plany')
  assert.equal(timelineGroup({kind:'wydarzenie',status:''}),'wydarzenie')
  assert.equal(timelineGroup({kind:'wydarzenie',status:'potwierdzone'}),'historia')
  for(const status of ['rozegrane','potwierdzone','odwołane'])assert.equal(isOpen({status}),false)
})

test('podgląd pomija sekcje MG i zamknięte sekrety',()=>{
  for(const heading of ['## Sekrety MG','## Materiał MG','> [!sekret]-','## 🔒 Skrytka']){
    assert.equal(excerpt({body:'# Karczma\n'+heading+'\nZdrada'}),'')
  }
  assert.equal(excerpt({kind:'sekret',summary:'Cichy spisek'}),'')
  assert.equal(excerpt({meta:{tylko_mg:true},body:'Cichy spisek'}),'')
  assert.equal(excerpt({body:'# Łąka\nSzlak na północ\n## Dla MG\nBandyci'}),'Szlak na północ')
})
