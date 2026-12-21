import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {showRelationsOnCard} from '../public/relation-card.js'
import {diagram} from '../public/relation-map.js'

const a={id:'a',kind:'bn',title:'Hanna'}
const b={id:'b',kind:'bg',title:'Hans'}
const edge={from:'a',to:'b',id:'ab',kind:'parent',note:'Sekret'}
test('aktualizacja karty uwzględnia więzi z telefonu, zachowuje zwinięcie i usuwa pustą listę',async t=>{
  const dom=new JSDOM('<article><button data-relation-mode="family"></button><nav class="ed-toc"></nav></article>')
  t.after(()=>dom.window.close())
  const sheet=dom.window.document.querySelector('article')
  let state={rev:'0:0',edges:[]}
  const session=showRelationsOnCard(sheet,a,{scope:'g',api:async()=>state,index:{byId:new Map([['a',a],['b',b]])}})
  await Promise.resolve()
  const details=()=>sheet.querySelector('.ed-relations')
  assert.equal(details(),null)
  state={rev:'0:1',edges:[edge]}
  await session.check()
  assert.match(details().textContent,/DzieckoHans/)
  assert.doesNotMatch(details().textContent,/Sekret/)
  details().open=false
  state={rev:'0:2',edges:[{...edge,kind:'sibling'}]}
  await session.check()
  assert.match(details().textContent,/RodzeństwoHans/)
  assert.equal(details().open,false)
  state={rev:'0:3',edges:[]}
  await session.check()
  assert.equal(details(),null)
  session.stop()
})

test('każda z równoległych więzi ma oddzielną linię także przy dwóch kartach w pionie',()=>{
  const byId=new Map([['a',a],['b',b]])
  const {html}=diagram('family','a',{edges:[edge,{...edge,id:'ad',kind:'adopt'}]},byId)
  const paths=JSDOM.fragment(html).querySelectorAll('g > path:last-of-type')
  assert.equal(paths.length,2)
  assert.notEqual(paths[0].getAttribute('d').split(' V')[0],paths[1].getAttribute('d').split(' V')[0])
})

test('cztery frakcje na telefonie mają układ pionowy z miejscem na wszystkie karty',()=>{
  const byId=new Map([...'abcd'].map(id=>[id,{id,title:id,kind:'frakcja'}]))
  const edges=[...'bcd'].map(to=>({id:to,from:'a',to,kind:'ally'}))
  const {points,width,height}=diagram('diplomacy','a',{edges},byId,true)
  assert.ok(width<=420&&height<=420)
  const nodes=[...points.values()]
  for(const a of nodes)for(const b of nodes)if(a!==b)assert.ok(Math.abs(a.x-b.x)>=200||Math.abs(a.y-b.y)>=100)
})
