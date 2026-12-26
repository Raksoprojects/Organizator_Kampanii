import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import markdownit from 'markdown-it'
import { showDecisions } from '../public/decisions.js'

const scope = 'port'
const original = `# Ustalenia MG

## Pytania

> ### P97 · Przykład w cytacie

~~~
### P98 · Przykład w kodzie
~~~

### P08 · Kto ma **klucz**?

**Odpowiedź MG**

Strażnik.

---

Dopisek poza odpowiedzią.

### P03 · Dokąd płyną?

**Odpowiedź MG**

## Ustalenia

- Brama jest zamknięta.
`

async function openView(t, text = original) {
  const { window } = new JSDOM('<main></main>')
  window.markdownit = markdownit
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const previous = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
  t.after(() => {
    window.close()
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })

  const writes = [], reads = []
  let version = 1
  let current = { rev: 'r1', text }
  function update(text) {
    current = { rev: 'r' + ++version, text }
    return current
  }
  async function api(url, data) {
    if (data === undefined) {
      reads.push(url)
      return current
    }
    writes.push({ url, ...data })
    if (data.rev !== current.rev) throw Object.assign(new Error('Konflikt'), { status: 409 })
    return update(data.text)
  }

  const find = selector => document.querySelector(selector)
  const view = showDecisions(find('main'), { scope, title: 'Port', api, active: () => true, toast() {} })
  t.after(() => view.stop())
  await setImmediate()
  assert.deepEqual(reads, ['/api/decisions?scope=port'])
  async function save() {
    find('dialog[open] [type=submit]').click()
    await setImmediate()
  }
  return { find, view, writes, reads, update, save }
}

test('spis treści prowadzi do pytań i pomija przykłady w kodzie i cytatach', async t => {
  const { find } = await openView(t)
  assert.equal(document.querySelectorAll('h1').length, 1)
  assert.equal(find('h1').textContent, 'Ustalenia MG')
  assert.match(find('summary').textContent, /1\/2/)
  const jumps = [...document.querySelectorAll('nav [data-jump]')]
  assert.deepEqual(jumps.map(b => b.textContent.trim()), [
    'Pytania', 'P08 · Kto ma klucz?', 'P03 · Dokąd płyną?', 'Ustalenia'
  ])
  assert.deepEqual([...document.querySelectorAll('[data-answer]')].map(b => b.dataset.answer), ['P08', 'P03'])
  jumps[1].click()
  assert.equal(document.activeElement, find('article h3 strong').closest('h3'))
})

test('edycja i pierwsza odpowiedź zmieniają wyłącznie właściwy fragment dokumentu', async t => {
  const { find, writes, save } = await openView(t)
  find('[data-answer=P08]').click()
  const draft = find('textarea[name=text]')
  assert.equal(draft.value, 'Strażnik.')
  draft.value = '**Szyper**\n\n- W porcie'
  const edited = original.replace('Strażnik.', draft.value)
  await save()
  assert.deepEqual(writes, [{ url: '/api/decisions', scope, rev: 'r1', text: edited }])
  assert.equal(find('dialog[open]'), null)

  find('[data-answer=P03]').click()
  assert.equal(find('textarea[name=text]').value, '')
  find('textarea[name=text]').value = 'Na północ.'
  await save()
  assert.deepEqual(writes[1], {
    url: '/api/decisions', scope, rev: 'r2', text: edited.replace('## Ustalenia', 'Na północ.\n\n## Ustalenia')
  })
  assert.match(find('summary').textContent, /2\/2/)
})

test('zmiana odpowiedzi zachowuje definicję odnośnika używanego w kolejnym pytaniu', async t => {
  const source = `[port]: https://example.org/port

# Ustalenia MG

### P01 · Gdzie cumują?

**Odpowiedź MG**

Przy moście.

[mapa]: https://example.com/

### P02 · Którędy wrócą?

[Mapa][mapa]
`
  const { find, writes, save } = await openView(t, source)
  assert.equal(document.querySelectorAll('h1').length, 1)
  assert.equal(find('article a').href, 'https://example.com/')
  find('[data-answer=P01]').click()
  const draft = find('textarea[name=text]')
  assert.equal(draft.value, 'Przy moście.')
  draft.value = 'Przy młynie.'
  await save()
  assert.equal(writes[0].text, source.replace('Przy moście.', 'Przy młynie.'))
  assert.equal(find('article a').href, 'https://example.com/')
})

