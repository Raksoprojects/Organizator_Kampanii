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
  assert.equal(find('[data-map]:not([hidden])'),null)
  find('[data-clear]').click()
  assert.ok(find('[data-map]:not([hidden])'))
})

test('atlas rozróżnia trasy planowane, przebyte i bez oznaczenia oraz szuka w kartach sesji i wydarzeń', t => {
  const map = {
    title:'Dolina', id:'map', kind:'mapa', images:[{file:'a'}],
    mapRoutes:[
      {file:'a',label:'Szlak konny'},
      {file:'a',label:'Przez las',stage:'planned',target:'event'},
      {file:'a',label:'Polną drogą',stage:'travelled',target:'session'},
      {file:'a',kind:'region',label:'Lasy',target:'session'}
    ]
  }
  const {find, calls, search} = setup(t, [map,
    {id:'session',kind:'sesja',title:'Noc <b>świateł</b>',aliases:['Pochodnie']},
    {id:'event',kind:'wydarzenie',title:'Obława'}
  ])
  for (const q of ['przebyte trasy', 'przebyta sesja swiatel', 'Dolina przebyte pochodnie']) {
    search(q)
    assert.equal(document.querySelectorAll('.ac-feature').length,1)
    assert.equal(find('.ac-feature small').textContent,'Przebyta trasa · Noc <b>świateł</b>')
    assert.equal(find('.ac-feature b'),null)
  }
  find('.ac-feature').click()
  search('trasy planowane wydarzenie oblawa')
  assert.equal(find('.ac-feature small').textContent,'Planowana trasa · Obława')
  find('.ac-feature').click()
  search('trasa konny')
  assert.equal(find('.ac-feature small').textContent,'Trasa')
  find('.ac-feature').click()
  search('przebyte oblawa')
  assert.equal(find('[data-map]:not([hidden])'),null)
  assert.deepEqual(calls,[[map,undefined,2],[map,undefined,1],[map,undefined,0]])
})

test('obszary mają osobny licznik i prowadzą do właściwej planszy po nazwie karty, aliasie i opisie', t => {
  const map = {
    title:'Przystań', id:'map', kind:'mapa', scope:'world', images:[{file:'a'},{file:'b',caption:'Piwnica'}],
    mapRoutes:[{file:'a',label:'Szlak'}, {file:'b',kind:'region',label:'Doki',layer:'Straż',target:'m',note:'Pieczęć'},
      {file:'b',label:'Ścieżka'}, {file:'a',kind:'region',label:'Kanały'}]
  }
  const {find, calls, search} = setup(t, [map])
  assert.equal(find('.ac-scope').textContent,'Wspólny świat')
  assert.match(find('.ac-stats').textContent,/Obszary · 2/)
  assert.match(find('.ac-stats').textContent,/Trasy · 2/)
  search('wspolny przystan obszar doki straz piwnica zeglarz bialy wilk pieczec')
  assert.equal(document.querySelectorAll('.ac-feature').length,1)
  const row = find('.ac-feature')
  assert.match(row.textContent,/Obszar · Żeglarz · Straż · Piwnica/)
  assert.ok(row.querySelector('[data-lucide=pentagon]'))
  row.click()
  search('trasa sciezka')
  find('.ac-feature').click()
  assert.deepEqual(calls,[[map,undefined,1],[map,undefined,2]])
})

test('filtr i rozwijanie list nie wymieniają obrazów, a ukryte kafle pozostają poza wynikami', t => {
  const map = {title:'Młyn',id:'map',kind:'mapa',scope:'graufeld',images:[{file:'a'}],
    markers:Array.from({length:10},(_,i)=>({file:'a',label:'Punkt '+i}))}
  const {find,search} = setup(t,[map,{...map,id:'other',title:'Grota',scope:'world',images:[{file:'b'}]}])
  const cover=find('[data-map="map"] img'), other=find('[data-map="other"] img')
  assert.equal(cover.getAttribute('loading'),'lazy')
  assert.equal(find('[data-map="map"] .ac-scope').textContent,'Mapa kampanii')
  search('kampanii')
  assert.ok(other.closest('[hidden]'))
  assert.ok(find('.ac-single'))
  assert.equal(find('[role=status]').textContent,'Mapy · 1 z 2')
  find('[data-map="map"] [data-more]').click()
  assert.equal(document.activeElement.dataset.marker,'3')
  search('mlyn punkt 9')
  assert.equal(find('[data-map="map"] .ac-feature').dataset.marker,'9')
  search('')
  assert.equal(find('.ac-single'),null)
  assert.equal(find('[data-map="map"] img'),cover)
  assert.equal(find('[data-map="other"] img'),other)
  assert.equal(other.closest('[hidden]'),null)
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
  const image={name:'Brama.png',type:'image/png',size:16777217}
  Object.defineProperty(form.elements.picture,'files',{value:[image]})
  await form.onsubmit({preventDefault(){}})
  assert.match(find('[role=alert]').textContent,/16 MiB/)
  assert.equal(calls.length,0)
  image.size=5000
  ctx.upload=async()=>{throw Error('Przerwane połączenie')}
  await form.onsubmit({preventDefault(){}})
  assert.match(find('[role=alert]').textContent,/Przerwane/)
  assert.equal(form.elements.title.value,'Brama')
  assert.equal(find('[type=submit]').disabled,false)
  assert.equal(calls.length,0)
})
