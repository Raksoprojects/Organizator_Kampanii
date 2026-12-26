import test from 'node:test'
import assert from 'node:assert/strict'
import {contactPage,diagram,W,H} from '../public/relation-map.js'
import {showRelations} from '../public/relations.js'
import {JSDOM} from 'jsdom'
import {setImmediate} from 'node:timers/promises'

function example(n){
  const cards=new Map()
  const edges=[]
  for(let i=0;i<=n;i++){
    const id=String(i)
    cards.set(id,{id,title:'Postać '+i,kind:'bn'})
    if(i>0)edges.push({from:i%2?id:'0',to:i%2?'0':id,kind:'aid',id})
  }
  return {cards,edges}
}

test('na kolejnych stronach kontaktów każda karta jest raz ze wszystkimi więziami w obu kierunkach',()=>{
  const {cards,edges}=example(58)
  edges.push({from:'0',to:'1',kind:'debt',id:'debt'},{from:'1',to:'2',kind:'contact',id:'other'})
  const pages=Array.from({length:10},(_,i)=>contactPage('0',edges,cards,i))
  assert.deepEqual(pages.flatMap(p=>p.ids.slice(1)),[...cards.keys()].slice(1))
  assert.equal(pages[0].edges.length,7)
  assert.equal(pages[9].edges.length,4)
  assert.equal(pages[0].total,58)
  assert.deepEqual(contactPage('0',edges,cards,0,6,'57'),pages[9])
  assert.deepEqual(contactPage('0',edges,cards,15),pages[9])
  assert.deepEqual(contactPage('0',[],cards,15).ids,['0'])
})
test('bezpośrednie kontakty w pionie mieszczą się w dwóch kolumnach bez nakładania kart',()=>{
  for(let n=1;n<=4;n++){
    const {cards,edges}=example(n)
    const {width,points}=diagram('contacts','0',contactPage('0',edges,cards,0,4),cards,true)
    assert.ok(width<=420)
    assert.equal(points.size,n+1)
    for(const a of points.values())for(const b of points.values()){
      if(a!==b)assert.ok(Math.abs(a.x-b.x)>=W||Math.abs(a.y-b.y)>=H)
    }
  }
})

test('po obrocie telefonu widzę poprzedni kontakt, a wybór innego rodzaju więzi usuwa filtr',async t=>{
  const {window}=new JSDOM('<main></main>')
  const previous={window:globalThis.window,document:globalThis.document}
  Object.assign(globalThis,{window,document:window.document})
  const media=new window.EventTarget()
  media.matches=true
  window.matchMedia=()=>media
  window.lucide={createIcons(){}}
  const {cards,edges}=example(9)
  edges[0].kind='debt'
  const main=window.document.querySelector('main')
  const view=showRelations(main,{
    entries:[...cards.values()],index:{byId:cards},scope:'test',title:'Port',active:()=>true,
    api:async()=>({edges,hidden:[],rev:'0:9'}),relationRoute(){}
  },'contacts:0')
  t.after(()=>{view.stop();window.close();Object.assign(globalThis,previous)})
  await setImmediate()
  const find=s=>main.querySelector(s)
  const count=()=>main.querySelectorAll('[data-node]').length
  assert.equal(count(),5)
  find('[data-rel=next]').click()
  assert.ok(find('[data-node="5"]'))
  media.matches=false
  media.dispatchEvent(new window.Event('change'))
  assert.equal(count(),7)
  assert.ok(find('[data-node="5"]'))
  const filter=find('.rel-filter select')
  filter.value='debt'
  filter.dispatchEvent(new window.Event('change'))
  assert.equal(count(),2)
  find('[data-focus="6"]').click()
  assert.equal(find('.rel-filter select').value,'')
  assert.ok(find('[data-node="6"][aria-pressed=true]'))
})
