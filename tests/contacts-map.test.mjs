import test from 'node:test'
import assert from 'node:assert/strict'
import {contactPage,diagram,W,H} from '../public/relation-map.js'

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
