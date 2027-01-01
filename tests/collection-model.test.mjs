import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sourceFolders, breadcrumbs, branchIds, copyBranch, moveFolder, removeFolder,
  addCards, moveCard, removeCard
} from '../public/collection-model.js'

// Zamrożenie obejmuje też listy kart. Mutacja stanu sprzed zapisu ma przerwać test.
function freeze(rows){
  for(const row of rows){
    if(row.entries)Object.freeze(row.entries)
    Object.freeze(row)
  }
  return Object.freeze(rows)
}
const folder=(id,parent='',entries=[])=>({id,title:id,parent,entries,icon:'folder',description:''})
const tree=freeze([
  folder('sesja','',['a','b','c']),
  folder('tropy','sesja',['b']),
  folder('listy','tropy',['d']),
  folder('plotki','tropy',['c']),
  folder('sceny','sesja'),
  folder('indeks','',['b']),
  folder('osoby','indeks',['a'])
])
const ids=rows=>rows.map(f=>f.id)
const children=(rows,parent)=>ids(rows.filter(f=>f.parent===parent))
const cards=(rows,id)=>rows.find(f=>f.id===id).entries

test('import rozpoznaje oba separatory i łączy ścieżki, zachowując porządek kart i naturalną kolejność folderów',()=>{
  const entries=freeze([
    {id:'a',path:'Sesje/10/Plan.md'}, {id:'b',path:'Sesje\\2\\Plan.md'},
    {id:'c',path:'./Sesje//2/./Tropy.md'}, {id:'d',path:'Sesje/Wstęp.md'},
    {id:'e',path:'Archiwum/2/Plan.md'}, {id:'f',path:'Luźna.md'},
    {id:'g',path:'Kosz/Plan.md',deleted:true},{id:'h'},{path:'Brak/ID.md'}
  ])
  const rows=sourceFolders(entries)
  assert.deepEqual(ids(rows),['src:Archiwum','src:Archiwum/2','src:Sesje','src:Sesje/2','src:Sesje/10'])
  assert.deepEqual(rows.map(f=>f.entries),[[],['e'],['d'],['b','c'],['a']])
  assert.deepEqual(rows[3],{...folder('src:Sesje/2','src:Sesje',['b','c']),title:'2'})
  assert.deepEqual(sourceFolders(entries),rows)
})

test('ścieżka i cała gałąź działają niezależnie od kolejności rekordów i odrzucają cykle',()=>{
  assert.deepEqual(ids(breadcrumbs([...tree].reverse(),'listy')),['sesja','tropy','listy'])
  assert.deepEqual(branchIds(tree,'tropy'),new Set(['tropy','listy','plotki']))
  assert.deepEqual(branchIds(tree,''),new Set(ids(tree)))
  assert.deepEqual(branchIds(tree,'brak'),new Set())
  assert.deepEqual(breadcrumbs(tree,'brak'),[])
  const loop=[folder('x','y'),folder('y','x')]
  assert.throws(()=>breadcrumbs(loop,'x'),/cykl/)
  assert.throws(()=>branchIds(loop,'y'),/cykl/)
})

test('kopia podgałęzi zaczyna się na głównym poziomie i ma własne identyfikatory oraz listy kart',()=>{
  let serial=0
  const copy=copyBranch(tree,'tropy',()=>'k'+(++serial))
  assert.deepEqual(copy.map(f=>f.title),['tropy','listy','plotki'])
  assert.equal(new Set(ids(copy)).size,3)
  assert.equal(copy[0].parent,'')
  assert.deepEqual(children(copy,copy[0].id),ids(copy.slice(1)))
  for(const f of copy){
    assert.ok(!ids(tree).includes(f.id))
    assert.deepEqual(f.entries,cards(tree,f.title))
    assert.notEqual(f.entries,cards(tree,f.title))
  }
  assert.throws(()=>copyBranch(tree,'brak'),/Brak folderów/)
})

