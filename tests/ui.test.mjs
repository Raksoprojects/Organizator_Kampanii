import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { JSDOM } from 'jsdom'
import { application } from '../server/app.mjs'

async function openApp(t) {
  const db = new DatabaseSync(':memory:')
  const server = createServer(application(db, '.tmp'))
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    db.close()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  // Ładujemy lokalny HTML i skrypty przeglądarkowe dostarczane przez serwer.
  const dom = await JSDOM.fromURL(origin, { resources: 'usable', runScripts: 'dangerously' })
  const { window, cookieJar } = dom
  t.after(() => window.close())
  if (window.document.readyState !== 'complete') await once(window, 'load')
  assert.ok(window.document.querySelector('script[type=module][src="/app.js"]'))
  assert.equal(typeof window.markdownit, 'function')
  assert.equal(typeof window.lucide.createIcons, 'function')

  // jsdom nie implementuje jeszcze okien modalnych, przewijania ani fetch.
  window.scrollTo = () => {}
  window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  window.HTMLDialogElement.prototype.close ??= function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const httpFetch = globalThis.fetch
  window.fetch = async (path, options = {}) => {
    const url = new URL(path, origin)
    assert.equal(url.origin, origin)
    const headers = { ...options.headers, origin, cookie: cookieJar.getCookieStringSync(url.href) }
    const response = await httpFetch(url, { ...options, headers })
    for (const cookie of response.headers.getSetCookie()) cookieJar.setCookieSync(cookie, url.href)
    return response
  }

  // Moduł ES uruchamia Node. Przywracamy środowisko po zakończeniu testu.
  for (const key of ['window', 'document', 'location', 'history', 'localStorage', 'FormData', 'Event', 'fetch','Option']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.mock.method(globalThis, 'setInterval', window.setInterval.bind(window))
  t.mock.method(globalThis, 'clearInterval', window.clearInterval.bind(window))
  await import('../public/app.js')
  return window
}

test('MG zakłada kampanię, zapisuje wątek, odszukuje go po aliasie i przywraca z kosza', async t => {
  const win = await openApp(t)
  const find = selector => win.document.querySelector(selector)
  const click = selector => {
    const element = find(selector)
    assert.ok(element, 'Brak elementu ' + selector)
    element.click()
  }
  const wait = selector => t.waitFor(() => assert.ok(find(selector), 'Brak elementu ' + selector), {
    timeout: 5000, interval: 20
  })
  const fill = (selector, value) => {
    const field = find(selector)
    field.value = value
    field.dispatchEvent(new win.Event('input', { bubbles: true }))
  }

  await wait('.gate [name=confirm]')
  fill('[name=login]', 'Mistrz')
  fill('[name=password]', 'hasło do testów')
  fill('[name=confirm]', 'inne hasło')
  click('.gate button')
  assert.match(find('.gate [role=alert]').textContent, /identyczne/)
  fill('[name=confirm]', 'hasło do testów')
  click('.gate button')
  await wait('.dashboard')
  assert.equal(find('main h1').textContent, 'Wspólny świat')
  click('[data-do=campaign]')
  fill('.camp-list [name=title]', 'Szlak kupców')
  click('.camp-list form button')
  await wait('.session-plan')
  assert.equal(find('main h1').textContent, 'Szlak kupców')

  click('[data-do=new]')
  click('.choices [data-kind="wątek"]')
  assert.equal(find('.ke-form [name=status]').value, 'aktywny')
  fill('.ke-form [name=title]', 'Skradziony list')
  fill('.ke-form [name=aliases]', 'Ślad gońca')
  fill('.ke-form [name=body]', 'Szukaj **pieczęci**.\n\n> [!sekret]-\n> Pomocnik kłamie.')
  click('.ke-form [type=submit]')
  await wait('.ed-sheet')
  assert.equal(find('.ed-prose strong').textContent, 'pieczęci')
  assert.equal(find('.ed-secret').open, false)
  const entryHash = win.location.hash
  assert.match(entryHash, /\/entry\//)
  click('nav [data-view=home]')
  assert.equal(find('.tab-body [data-card] strong').textContent, 'Skradziony list')
  click('[data-do=search]')
  fill('dialog input[type=search]', 'slad gonca')
  click('.search-results button')
  assert.equal(win.location.hash, entryHash)
  assert.equal(find('main h1').textContent, 'Skradziony list')

  click('[data-action=remove]')
  click('dialog [data-ok]')
  await wait('.results .empty')
  click('nav [data-view=trash]')
  click('[data-restore]')
  await wait('.results .empty')
  click('nav [data-view=threads]')
  click('.results [data-card]')
  assert.equal(win.location.hash, entryHash)
  assert.equal(find('.ed-prose strong').textContent, 'pieczęci')
  click('nav [data-view=home]')
  click('[data-do=plan]')
  fill('.pl-dialog [name=goal]', 'Znajdź nadawcę')
  click('.pl-dialog [data-pick]')
  click('.pl-dialog [data-draft]')
  assert.equal(find('.ke-form [name=order]').value,'1')
  assert.match(find('.ke-form [name=body]').value,/\[\[Skradziony list\]\]/)
  click('.ke-dialog [data-close]')
  click('[data-back]')
  assert.match(find('.ke-form [name=body]').value,/Znajdź nadawcę/)
  click('.ke-form [type=submit]')
  await wait('.ed-sheet')
  assert.match(find('.ed-prose').textContent,/Znajdź nadawcę/)
  click('nav [data-view=review]')
  assert.match(find('main').textContent,/Brakujące linki/)
  click('nav [data-view=timeline]')
  assert.doesNotMatch(find('.timeline').textContent,/Sesja 1/)
  click('[data-mode=plany]')
  assert.match(find('.moment').textContent,/Sesja 1/)
  click('.moment [data-card]')
  assert.match(find('main h1').textContent,/Sesja 1/)
  class Observer { observe(){} }
  globalThis.ResizeObserver=Observer
  t.after(()=>delete globalThis.ResizeObserver)
  click('[data-action=graph]')
  assert.equal(win.document.querySelectorAll('.rg-node').length,2)
  click('nav [data-view=players]')
  await wait('.sh-admin [data-add]')
  assert.match(find('main h1').textContent,/Gracze i dostęp/)
  click('[data-do=quick]')
  fill('.quick-form [name=title]','Przewoźnik')
  fill('.quick-form [name=kind]','bn')
  fill('.quick-form [name=summary]','Zna [[Skradziony list]].')
  click('.quick-form [type=submit]')
  await wait('.ed-sheet')
  assert.equal(find('main h1').textContent,'Przewoźnik')
  assert.match(find('.ed-reader').textContent,/Zna Skradziony list/)
  assert.match(find('.ed-side').textContent,/Brak linku z rozegranej sesji/)
  click('nav [data-view=evidence]')
  assert.match(find('.mg-results').textContent,/Przewoźnik/)
  fill('.mg-filters input','przewoznik')
  click('.mg-line [data-card]')
  assert.equal(find('main h1').textContent,'Przewoźnik')
  click('[data-action=edit]')
  click('.ke-form [name=locked]')
  fill('.ke-form [name=known]','Część relacji')
  click('.ke-form [type=submit]')
  await wait('.ed-sheet .ed-badges span')
  await t.waitFor(()=>assert.ok(!find('.ke-form')))
  assert.match(find('.ed-heading').textContent,/udostępnianie zablokowane/)
  assert.equal(find('.ed-sheet [data-action=share],.ed-sheet [data-share]'),null)
  click('[data-action=edit]')
  assert.equal(find('.ke-form [name=locked]').checked,true)
  click('.ke-form [name=locked]')
  click('.ke-form [type=submit]')
  await wait('.ed-sheet [data-action=share]')
  click('nav [data-view=home]')
  assert.match(find('.session-plan').textContent,/Wróć do planu sesji 1/)
  click('.session-plan')
  click('[data-action=recap]')
  fill('dialog [name=report]','[[Przewoźnik]] pozostał na moście.')
  fill('dialog [name=gm]','Wie, gdzie jest list.')
  click('dialog [type=submit]')
  await t.waitFor(()=>assert.ok(!find('dialog [name=report]')))
  assert.equal(find('.ed-status').textContent,'rozegrana')
  assert.match(find('.ed-secret').textContent,/gdzie jest list/)
  click('nav [data-view=evidence]')
  assert.equal(find('.mg-sessions button').textContent,'Sesja 1')
  click('.mg-sessions button')
  assert.match(find('main h1').textContent,/Sesja 1/)
  click('nav [data-view=home]')
  assert.match(find('.session-plan').textContent,/Zaplanuj sesję 2/)
  click('[data-do=new]')
  click('.choices [data-kind="wydarzenie"]')
  fill('.ke-form [name=title]','Przeprawa')
  fill('.ke-form [name=body]','Niewykorzystany pomysł')
  click('.ke-form [type=submit]')
  await wait('[data-action=outcome]')
  click('[data-action=outcome]')
  assert.equal(find('.ke-form [name=status]').value,'potwierdzone')
  assert.equal(find('.ke-form [name=body]').value,'')
  fill('.ke-form [name=title]','Przejście brodem')
  click('.ke-form [type=submit]')
  await wait('.ed-sheet .ed-links [data-entry]')
  assert.equal(find('main h1').textContent,'Przejście brodem')
  assert.match(find('.ed-links').textContent,/Przeprawa/)
  click('nav [data-view=timeline]')
  click('[data-mode=sesja]')
  assert.match(find('.timeline').textContent,/Sesja 1/)
  assert.doesNotMatch(find('.timeline').textContent,/Przejście brodem/)
  assert.equal(find('[data-mode=konsekwencja]'),null)
  click('[data-mode=historia]')
  assert.match(find('.timeline').textContent,/Przejście brodem/)
  assert.doesNotMatch(find('.timeline').textContent,/Przeprawa/)
  click('[data-mode=wydarzenie]')
  assert.match(find('.timeline').textContent,/Przeprawa/)
  click('.timeline [data-mark]')
  click('[data-transfer]')
  fill('.tl-transfer [name=date]','23 Czasu Zbiorów 2523')
  click('.tl-transfer [type=submit]')
  await wait('[data-mode=historia].selected')
  assert.match(find('.timeline').textContent,/Przeprawa/)
  assert.match(find('.timeline').textContent,/23 Czasu Zbiorów 2523/)
  click('.timeline [aria-current] + .panel [data-mark]')
  click('[data-transfer]')
  click('.tl-transfer [type=submit]')
  await wait('[data-mode=wydarzenie].selected')
  assert.match(find('.timeline').textContent,/Przeprawa/)
})
