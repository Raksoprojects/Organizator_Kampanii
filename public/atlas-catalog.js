import { byTitle, dialog, esc, icon } from './common.js'
import { fold } from './links.js'
import { openPlaces } from './places.js'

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
      <small>JPG, PNG, GIF lub WebP do 16 MiB</small>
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
      if (image.size > 16 * 1024 * 1024) throw Error('Plik przekracza 16 MiB. Wybierz mniejszy obraz.')
      const file = await ctx.upload(image, { map: true })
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
  const scope = entry.scope === 'world' ? 'Wspólny świat' : 'Mapa kampanii'
  const search = fold([entry.title, entry.aliases, entry.tags, scope].join(' '))
  function feature(row, i, route) {
    const card = row.target && index.byId.get(row.target)
    const submap = row.mapTarget && index.byId.get(row.mapTarget)
    const sheet = sheets.get(row.file)
    const region = route && row.kind === 'region'
    const [type, plural] = region ? ['Obszar', 'Obszary'] : !route ? ['Pinezka', 'Pinezki'] :
      row.stage === 'travelled' ? ['Przebyta trasa', 'Przebyte trasy'] :
      row.stage === 'planned' ? ['Planowana trasa', 'Planowane trasy'] : ['Trasa', 'Trasy']
    const title = row.label || card?.title || type
    const info = [route && type, card?.title !== title ? card?.title : '', row.layer, sheets.size > 1 && sheet].filter(Boolean).join(' · ')
    return { title, info, i, route, region, search: fold([type, plural, title, card?.kind, card?.title, card?.aliases, submap?.title, submap?.aliases, row.layer, row.note, sheet].join(' ')) }
  }
  const pins = (entry.markers || []).map((row, i) => feature(row, i, false))
  const paths = (entry.mapRoutes || []).map((row, i) => feature(row, i, true))
  const regions = paths.filter(f => f.region).length
  return { entry, scope, search, pins: pins.length, paths: paths.length - regions, regions, sheets, items: pins.concat(paths) }
}

function tile({ entry, scope, sheets, pins, paths, regions }) {
  const file = entry.images?.[0]?.file
  const cover = file ? `<img loading="lazy" decoding="async" src="/api/image?file=${encodeURIComponent(file)}&amp;preview=1" alt="">` : icon('image-plus')
  return `<article class="panel ac-map" data-map="${esc(entry.id)}">
    <button class="ac-cover" data-open aria-label="${file ? 'Otwórz mapę' : 'Dodaj obraz'} · ${esc(entry.title)} · ${scope}">
      ${cover}<span class="ac-scope">${icon(entry.scope === 'world' ? 'globe' : 'book-open')}${scope}</span>
      <span>${icon(file ? 'maximize-2' : 'pencil')}${file ? 'Otwórz mapę' : 'Dodaj obraz'}</span>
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
        <span>${icon('pentagon')} Obszary · ${regions}</span>
      </div>
      <div class="ac-features"></div>
    </div>
  </article>`
}

function drawFeatures({ list, features, limit }) {
  list.innerHTML = features.slice(0, limit).map(f => `<button class="ac-feature" ${f.route ? 'data-path' : 'data-marker'}="${f.i}">
    ${icon(f.region ? 'pentagon' : f.route ? 'route' : 'map-pin')}<span class="rowtext"><strong>${esc(f.title)}</strong>
    ${f.info ? `<small>${esc(f.info)}</small>` : ''}</span>${icon('chevron-right')}</button>`).join('') +
    (features.length > limit ? `<button class="more" data-more>${icon('chevron-down')} Pokaż więcej · pozostało ${features.length - limit}</button>` : '')
  paint(list)
}

