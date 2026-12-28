import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { showAtlasCatalog, newMap } from '../public/atlas-catalog.js'

function setup(t, maps = []) {
  const { window } = new JSDOM('<main></main>')
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const old = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
  t.after(() => {
    window.close()
    for (const [k,v] of Object.entries(old)) {
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
    }
  })
  const find = selector => document.querySelector(selector)
  const entries = [{ id: 'm', kind: 'bn', title: 'Żeglarz', aliases: ['Biały Wilk'] }, ...maps]
  const calls = []
  const ctx = {
    entries, index: { byId: new Map(entries.map(e => [e.id, e])) },
    atlas: (...args) => calls.push(args), edit: e => calls.push(['edit', e]),
    upload: async file => { calls.push(file.name); return 'plansza.png' },
    createMap: async entry => calls.push(entry)
  }
  showAtlasCatalog(find('main'), ctx)
  function search(query) {
    const input = find('input[type=search]')
    input.value = query
    input.dispatchEvent(new window.Event('input'))
  }
  return { find, calls, ctx, search }
}

test('atlas wyszukuje kartę i trasę z drugiej planszy po aliasie, warstwie i nazwie mapy, zachowuje indeksy', t => {
  const map = {
    title: 'Gdańsk', id:'map', kind:'mapa', images:[{file:'a'},{file:'b'}],
    markers: [{file:'a',label:'Rynek'},{file:'b',label:'Port',target:'m'}],
    mapRoutes:[{file:'a',label:'Linia'},{file:'b',label:'Szlak',layer:'Straż'}]
  }
  const {find, calls, search} = setup(t, [map])
  find('[data-open]').click()
  search('gdansk zeglarz')
  assert.match(find('.ac-feature').textContent,/Port/)
  search('bialy wilk')
  find('[data-marker]').click()
  search('straz szlak')
  find('[data-path]').click()
  assert.deepEqual(calls,[[map],[map,1],[map,undefined,1]])
  search('obce')
  assert.equal(find('[data-map]'),null)
  find('[data-clear]').click()
  assert.ok(find('[data-map]'))
})

test('atlas pomija kosz i pozwala uzupełnić mapę bez ilustracji, treść wyświetla jako tekst', t => {
  const empty = { kind:'mapa', title:'<script>test</script>', id:'1' }
  const { find, calls } = setup(t, [empty,{ ...empty,id:'2',deleted:true }])
  assert.equal(document.querySelectorAll('[data-map]').length,1)
  assert.equal(find('script'),null)
  find('[data-open]').click()
  assert.deepEqual(calls,[['edit',empty]])
})

test('pusta siatka tworzy zwykłą mapę w atlasie po wysłaniu PNG', async t => {
  const { find, calls } = setup(t)
  const noop = () => {}
  window.HTMLCanvasElement.prototype.getContext = () => ({
    createRadialGradient: () => ({addColorStop:noop}), beginPath:noop,
    fillRect:noop, moveTo:noop, lineTo:noop, stroke:noop
  })
  window.HTMLCanvasElement.prototype.toBlob = function(done,mime){
    assert.equal(this.width,1600)
    assert.equal(this.height,1000)
    done(new Blob(['test'],{type:mime}))
  }
  find('[data-create=grid]').click()
  const form = find('dialog form')
  assert.ok(form.elements.picture.disabled)
  form.elements.title.value = '  Skarbiec  '
  await form.onsubmit({preventDefault:noop})
  assert.deepEqual(calls,['siatka.png',{ kind:'mapa',title:'Skarbiec',images:[{file:'plansza.png',caption:'Skarbiec'}]}])
  assert.equal(find('dialog'), null)
})

test('zapis obrazu odrzuca zbyt duży plik i po błędzie wysyłania pozostawia formularz otwarty',async t=>{
  const {ctx,calls,find} = setup(t)
  const form = newMap(ctx).querySelector('form')
  form.elements.title.value='Brama'
  const image={name:'Brama.png',type:'image/png',size:8388609}
  Object.defineProperty(form.elements.picture,'files',{value:[image]})
  await form.onsubmit({preventDefault(){}})
  assert.match(find('[role=alert]').textContent,/8 MiB/)
  assert.equal(calls.length,0)
  image.size=5000
  ctx.upload=async()=>{throw Error('Przerwane połączenie')}
  await form.onsubmit({preventDefault(){}})
  assert.match(find('[role=alert]').textContent,/Przerwane/)
  assert.equal(form.elements.title.value,'Brama')
  assert.equal(find('[type=submit]').disabled,false)
  assert.equal(calls.length,0)
})
