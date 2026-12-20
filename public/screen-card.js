import { byTitle, categories, clean, dialog, esc, icon } from './common.js'
import { foldSecrets, makeReader } from './detail.js'
import { fold } from './links.js'

function secret(label, html) {
  return `<details class="ed-secret"><summary>${esc(label)}</summary>${html}</details>`
}

function previewBody(entry, reader) {
  let text = entry.body?.trim() || ''
  const heading = text.match(/^#[ \t]+([^\n]+)\n?/)
  if (heading?.[1].trim() === entry.title) text = text.slice(heading[0].length).trim()
  const used = new Set([entry.title, text])
  const part = (value, label) => {
    const s = value?.trim()
    if (!s || used.has(s)) return ''
    used.add(s)
    return `<section>${label ? `<h3>${label}</h3>` : ''}${reader.render(s)}</section>`
  }
  const body = [
    reader.cover(), part(entry.summary), part(entry.appearance, 'Wygląd'),
    part(entry.next, 'Następny krok'), part(entry.known, 'Wiedza graczy'),
    text && `<div class="ed-prose">${reader.render(text)}</div>`,
    part(entry.development, 'Rozwój'), part(entry.notes, 'Konsekwencje'),
    entry.gm && secret('Notatki MG', reader.render(entry.gm)),
    ...(entry.reveals || []).map((r, i) => secret(
      'Sekret ' + (i + 1) + (r.unlocked ? ' · odblokowany' : ' · zablokowany'),
      (r.condition ? `<b>Warunek</b>${reader.render(r.condition)}` : '') + reader.render(r.text)))
  ].join('')
  return body || '<p class="muted">Ta karta nie ma jeszcze opisu.</p>'
}

export function previewCard(id, ctx) {
  const { index } = ctx
  const card = key => index.byId.get(key)
  if (!card(id) || card(id).deleted) return ctx.toast?.('Karta jest niedostępna.')
  const d = dialog(card(id).title, `<div class="sc-bar row">
    <button data-previous aria-label="Poprzednia karta" title="Poprzednia karta">${icon('arrow-left')}</button>
    <button data-full>${icon('arrow-up-right')} Pełna karta</button>
    <button data-add class="primary"></button>
    <p class="error" role="alert"></p>
  </div><article class="ed-sheet"></article>`)
  d.classList.add('sc-dialog')
  const article = d.querySelector('article'), title = d.querySelector('h2')
  const back = d.querySelector('[data-previous]'), add = d.querySelector('[data-add]')
  const error = d.querySelector('[role=alert]')
  const stack = []
  let current, reader

  function updateAdd() {
    add.hidden = !ctx.addCard || current === ctx.sessionId || ctx.canAddCard?.(current) === false
    add.disabled = !!ctx.hasCard?.(current)
    add.textContent = add.disabled ? 'Już w planie' : 'Dodaj do planu'
  }
  function show(key, anchor = '', previous) {
    const e = card(key)
    if (!e || e.deleted) return
    if (current && !previous) stack.push({ id: current, top: article.scrollTop })
    current = key
    reader = makeReader(e, ctx)
    d.setAttribute('aria-label', e.title)
    title.textContent = e.title
    back.disabled = !stack.length
    error.textContent = ''
    updateAdd()
    const locked = e.meta?.tylko_mg === true
    const hide = locked || e.kind === 'sekret'
    const links = [...new Set([...index.links.get(key), ...index.backlinks.get(key)])]
      .map(card).filter(item => item && !item.deleted && item.id !== key).sort(byTitle)
    const related = links.length ? `<details class="ed-section panel sc-relations">
      <summary>Powiązania · ${links.length}</summary>
      ${links.length > 8 ? '<input type="search" aria-label="Filtruj powiązania" placeholder="Szukaj w powiązaniach…">' : ''}
      <div class="ed-list">${links.map(item => `<button data-entry="${esc(item.id)}">
        <span>${esc(item.title)}</span><small>${esc(categories[item.kind][2])}</small></button>`).join('')}</div>
    </details>` : ''
    const content = related + `<div class="ed-reader">${previewBody(e, reader)}</div>`
    article.innerHTML = `<div class="ed-badges">
      <b>${esc(categories[e.kind][2])}</b>
      <span>Tylko MG${locked ? ' · udostępnianie zablokowane' : ''}</span>
      <span class="ed-status">${esc([e.status || (e.kind === 'wydarzenie' ? 'Propozycja' : ''), clean(e.date)].filter(Boolean).join(' · '))}</span>
    </div>${hide ? secret('Pokaż treść i powiązania MG', content) : content}`
    for (const section of article.querySelectorAll('.ed-prose,.ed-reader > section')) foldSecrets(section)
    for (const missing of article.querySelectorAll('[data-missing]')) {
      missing.disabled = true
      missing.title = 'Nie rozpoznano odnośnika'
    }
    const search = article.querySelector('input')
    if (search) search.oninput = () => {
      const term = fold(search.value.trim())
      for (const row of search.nextElementSibling.children) row.hidden = !fold(row.textContent).includes(term)
    }
    article.scrollTop = previous?.top || 0
    if (anchor) {
      const target = [...article.querySelectorAll('h1,h2,h3,h4,h5,h6')]
        .find(h => fold(h.textContent.trim()) === fold(anchor.trim()))
      if (target && !target.closest('details:not([open])')) target.scrollIntoView?.({ block: 'start' })
    }
  }

  article.onclick = event => {
    const link = event.target.closest('[data-entry],[data-photo]')
    if (!link) return
    event.preventDefault()
    if (link.dataset.photo !== undefined) return reader.zoom(Number(link.dataset.photo))
    show(link.dataset.entry, link.dataset.anchor)
    back.focus({ preventScroll: true })
  }
  back.onclick = () => {
    const previous = stack.pop()
    if (previous) show(previous.id, '', previous)
  }
  d.querySelector('[data-full]').onclick = () => { d.close(); ctx.go('entry', current) }
  add.onclick = () => {
    if (add.hidden || add.disabled) return
    error.textContent = ''
    try {
      if (ctx.addCard(current) === false) error.textContent = 'Nie dodano karty. Sprawdź limit materiałów na ekranie MG.'
      updateAdd()
    } catch (err) {
      error.textContent = err.message
    }
  }
  show(id)
  return d
}
