import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { mountDice, rollDice } from '../public/dice.js'

test('k100 liczy 1–100, a próg uwzględnia modyfikator i równość', () => {
  const barely = rollDice({target: 42, modifier: -2}, () => .395)
  assert.equal(barely.total, 40)
  assert.equal(barely.within, true)
  assert.equal(rollDice({target: 42, modifier: -2}, () => .405).within, false)
  assert.equal(rollDice({target: 90, modifier: 10}, () => .99999).within, true)
  assert.equal(rollDice({target: 0}, () => 0).within, false)
  assert.equal(rollDice({}, () => 0).total, 1)
  assert.equal(rollDice({}, () => .99999).total, 100)
})

test('przy wielu kościach modyfikator dodawany jest raz do sumy', () => {
  const values = [0, .35, .99999]
  const result = rollDice({sides:10, count:3, modifier:-2}, () => values.shift())
  assert.deepEqual(result.rolls, [1,4,10])
  assert.equal(result.total, 13)
  assert.equal(result.within, null)
  assert.equal(result.detail, '3k10 − 2 · 1 + 4 + 10 − 2')
  for (const invalid of [{count:0},{count:1.5},{count:101},{sides:0},{sides:10,target:2},{target:-2},{modifier:Infinity}])
    assert.throws(() => rollDice(invalid), RangeError)
})

test('kości mają niezależne tryby i lokalną historię ostatnich 20 rzutów', t => {
  const {window} = new JSDOM('<div></div><div></div>')
  t.after(() => window.close())
  const [host, other] = window.document.querySelectorAll('div')
  mountDice(host)
  mountDice(other)
  const [testForm, pool] = host.querySelectorAll('form')
  const result = host.querySelector('[role=status]')
  const input = (field, value) => {
    field.value = value
    field.dispatchEvent(new window.Event('input', {bubbles:true}))
  }
  const {target, modifier} = testForm.elements
  assert.equal(modifier.disabled,true)
  input(target,'90')
  input(modifier,'10')
  testForm.requestSubmit()
  assert.match(result.textContent,/W progu.*próg 90 \+ 10 = 100/)
  input(target,'')
  assert.equal(modifier.value,'')
  assert.equal(modifier.disabled,true)
  testForm.requestSubmit()
  assert.doesNotMatch(result.textContent,/próg/)
  host.querySelector('.mg-dice-modes button:last-child').click()
  assert.ok(testForm.hidden)
  assert.equal(pool.hidden,false)
  pool.elements.count.value = '2'
  pool.elements.modifier.value = '-1'
  for (let i=0; i<21; i++) pool.requestSubmit()
  assert.match(result.textContent,/2k10 − 1/)
  assert.equal(host.querySelectorAll('li').length,20)
  assert.equal(other.querySelectorAll('li').length,0)
  const details = host.querySelector('details')
  details.open = true
  details.querySelector('button').click()
  assert.equal(details.hidden,true)
  assert.equal(host.querySelectorAll('li').length,0)
  assert.equal(result.textContent,'')
})
