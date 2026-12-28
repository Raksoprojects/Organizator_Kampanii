import { byTitle, dialog, esc, icon } from './common.js'
import { fold } from './links.js'

function paint(root) {
  window.lucide.createIcons({ root })
}

// Pusta plansza jest zwykłą ilustracją. Można ją kopiować i przenosić razem z mapą.
function gridFile() {
  const page = document.createElement('canvas')
  page.width = 1600
  page.height = 1000
  const pen = page.getContext('2d')
  if (!pen) throw Error('Nie udało się przygotować siatki. Wybierz obraz z urządzenia.')
  const paper = pen.createRadialGradient(800, 490, 60, 800, 500, 950)
  paper.addColorStop(0, '#f3e5c4')
  paper.addColorStop(.8, '#ebd6ae')
  paper.addColorStop(1, '#d6b98d')
  pen.fillStyle = paper
  pen.fillRect(0, 0, page.width, page.height)
  for (const step of [50, 250]) {
    pen.beginPath()
    for (let x = 0; x <= page.width; x += step) {
      pen.moveTo(x + .5, 0)
      pen.lineTo(x + .5, page.height)
    }
    for (let y = 0; y <= page.height; y += step) {
      pen.moveTo(0, y + .5)
      pen.lineTo(page.width, y + .5)
    }
    pen.strokeStyle = step === 50 ? '#6d533629' : '#6d533655'
    pen.stroke()
  }
  return new Promise((resolve, reject) => page.toBlob(blob => {
    if (!blob) return reject(Error('Nie udało się zapisać obrazu planszy.'))
    resolve(new File([blob], 'siatka.png', { type: 'image/png' }))
  }, 'image/png'))
}

export function newMap(ctx, useGrid = false) {
  const d = dialog('Nowa mapa', `<form class="stack ac-create">
    <label>Nazwa mapy<input name="title" maxlength="350" required autofocus placeholder="Np. Dolina Białego Wilka"></label>
    <fieldset><legend>Plansza</legend><div class="ac-sources">
      <label><input type="radio" name="source" value="file" ${useGrid ? '' : 'checked'}>${icon('image-plus')} Własny obraz</label>
      <label><input type="radio" name="source" value="grid" ${useGrid ? 'checked' : ''}>${icon('grid-2x2')} Pusta siatka</label>
    </div></fieldset>
    <label data-file>Wybierz obraz z urządzenia
      <input type="file" name="picture" accept="image/png,image/jpeg,image/gif,image/webp">
      <small>JPG, PNG, GIF lub WebP do 8 MiB</small>
    </label>
    <div data-grid hidden><div class="ac-grid-sample" aria-hidden="true"></div>
      <small>Pergamin z siatką 32 × 20 pól. Skalę ustawisz na mapie.</small></div>
    <p class="error" role="alert"></p>
    <div class="row end"><button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary">${icon('map')}<span aria-live="polite">Utwórz mapę</span></button></div>
  </form>`)
  const form = d.querySelector('form')
  const { source, picture, title } = form.elements
  const error = form.querySelector('[role=alert]')
  const close = d.querySelector('[data-close]'), submit = form.querySelector('[type=submit]')
  const progress = submit.querySelector('span')
  function choose() {
    const grid = source.value === 'grid'
    form.querySelector('[data-grid]').hidden = !grid
    form.querySelector('[data-file]').hidden = picture.disabled = grid
    picture.required = !grid
    error.textContent = ''
  }
  for (const radio of source) radio.onchange = choose
  choose()
  picture.onchange = () => {
    error.textContent = ''
    const file = picture.files[0]
    if (file && !title.value.trim()) title.value = file.name.replace(/\.[^.]+$/, '').slice(0, title.maxLength)
  }
  form.querySelector('[data-cancel]').onclick = () => d.close()
  d.oncancel = ev => { if (submit.disabled) ev.preventDefault() }
  form.onsubmit = async ev => {
    ev.preventDefault()
    if (submit.disabled) return
    const name = title.value.trim()
    const grid = source.value === 'grid'
    error.textContent = ''
    try {
      if (!name) {
        title.focus()
        throw Error('Podaj nazwę mapy.')
      }
      submit.disabled = close.disabled = form.inert = true
      progress.textContent = 'Zapisuję…'
      const image = grid ? await gridFile() : picture.files[0]
      if (!image || !/^image\/(png|jpeg|gif|webp)$/.test(image.type)) throw Error('Wybierz obraz JPG, PNG, GIF lub WebP.')
      if (image.size > 8388608) throw Error('Plik przekracza 8 MiB. Wybierz mniejszy obraz.')
      const file = await ctx.upload(image)
      await ctx.createMap({ kind: 'mapa', title: name, images: [{ file, caption: name }] })
      d.close()
    } catch (err) {
      submit.disabled = close.disabled = form.inert = false
      progress.textContent = 'Utwórz mapę'
      error.textContent = err.message || 'Nie udało się utworzyć mapy.'
    }
  }
  return d
}

function describe(entry, index) {
  const sheets = new Map((entry.images || []).map((image, i) => [image.file, image.caption || 'Plansza ' + (i + 1)]))
  const search = fold([entry.title, entry.aliases, entry.tags].join(' '))
  function feature(row, i, route) {
    const card = row.target && index.byId.get(row.target)
    const sheet = sheets.get(row.file)
    const title = row.label || card?.title || (route ? 'Trasa' : 'Pinezka')
    const info = [card?.title !== title ? card?.title : '', row.layer, sheets.size > 1 ? sheet : ''].filter(Boolean).join(' · ')
    return { title, info, i, route, search: fold([title, card?.title, card?.aliases, row.layer, sheet].join(' ')) }
  }
  const pins = (entry.markers || []).map((row, i) => feature(row, i, false))
  const paths = (entry.mapRoutes || []).map((row, i) => feature(row, i, true))
  return { entry, search, pins: pins.length, paths: paths.length, sheets, items: pins.concat(paths) }
}