test('wielowierszowa odpowiedź zachowuje końce linii CRLF w całym pliku', async t => {
  const source = original.replaceAll('\n', '\r\n')
  const { find, writes, save } = await openView(t, source)
  find('[data-answer=P08]').click()
  find('textarea[name=text]').value = '**Szyper**\n\n- W porcie'
  await save()
  assert.equal(writes[0].text, source.replace('Strażnik.', '**Szyper**\r\n\r\n- W porcie'))
})

test('nowe pytanie otrzymuje kolejny numer w sekcji pytań przed ustaleniami', async t => {
  const { find, writes, save } = await openView(t)
  find('[data-decision=question]').click()
  find('input[name=title]').value = 'Kiedy wrócą?'
  find('textarea[name=text]').value = 'Po ostatnim rejsie.'
  await save()
  const block = '### P09 · Kiedy wrócą?\n\nPo ostatnim rejsie.\n\n**Odpowiedź MG**\n\n'
  assert.equal(writes[0].text, original.replace('## Ustalenia', block + '## Ustalenia'))
  assert.ok(find('[data-answer=P09]'))
  assert.match(find('summary').textContent, /1\/3/)
})

test('pierwsze ustalenie tworzy dokument, następne korzysta z tej samej sekcji', async t => {
  const { find, writes, save } = await openView(t, '')
  assert.ok(find('.decisions-empty'))
  for (const title of ['Most', 'Brama']) {
    find('[data-decision=note]').click()
    find('input[name=title]').value = title
    find('textarea[name=text]').value = 'Przejście **otwarte**.'
    await save()
  }
  const start = '# Ustalenia MG\n\n## Ustalenia\n\n### Most\n\nPrzejście **otwarte**.\n\n'
  assert.equal(writes[0].text, start)
  assert.equal(writes[1].text, start + '### Brama\n\nPrzejście **otwarte**.\n\n')
  assert.equal(find('article strong').textContent, 'otwarte')
  assert.equal(find('.decisions-empty'), null)
})

test('konflikt 409 zachowuje szkic i wymaga przeniesienia zmian do aktualnej wersji', async t => {
  const { find, view, update, reads, writes, save } = await openView(t)
  find('[data-decision=edit]').click()
  const draft = find('textarea[name=text]')
  assert.equal(draft.value, original)
  draft.value += 'Zmiana lokalna.'
  const remote = update(original + 'Zmiana z telefonu.')
  await view.check()
  assert.equal(reads.length, 1)
  await save()
  assert.equal(writes[0].rev, 'r1')
  assert.equal(reads.length, 2)
  assert.ok(view.busy())
  assert.equal(draft.value, original + 'Zmiana lokalna.')
  assert.ok(draft.readOnly)
  const latest = find('dialog[open] [data-latest]')
  assert.equal(latest.closest('[hidden]'), null)
  assert.equal(latest.value, remote.text)
  await save()
  assert.equal(writes.length, 1)
  assert.match(find('[role=alert]').textContent, /Przenieś/)
  latest.value += '\n\nZmiana lokalna.'
  await save()
  assert.deepEqual(writes[1], { url: '/api/decisions', scope, rev: remote.rev, text: latest.value })
  assert.equal(view.busy(), false)
  assert.match(find('article').textContent, /Zmiana z telefonu\.[\s\S]*Zmiana lokalna\./)
})

test('Markdown wyświetla HTML i opisy obrazów jako tekst, dopuszcza tylko odnośniki HTTP(S)', async t => {
  const title = 'P01 · <img src=x> " data-test="x'
  const { find } = await openView(t, `### ${title}

<script>alert(1)</script>

![Plan portu](https://example.org/obraz.png)

[Plik](file:///plan) [Lokalny](/api/decisions) [Skrypt](javascript:alert(1))

[Mapa](https://example.org/mapa)

**Odpowiedź MG**

</textarea><img src=x>`)
  assert.match(find('article').textContent, /<script>alert\(1\)<\/script>/)
  assert.match(find('article').textContent, /Plan portu/)
  assert.equal(find('nav button').textContent.trim(), title)
  assert.deepEqual([...document.querySelectorAll('a[href]')].map(a => a.href), ['https://example.org/mapa'])
  const link = find('a[href]')
  assert.equal(link.target, '_blank')
  assert.ok(link.relList.contains('noopener') && link.relList.contains('noreferrer'))
  find('[data-answer=P01]').click()
  assert.equal(find('textarea[name=text]').value, '</textarea><img src=x>')
  assert.equal(find('script, img, [data-test]'), null)
})