test('kopia całego importu zachowuje kolejność korzeni i skraca długie nazwy bez zmiany nazw źródeł',()=>{
  const long='a'.repeat(120)
  const source=freeze(sourceFolders([{id:'a',path:long+'/2/tekst.md'},{id:'b',path:'B/tekst.md'}]))
  const copy=copyBranch(source,'')
  assert.deepEqual(copy.map(f=>f.title),[long.slice(0,100),'2','B'])
  assert.equal(source[0].title,long)
  assert.deepEqual(copy.map(f=>f.parent),['',copy[0].id,''])
  assert.deepEqual(copy.map(f=>f.entries),[[],['a'],['b']])
})

test('przenoszenie kategorii zachowuje gałąź, karty oraz kolejność rodzeństwa',()=>{
  const moved=moveFolder(tree,'tropy','indeks','osoby')
  assert.deepEqual(children(moved,'indeks'),['tropy','osoby'])
  assert.deepEqual(children(moved,'sesja'),['sceny'])
  assert.deepEqual(ids(breadcrumbs(moved,'listy')),['indeks','tropy','listy'])
  assert.deepEqual(children(moved,'tropy'),['listy','plotki'])
  assert.deepEqual(cards(moved,'listy'),['d'])
  assert.deepEqual(children(moveFolder(moved,'tropy',''),''),['sesja','indeks','tropy'])
  assert.deepEqual(children(moveFolder(tree,'indeks','','sesja'),''),['indeks','sesja'])
  assert.deepEqual(moveFolder(tree,'sceny','sesja','sceny'),tree)
  assert.deepEqual(children(tree,'sesja'),['tropy','sceny'])
})

test('przenoszenie odrzuca własną gałąź, brakującego rodzica i pozycję z innego działu',()=>{
  for(const args of [['sesja','sesja'],['sesja','plotki'],['sesja','brak'],['brak',''],['osoby','sesja','listy']])
    assert.throws(()=>moveFolder(tree,...args))
})

test('usunięcie podnosi tylko bezpośrednie dzieci w miejsce kategorii i zachowuje inne przypisania',()=>{
  const lifted=removeFolder(tree,'tropy')
  assert.deepEqual(children(lifted,'sesja'),['listy','plotki','sceny'])
  assert.deepEqual(cards(lifted,'listy'),['d'])
  assert.deepEqual(cards(lifted,'indeks'),['b'])
  assert.ok(!ids(lifted).includes('tropy'))
  const roots=removeFolder(tree,'sesja')
  assert.deepEqual(children(roots,''),['tropy','sceny','indeks'])
  assert.deepEqual(children(roots,'tropy'),['listy','plotki'])
  assert.throws(()=>removeFolder(tree,'brak'))
})

test('karta może być w wielu kategoriach, a zmiany kolejności i odpinanie dotyczą tylko jednej',()=>{
  const added=freeze(addCards(tree,'sesja',['a','d','d','e']))
  assert.deepEqual(cards(added,'sesja'),['a','b','c','d','e'])
  const moved=freeze(moveCard(added,'sesja','d','b'))
  assert.deepEqual(cards(moved,'sesja'),['a','d','b','c','e'])
  assert.deepEqual(cards(moveCard(moved,'sesja','a'),'sesja'),['d','b','c','e','a'])
  assert.deepEqual(moveCard(moved,'sesja','d','d'),moved)
  const removed=removeCard(moved,'sesja','b')
  assert.deepEqual(cards(removed,'sesja'),['a','d','c','e'])
  assert.deepEqual(cards(removed,'tropy'),['b'])
  assert.deepEqual(cards(removed,'indeks'),['b'])
  assert.deepEqual(cards(tree,'sesja'),['a','b','c'])
})

test('błędne identyfikatory i próba zmiany karty spoza kategorii przerywają operację',()=>{
  for(const value of [null,'id',['a','  '],['a',1]])assert.throws(()=>addCards(tree,'sesja',value))
  assert.throws(()=>addCards(tree,'brak',['a']))
  assert.throws(()=>moveCard(tree,'sesja','d','b'))
  assert.throws(()=>moveCard(tree,'sesja','b','d'))
  assert.throws(()=>removeCard(tree,'sesja','d'))
})
