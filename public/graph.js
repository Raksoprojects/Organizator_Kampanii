import { fold } from './links.js'

const icons = {
  bn: 'user-round', bg: 'shield', sesja: 'book-open', wydarzenie: 'calendar-days',
  lokacja: 'map-pin', frakcja: 'flag', przedmiot: 'package', stworzenie: 'paw-print',
  sekret: 'key-round', mapa: 'map', wątek: 'git-branch', konsekwencja: 'footprints',
}
const kindName = kind => ['bn', 'bg'].includes(kind) ? kind.toUpperCase() : kind
const compare = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' }).compare
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const icon = name => '<i data-lucide="' + name + '"></i>'

// Współrzędne są niezależne od rozmiaru okna i poziomu powiększenia.
function layout(i, count, narrow) {
  if (narrow) {
    const top = Math.ceil(count / 2)
    const rowSize = i < top ? top : count - top
    const column = i < top ? i : i - top
    return [rowSize === 1 ? 0 : column * 192 - 96, i < top ? -138 : 138]
  }
  const angle = i * 2 * Math.PI / count - (count <= 2 ? 0 : Math.PI / 2)
  return [Math.round(282 * Math.cos(angle)), Math.round(158 * Math.sin(angle))]
}

export function mountGraph(el, { entries, index, focusId, open, save, select }) {
  const center = index.byId.get(focusId) ?? entries[0]
  if (!center) {
    el.textContent = 'Dodaj pierwszą kartę, aby utworzyć mapę powiązań.'
    return
  }
  const id = center.id
  const related = new Set(center.related)
  const outgoing = index.links.get(id)
  const incoming = index.backlinks.get(id)
  const neighbours = [...new Set([...outgoing, ...incoming])]
    .map(key => index.byId.get(key))
    .sort((a, b) => Number(related.has(b.id)) - Number(related.has(a.id)) || compare(a.title, b.title))
  const names = new Map(entries.map(e => [e.id, fold([e.title, ...(e.aliases ?? [])].join(' '))]))
  const positions = { ...center.positions }
  let active = center, page = 0, narrow, addMode = false, busy = false
  let zoom = 1, panX = 0, panY = 0
  const nodes = new Map()
  const root = document.createElement('div')
  const refreshIcons = () => window.lucide?.createIcons({ root })
  root.className = 'rg'
  root.innerHTML = `
    <div class="rg-tools">
      <div class="rg-picker">
        <label>${icon('focus')}<input type="search" autocomplete="off" aria-label="Wybierz centrum mapy" placeholder="Szukaj karty…"></label>
        <div class="rg-results" hidden></div>
      </div>
      <button class="rg-add primary">${icon('link-2')} Połącz z kartą</button>
    </div>
    <div class="rg-filters">
      <select aria-label="Typ powiązanej karty"><option value="">Wszystkie typy</option></select>
      <input type="search" placeholder="Filtruj powiązania…" aria-label="Filtruj powiązania">
      <div class="rg-pages">
        <output aria-live="polite"></output>
        <button aria-label="Poprzednia strona">${icon('chevron-left')}</button>
        <button aria-label="Następna strona">${icon('chevron-right')}</button>
      </div>
    </div>
    <div class="rg-stage">
      <div class="rg-world">
        <svg class="rg-lines" width="1" height="1" aria-hidden="true"></svg>
      </div>
      <p class="rg-empty"></p>
      <div class="rg-zoom">
        <button aria-label="Pomniejsz" title="Pomniejsz">${icon('minus')}</button>
        <button title="Dopasuj do okna" aria-label="Dopasuj do okna"></button>
        <button aria-label="Powiększ" title="Powiększ">${icon('plus')}</button>
      </div>
      <div class="rg-layout">
        <button title="Przywróć automatyczny układ tej mapy" aria-label="Przywróć automatyczny układ tej mapy">${icon('rotate-ccw')}</button>
        <button disabled>${icon('save')} Zapisz układ</button>
      </div>
    </div>
    <div class="rg-detail">
      <div><strong></strong><span></span></div>
      <button class="rg-unlink">${icon('unlink')} Odłącz</button>
      <button class="rg-focus">${icon('focus')} Wyśrodkuj</button>
      <button class="rg-open">${icon('arrow-up-right')} Otwórz kartę</button>
    </div>
    <p class="rg-error" role="alert" hidden></p>`
  el.replaceChildren(root)
  const $ = selector => root.querySelector(selector)
  const stage = $('.rg-stage'), world = $('.rg-world'), lines = $('.rg-lines')
  const filter = $('.rg-filters input'), type = $('select')
  const [prev, next] = root.querySelectorAll('.rg-pages button')
  const [out, fitButton, plus] = root.querySelectorAll('.rg-zoom button')
  const [reset, store] = root.querySelectorAll('.rg-layout button')
  const picker = $('.rg-picker'), input = $('.rg-picker input'), results = $('.rg-results')
  const add = $('.rg-add'), unlink = $('.rg-unlink'), focus = $('.rg-focus')
  const error = $('.rg-error')
  unlink.title = 'Usuń ręczne powiązanie z tej karty. Odsyłacze z tekstu i innych kart pozostaną.'
  for (const kind of [...new Set(neighbours.map(e => e.kind))].sort(compare)) {
    type.add(new Option(kindName(kind), kind))
  }

  async function persist(patch) {
    if (busy) return
    busy = true
    error.hidden = true
    root.setAttribute('aria-busy', 'true')
    try {
      await save({ ...patch, positions })
    } catch (err) {
      error.textContent = err.message || 'Nie udało się zapisać mapy.'
      error.hidden = false
    } finally {
      busy = false
      root.removeAttribute('aria-busy')
    }
  }

  function showResults() {
    const query = !addMode && input.value === center.title ? '' : fold(input.value.trim())
    const choices = entries.filter(e => e.id !== id && (!addMode || !related.has(e.id)) && names.get(e.id).includes(query))
      .sort((a, b) => Number(names.get(b.id).startsWith(query)) - Number(names.get(a.id).startsWith(query)) || compare(a.title, b.title))
    results.replaceChildren()
    if (!choices.length) results.textContent = 'Brak pasujących kart.'
    for (const e of choices.slice(0, 40)) {
      const option = document.createElement('button')
      option.textContent = e.title
      const hint = document.createElement('small')
      hint.textContent = kindName(e.kind) + ' · ' + (e.scope === 'world' ? 'Świat' : 'Kampania')
      option.title = e.path || e.title
      option.append(hint)
      option.onclick = () => {
        results.hidden = true
        if (addMode) persist({ related: [...related, e.id] })
        else select(e.id)
      }
      results.append(option)
    }
    results.hidden = false
  }
  function setMode(adding) {
    addMode = adding
    add.innerHTML = adding ? icon('x') + ' Anuluj' : icon('link-2') + ' Połącz z kartą'
    input.value = adding ? '' : center.title
    input.placeholder = adding ? 'Wyszukaj kartę do połączenia…' : 'Szukaj karty…'
    input.setAttribute('aria-label', adding ? 'Połącz z kartą' : 'Wybierz centrum mapy')
    results.hidden = true
    refreshIcons()
    if (adding) input.focus()
  }
  add.onclick = () => setMode(!addMode)
  input.onfocus = () => { input.select(); showResults() }
  input.oninput = showResults
  input.onclick = () => { if (results.hidden) showResults() }
  results.onmousedown = event => event.preventDefault()
  picker.onfocusout = event => {
    if (!picker.contains(event.relatedTarget)) {
      results.hidden = true
      if (!addMode) input.value = center.title
    }
  }
  picker.onkeydown = event => {
    const target = event.target
    if (event.key === 'Escape') {
      setMode(false)
      input.blur()
    } else if (event.key === 'Enter' && target === input && !results.hidden && input.value.trim() && (addMode || input.value !== center.title)) {
      results.firstElementChild?.click()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (target === input) results.firstElementChild?.focus()
      else if (event.key === 'ArrowDown') target.nextElementSibling?.focus()
      else (target.previousElementSibling || input).focus()
    }
  }

  function highlight(entry) {
    active = entry
    const main = entry === center
    const manual = related.has(entry.id)
    for (const [key, { button, edge }] of nodes) {
      button.setAttribute('aria-pressed', String(entry.id === key))
      edge?.classList.toggle('is-active', entry.id === key)
    }
    $('.rg-detail strong').textContent = entry.title
    const direction = outgoing.has(entry.id)
      ? incoming.has(entry.id) ? 'W obie strony' : 'Od centrum'
      : 'Do centrum'
    $('.rg-detail span').textContent = main ? 'Centrum mapy · Przeciągnij karty, by zmienić układ.'
      : [kindName(entry.kind), direction, manual ? 'Połączono ręcznie' : ''].filter(Boolean).join(' · ')
    focus.hidden = main
    unlink.hidden = !manual
  }
  $('.rg-open').onclick = () => open(active.id)
  focus.onclick = () => select(active.id)
  unlink.onclick = () => persist({ related: [...related].filter(key => key !== active.id) })
  store.onclick = () => persist({})
  reset.onclick = () => {
    for (const key of Object.keys(positions)) delete positions[key]
    store.disabled = false
    draw()
  }

  function moveNode(key, point) {
    positions[key] = point
    nodes.get(key).point = point
    store.disabled = false
    reset.disabled = false
    placeNodes()
  }

  function addNode(entry, fallback) {
    const button = document.createElement('button')
    button.className = 'rg-node' + (entry === center ? ' rg-center' : '')
    button.innerHTML = '<span>' + icon(icons[entry.kind] || 'file-text') + '<small></small></span><b></b>'
    button.querySelector('small').textContent = kindName(entry.kind)
    button.querySelector('b').textContent = entry.title
    button.title = entry.title
    button.onclick = () => highlight(entry)
    button.ondblclick = () => open(entry.id)
    button.onkeydown = event => {
      const step = event.shiftKey ? 30 : 8
      const delta = { ArrowUp: [0, -step], ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0] }[event.key]
      if (!delta) return
      event.preventDefault()
      highlight(entry)
      moveNode(entry.id, nodes.get(entry.id).point.map((n, i) => n + delta[i]))
    }
    let edge
    if (entry !== center) {
      edge = document.createElementNS(lines.namespaceURI, 'line')
      if (related.has(entry.id)) edge.classList.add('is-manual')
      lines.append(edge)
    }
    world.append(button)
    nodes.set(entry.id, { button, edge, point: positions[entry.id] || fallback })
    button.onpointerdown = event => start(event, entry)
  }
  function placeNodes() {
    const [cx, cy] = nodes.get(id).point
    for (const { button, point: [x, y], edge } of nodes.values()) {
      button.style.left = x + 'px'
      button.style.top = y + 'px'
      if (edge) {
        edge.setAttribute('x1', cx)
        edge.setAttribute('y1', cy)
        edge.setAttribute('x2', x)
        edge.setAttribute('y2', y)
      }
    }
  }
  function transform() {
    world.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')'
    fitButton.textContent = Math.round(zoom * 100) + '%'
  }
  function fit() {
    if (!stage.clientWidth || stage.clientHeight <= 80) return
    const points = [...nodes.values()].map(n => n.point)
    const xs = points.map(p => p[0]), ys = points.map(p => p[1])
    const width = Math.max(...xs) - Math.min(...xs) + 188
    const height = Math.max(...ys) - Math.min(...ys) + 100
    zoom = Math.min(1.16, stage.clientWidth / width, (stage.clientHeight - 80) / height)
    panX = -(Math.min(...xs) + Math.max(...xs)) / 2 * zoom
    panY = -(Math.min(...ys) + Math.max(...ys)) / 2 * zoom
    transform()
  }
  function magnify(ratio, x = 0, y = 0) {
    const newZoom = clamp(zoom * ratio, .12, 3)
    panX = x + (panX - x) * newZoom / zoom
    panY = y + (panY - y) * newZoom / zoom
    zoom = newZoom
    transform()
  }
  out.onclick = () => magnify(1 / 1.25)
  plus.onclick = () => magnify(1.25)
  fitButton.onclick = fit
  stage.onwheel = event => {
    event.preventDefault()
    const box = stage.getBoundingClientRect()
    magnify(event.deltaY < 0 ? 1.1 : 1 / 1.1, event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2)
  }

  let drag
  function start(event, entry) {
    if (event.button !== 0 || !event.isPrimary) return
    drag = {
      key: entry?.id, pointer: event.pointerId, x: event.clientX, y: event.clientY,
      origin: entry ? nodes.get(entry.id).point : [panX, panY],
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (entry) highlight(entry)
  }
  stage.onpointerdown = event => { if (!event.target.closest('button')) start(event) }
  stage.onpointermove = event => {
    if (drag?.pointer !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (Math.hypot(dx, dy) < 3) return
    if (drag.key) {
      const point = [Math.round(drag.origin[0] + dx / zoom), Math.round(drag.origin[1] + dy / zoom)]
      moveNode(drag.key, point)
    } else {
      panX = drag.origin[0] + dx
      panY = drag.origin[1] + dy
      transform()
    }
  }
  stage.onlostpointercapture = event => { if (drag?.pointer === event.pointerId) drag = null }

  function draw() {
    narrow = stage.clientWidth < 640
    const size = narrow ? 4 : 8
    const query = fold(filter.value.trim())
    const list = neighbours.filter(e => (!type.value || e.kind === type.value) && names.get(e.id).includes(query))
    page = clamp(page, 0, Math.max(0, Math.ceil(list.length / size) - 1))
    const offset = page * size
    const visible = list.slice(offset, offset + size)
    $('output').textContent = list.length ? `${offset + 1}–${offset + visible.length} z ${list.length}` : '0'
    prev.disabled = page === 0
    next.disabled = offset + size >= list.length
    reset.disabled = !Object.keys(positions).length
    $('.rg-empty').textContent = list.length ? '' : neighbours.length ? 'Brak pasujących powiązań.' : 'Połącz kartę z inną lub dodaj link [[tytuł]] w treści.'
    world.replaceChildren(lines)
    lines.replaceChildren()
    nodes.clear()
    addNode(center, [0, 0])
    visible.forEach((entry, i) => addNode(entry, layout(i, visible.length, narrow)))
    highlight(center)
    placeNodes()
    fit()
    refreshIcons()
  }
  filter.oninput = type.onchange = () => { page = 0; draw() }
  prev.onclick = () => { page--; draw() }
  next.onclick = () => { page++; draw() }
  setMode(false)
  draw()
  const observer = new ResizeObserver(() => {
    if (!stage.isConnected) return observer.disconnect()
    if (!stage.clientWidth) return
    if ((stage.clientWidth < 640) !== narrow) draw()
    else fit()
  })
  observer.observe(stage)
}