function tile(map, features, limit) {
  const { entry, sheets, pins, paths } = map
  const file = entry.images?.[0]?.file
  const cover = file ? `<img loading="lazy" src="/api/image?file=${encodeURIComponent(file)}" alt="">` : icon('image-plus')
  return `<article class="panel ac-map" data-map="${esc(entry.id)}">
    <button class="ac-cover" data-open aria-label="${file ? 'Otwórz mapę' : 'Dodaj obraz'} · ${esc(entry.title)}">
      ${cover}<span>${icon(file ? 'maximize-2' : 'pencil')}${file ? 'Otwórz mapę' : 'Dodaj obraz'}</span>
    </button>
    <div class="ac-info">
      <div class="ac-heading">
        <h2><button data-open>${entry.pinned ? icon('pin') : ''}${esc(entry.title)}</button></h2>
        <button class="bare" data-card="${esc(entry.id)}" title="Karta mapy" aria-label="Karta mapy · ${esc(entry.title)}">${icon('book-open')}</button>
      </div>
      <div class="ac-stats">
        <span>${icon('layers')} Plansze · ${sheets.size}</span>
        <span>${icon('map-pin')} Pinezki · ${pins}</span>
        <span>${icon('route')} Trasy · ${paths}</span>
      </div>
      ${features.slice(0, limit).map(f => `<button class="ac-feature" ${f.route ? 'data-path' : 'data-marker'}="${f.i}">
        ${icon(f.route ? 'route' : 'map-pin')}<span class="rowtext"><strong>${esc(f.title)}</strong>
        ${f.info ? `<small>${esc(f.info)}</small>` : ''}</span>${icon('chevron-right')}</button>`).join('')}
      ${features.length > limit ? `<button class="more" data-more>${icon('chevron-down')} Pokaż więcej · pozostało ${features.length - limit}</button>` : ''}
    </div>
  </article>`
}

export function showAtlasCatalog(el, ctx) {
  const maps = ctx.entries.filter(e => e.kind === 'mapa' && !e.deleted)
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || byTitle(a, b))
    .map(e => describe(e, ctx.index))
  const byId = new Map(maps.map(m => [m.entry.id, m]))
  el.innerHTML = `<section class="atlas-catalog">
    <header class="view-head"><div><div class="eyebrow">${icon('lock-keyhole')} Tylko MG · ${esc(ctx.title)}</div><h1>Atlas</h1></div>
      ${maps.length ? `<button class="primary" data-create>${icon('plus')} Nowa mapa</button>` : ''}
    </header>
    ${maps.length ? `<div class="ac-filter"><label>${icon('search')}<input type="search" aria-label="Szukaj w atlasie" placeholder="Mapa, pinezka, trasa lub karta…"></label>
      <small role="status"></small></div><div class="ac-results"></div>` :
      `<div class="panel ac-empty">
        <div class="ac-compass" aria-hidden="true">${icon('compass')}</div>
        <h2>Pierwsza mapa</h2><p>Wgraj plan miasta lub zacznij od pustej siatki. Zaznacz miejsca, połącz je z kartami i wytycz trasę drużyny.</p>
        <div class="row"><button class="primary" data-create>${icon('image-plus')} Dodaj obraz</button>
          <button data-create="grid">${icon('grid-2x2')} Pusta siatka</button></div>
      </div>`}
  </section>`
  const root = el.querySelector('.atlas-catalog')
  const input = root.querySelector('input'), results = root.querySelector('.ac-results')
  const sizes = new Map()
  function draw() {
    const terms = fold(input.value.trim()).split(/\s+/)
    const rows = []
    sizes.clear()
    for (const map of maps) {
      const remaining = terms.filter(t => !map.search.includes(t))
      const features = remaining.length ? map.items.filter(f => remaining.every(t => f.search.includes(t))) : map.items
      if (remaining.length && !features.length) continue
      const limit = maps.length === 1 ? 6 : 3
      sizes.set(map, { features, limit })
      rows.push(tile(map, features, limit))
    }
    root.querySelector('[role=status]').textContent = 'Mapy · ' + rows.length + ' z ' + maps.length
    results.innerHTML = rows.join('') || `<div class="panel empty">${icon('search-x')} Brak pasujących map.<button data-clear>Wyczyść wyszukiwanie</button></div>`
    paint(results)
  }
  if (input) {
    input.oninput = draw
    draw()
  }
  root.onclick = ev => {
    const b = ev.target.closest('button')
    if (!b) return
    const { create, clear, more, path, marker, open } = b.dataset
    if (create !== undefined) return newMap(ctx, create === 'grid')
    if (clear !== undefined) { input.value = ''; draw(); input.focus(); return }
    const map = byId.get(b.closest('[data-map]')?.dataset.map)
    if (!map) return
    if (more !== undefined) {
      const state = sizes.get(map)
      const old = b.closest('[data-map]')
      const first = state.limit
      state.limit += 20
      old.outerHTML = tile(map, state.features, state.limit)
      paint(results)
      const current = [...results.children].find(node => node.dataset.map === map.entry.id)
      current.querySelectorAll('.ac-feature')[first]?.focus()
      return
    }
    if (!map.sheets.size && open !== undefined) return ctx.edit(map.entry)
    if (marker !== undefined) return ctx.atlas(map.entry, Number(marker))
    if (path !== undefined) return ctx.atlas(map.entry, undefined, Number(path))
    if (open !== undefined) return ctx.atlas(map.entry)
  }
  paint(root)
}
