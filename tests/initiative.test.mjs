import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {mountInitiative} from '../public/initiative.js'

function setup(t,initial,entries=[]) {
  const {window} = new JSDOM('<main></main>')
  t.after(()=>window.close())
  const host = window.document.querySelector('main')
  const changes = [], opened = []
  mountInitiative(host,initial,{entries,openCard:id=>opened.push(id)},value=>changes.push(value))
  const get = selector=>host.querySelector(selector)
  const click = action=>get('[data-turn='+action+']').click()
  function fill(selector,value) {
    const input = get(selector)
    input.focus()
    input.value = value
    input.dispatchEvent(new window.Event('input',{bubbles:true}))
  }
  function add(name,initiative,hp=10) {
    fill('[data-name]',name)
    fill('.init-add [data-stat=initiative]',initiative)
    fill('.init-add [data-stat=maxHp]',hp)
    click('add')
  }
  return {changes,opened,get,click,fill,add,state:()=>changes.at(-1)}
}

const actor = (name,initiative=10)=>({name,id:name,initiative,hp:8,maxHp:12,cardId:''})

test('inicjatywa zachowuje kolejność remisów, przechodzi między rundami i odtwarza bieżącą turę',t=>{
  const {get,click,add,state,changes} = setup(t)
  add('Nocny strażnik',19)
  add('Strażniczka',25)
  add('Łucznik',25)
  assert.deepEqual(state().actors.map(a=>a.name),['Strażniczka','Łucznik','Nocny strażnik'])
  assert.equal(changes[0].actors.length,1)
  assert.equal(state().current,'')
  click('next')
  assert.equal(get('[aria-current] b').textContent,'Strażniczka')
  assert.ok(get('[data-turn=prev]').disabled)
  click('next')
  click('next')
  assert.equal(get('[aria-current] b').textContent,'Nocny strażnik')
  click('next')
  assert.equal(state().round,2)
  assert.equal(get('[aria-current] b').textContent,'Strażniczka')
  const second = setup(t,state())
  assert.equal(second.changes.length,0)
  second.click('prev')
  assert.equal(second.state().round,1)
  assert.equal(second.get('[aria-current] b').textContent,'Nocny strażnik')
  assert.equal(state().round,2)
  second.click('choose')
  assert.equal(second.get('[aria-current] b').textContent,'Strażniczka')
})

test('edycja aktualizuje stan bez odłączania pola, utraty aktywnej tury ani nadpisania otrzymanych danych',t=>{
  const initial = {current:'C',round:2,actors:[actor('A',22),actor('B',15),actor('C')]}
  const {get,click,fill,state} = setup(t, initial)
  const selector = '[aria-current] [data-stat=initiative]'
  const input = get(selector)
  fill(selector,40)
  assert.equal(input.ownerDocument.activeElement,input)
  assert.equal(get('li:first-child [data-stat=initiative]'),input)
  assert.deepEqual(state().actors.map(a=>a.name),['C','A','B'])
  fill(selector,4)
  assert.equal(input.ownerDocument.activeElement,input)
  assert.equal(get('li:last-child [data-stat=initiative]'),input)
  assert.equal(state().current,'C')
  assert.equal(initial.actors[2].initiative,10)
  fill('li [data-stat=hp]',1)
  click('minus')
  click('minus')
  assert.equal(state().actors[0].hp,0)
  click('plus')
  assert.equal(state().actors[0].hp,1)
  fill('li [data-stat=hp]',12)
  click('plus')
  assert.equal(state().actors[0].hp,12)
  fill('li [data-stat=maxHp]',1)
  fill('li [data-stat=maxHp]',15)
  assert.equal(state().actors[0].hp,12)
  fill('li [data-stat=maxHp]',6)
  assert.equal(state().actors[0].hp,6)
  assert.equal(initial.actors[0].hp,8)
})

test('wybór karty korzysta z aliasów, zachowuje link i pomija inne kategorie oraz kosz',t=>{
  const cards = ['bg','bn','stworzenie','sekret','lokacja'].map(kind=>({id:kind,kind,title:'Łódź <b>'+kind,aliases:['Wędrowiec']}))
  cards.push({kind:'bg',title:'Łódź',id:'z',deleted:true})
  const {get,fill,click,opened,state} = setup(t,undefined,cards)
  click('search')
  assert.equal(get('.init-results').childElementCount,3)
  fill('[data-name]','wedrowiec')
  get('[data-pick-card=bn]').click()
  fill('[data-name]','Strażnik <b> nr 1')
  click('add')
  assert.equal(state().actors[0].cardId,'bn')
  assert.equal(get('li b').textContent,'Strażnik <b> nr 1')
  assert.equal(get('li b b'),null)
  click('open')
  assert.deepEqual(opened,['bn'])
  assert.equal(cards[1].title,'Łódź <b>bn')
})

test('usunięcie aktywnej postaci oddaje kolej następnej, czyszczenie wymaga potwierdzenia',t=>{
  const {get,click,state} = setup(t,{current:'A',round:3,actors:[actor('A'),actor('B')]})
  click('remove')
  assert.equal(state().current,'B')
  click('clear')
  assert.equal(get('.init-confirm').hidden,false)
  click('cancel')
  assert.equal(state().actors.length,1)
  click('clear')
  click('reset')
  assert.deepEqual(state(),{round:1,current:'',actors:[]})
})

test('limit 80 uczestników i walidacja nowych wpisów',t=>{
  const {add,get,changes} = setup(t)
  add(' ',12)
  add('A',2.5)
  add('B',2,0)
  assert.equal(changes.length,0)
  assert.ok(get('[role=alert]').textContent)
  const full = setup(t,{current:'',round:1,actors:Array.from({length:80},(_,i)=>actor('Łucznik '+i))})
  assert.equal(full.get('[data-turn=add]').disabled,true)
  full.add('C',21)
  assert.equal(full.changes.length,0)
  full.click('remove')
  full.add('D',21)
  assert.equal(full.state().actors.length,80)
})