export function showAtlasCatalog(el, ctx) {
  const maps = ctx.entries.filter(e => e.kind === 'mapa' && !e.deleted)
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || byTitle(a, b))
    .map(e => describe(e, ctx.index))
  const byId = new Map(maps.map(m => [m.entry.id, m]))
  el.innerHTML = `<section class="atlas-catalog">
    <header class="view-head"><div><div class="eyebrow">${icon('lock-keyhole')} Tylko MG · ${esc(ctx.title)}</div><h1>Atlas</h1></div>
      <div class="row"><button data-places>${icon('book-open-text')} Kompendium</button>
      ${maps.length ? `<button class="primary" data-create>${icon('plus')} Nowa mapa</button>` : ''}</div>
    </header>
    ${maps.length ? `<div class="ac-filter"><label>${icon('search')}<input type="search" aria-label="Szukaj w atlasie" placeholder="Mapa, pinezka, trasa, obszar lub karta…"></label>
      <small role="status"></small></div><div class="ac-results">${maps.map(tile).join('')}</div>
      <div class="panel empty" hidden>${icon('search-x')} Brak pasujących map.<button data-clear>Wyczyść wyszukiwanie</button></div>` :
      `<div class="panel ac-empty">
        <div class="ac-compass" aria-hidden="true">${icon('compass')}</div>
        <h2>Pierwsza mapa</h2><p>Wgraj plan miasta lub zacznij od pustej siatki. Zaznacz miejsca, połącz je z kartami i wytycz trasę drużyny.</p>
        <div class="row"><button class="primary" data-create>${icon('image-plus')} Dodaj obraz</button>
          <button data-create="grid">${icon('grid-2x2')} Pusta siatka</button></div>
      </div>`}
  </section>`
  const root = el.querySelector('.atlas-catalog')
  const input = root.querySelector('input'), results = root.querySelector('.ac-results')
  // Okładki są dużymi oryginałami. Przy filtrowaniu zachowaj ich elementy i zmieniaj tylko listy trafień.
  const tiles = new Map(maps.map((map, i) => {
    const node = results.children[i]
    return [map, { node, list: node.querySelector('.ac-features') }]
  }))
  function draw() {
    const terms = fold(input.value.trim()).split(/\s+/)
    let count = 0
    for (const [map, state] of tiles) {
      const remaining = terms.filter(t => !map.search.includes(t))
      const features = remaining.length ? map.items.filter(f => remaining.every(t => f.search.includes(t))) : map.items
      state.node.hidden = !!remaining.length && !features.length
      if (state.node.hidden) continue
      count++
      const limit = maps.length === 1 ? 6 : 3
      const unchanged = state.limit === limit && state.features.length === features.length &&
        features.slice(0, limit).every((f, i) => f === state.features[i])
      state.features = features
      state.limit = limit
      if (!unchanged) drawFeatures(state)
    }
    root.querySelector('[role=status]').textContent = 'Mapy · ' + count + ' z ' + maps.length
    results.classList.toggle('ac-single', count === 1)
    root.querySelector('.empty').hidden = count !== 0
  }
  paint(root)
  if (input) {
    input.oninput = draw
    draw()
  }
  root.onclick = ev => {
    const b = ev.target.closest('button')
    if (!b) return
    if(b.hasAttribute('data-places'))return openPlaces(ctx)
    const { create, clear, more, path, marker, open } = b.dataset
    if (create !== undefined) return newMap(ctx, create === 'grid')
    if (clear !== undefined) { input.value = ''; draw(); input.focus(); return }
    const map = byId.get(b.closest('[data-map]')?.dataset.map)
    if (!map) return
    if (more !== undefined) {
      const state = tiles.get(map)
      const first = state.limit
      state.limit += 20
      drawFeatures(state)
      state.list.querySelectorAll('.ac-feature')[first]?.focus()
      return
    }
    if (!map.sheets.size && open !== undefined) return ctx.edit(map.entry)
    if (marker !== undefined) return ctx.atlas(map.entry, Number(marker))
    if (path !== undefined) return ctx.atlas(map.entry, undefined, Number(path))
    if (open !== undefined) return ctx.atlas(map.entry)
  }
}
