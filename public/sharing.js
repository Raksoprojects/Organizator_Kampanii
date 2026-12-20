const renderIcons = () => window.lucide.createIcons()
const dateFormat = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeStyle: 'short' })
const date = value => dateFormat.format(new Date(value))
const errorBox = '<p class="sh-error" role="alert"></p>'

// Keep validation messages beside the action, including in modal dialogs.
function bindForm(form, fn) {
  form.onsubmit = async event => {
    event.preventDefault()
    const button = form.querySelector('[type=submit]')
    if (button.disabled) return
    const error = form.querySelector('.sh-error')
    error.textContent = ''
    button.disabled = true
    try { await fn(new FormData(form)) }
    catch (e) { error.textContent = e.message }
    finally { button.disabled = false }
  }
}

function accountDialog(ctx, action, item, refresh) {
  const { esc, icon, dialog, api, toast } = ctx
  const [title, submit, description, success] = {
    player: ['Dodaj gracza', 'Utwórz konto', 'Przekaż graczowi login i hasło prywatnie.', 'Utworzono konto gracza.'],
    reset: ['Zmień hasło', 'Zapisz hasło', 'Gracz zostanie wylogowany na wszystkich urządzeniach.', 'Hasło zostało zmienione.'],
    remove: ['Usuń konto gracza', 'Usuń konto', 'Gracz straci dostęp do wszystkich swoich materiałów. Usuniesz również jego kopie fragmentów.', 'Usunięto konto gracza.'],
    revoke: ['Cofnij dostęp', 'Cofnij dostęp', 'Fragment zniknie ze skrzynki tego gracza po odświeżeniu. Pozostali odbiorcy zachowają swoje kopie.', 'Dostęp cofnięty.']
  }[action]
  const account = action === 'player' || action === 'reset'
  const modal = dialog(title, `<form class="stack sh-form">
    ${item ? `<strong>${esc(item.login)}${action === 'revoke' ? ' · ' + esc(item.title) : ''}</strong>` : ''}
    <p class="muted">${description}</p>
    ${action === 'player' ? '<label>Login<input name="login" required minlength="2" maxlength="48" autocomplete="off"></label>' : ''}
    ${account ? `<label>Nowe hasło (min. 10 znaków)<input name="password" type="password" required minlength="10" maxlength="256" autocomplete="new-password"></label>
      <label class="sh-check"><input type="checkbox" name="reveal">Pokaż hasło</label>` : ''}
    ${errorBox}
    <div class="row sh-actions"><button type="button">Anuluj</button>
      <button type="submit" class="${account ? 'primary' : 'danger'}">${icon(account ? 'check' : 'trash-2')}${submit}</button></div>
  </form>`)
  const form = modal.querySelector('.sh-form')
  form.querySelector('[type=button]').onclick = () => modal.close()
  if (account) {
    const { password, reveal } = form.elements
    reveal.onchange = () => { password.type = reveal.checked ? 'text' : 'password' }
    form.querySelector('input').focus()
  }
  bindForm(form, async data => {
    const payload = item ? { id: item.id } : { login: data.get('login') }
    if (account) payload.password = data.get('password')
    await api('/api/' + action, payload)
    form.reset()
    modal.close()
    toast(success)
    await refresh()
  })
  renderIcons()
}

function networkCard(network, { icon, esc }) {
  const demo = window.location.port === '4312' && window.location.hostname === '127.0.0.1'
  const empty = demo
    ? '<p class="muted">Demo działa tylko na komputerze. Aby korzystać z własnej kampanii na telefonie, kliknij dwukrotnie plik <strong>Uruchom.cmd</strong> i otwórz „Gracze i dostęp”.</p>'
    : `<p>Brak adresu dla telefonu</p>
      <button data-network-retry type="button">${icon('refresh-cw')} Sprawdź ponownie</button>
      <p class="muted">Sprawdź połączenie komputera z domową siecią. Zapisz zmiany i zatrzymaj serwer. Jeśli działa w trybie <code>--local</code>, naciśnij <kbd>Ctrl+C</kbd> w jego oknie.</p>
      <p class="muted">Kliknij dwukrotnie plik <strong>Uruchom.cmd</strong>. Jeśli kod QR nadal się nie pojawia, sprawdź komunikaty w oknie serwera.</p>`
  return `<aside class="panel sh-card stack">
    <h2>${icon('smartphone')} Telefon i Wi-Fi</h2>
    ${network.length ? `<ol class="sh-connect muted">
        <li>Połącz telefon przez Wi-Fi z tą samą siecią domową. Komputer i serwer muszą pozostać włączone.</li>
        <li>Wybierz kartę sieciową komputera. Zeskanuj kod QR lub wpisz adres w przeglądarce telefonu.</li>
        <li>Porównaj odcisk SHA-256 certyfikatu na telefonie z podanym poniżej. Zaloguj się na konto MG tylko wtedy, gdy są identyczne.</li>
      </ol>
      ${network.map(({ name, url, qr, fingerprint }, i) => `<details class="sh-address" ${i ? '' : 'open'}>
        <summary>${esc(name || 'Karta sieciowa ' + (i + 1))}<span>${esc(url)}</span></summary>
        <img alt="Kod QR z adresem logowania" src="${esc(qr)}" width="172" height="172">
        <button type="button" data-copy-address="${i}">${icon('copy')}Kopiuj adres</button>
        <input hidden readonly aria-label="Adres do ręcznego skopiowania" value="${esc(url)}">
        <p role="status"></p>
        ${fingerprint ? `<p class="muted">Odcisk SHA-256</p><code>${esc(fingerprint)}</code>` : ''}
      </details>`).join('')}` : empty}
  </aside>`
}

function bindAddresses(root, network) {
  for (const button of root.querySelectorAll('[data-copy-address]')) {
    const address = button.closest('.sh-address')
    const field = address.querySelector('input')
    const status = address.querySelector('[role=status]')
    button.onclick = async () => {
      button.disabled = true
      status.textContent = ''
      field.hidden = true
      try {
        await window.navigator.clipboard.writeText(network[button.dataset.copyAddress].url)
        status.textContent = 'Skopiowano adres.'
      } catch {
        field.hidden = false
        field.focus()
        field.select()
        status.textContent = 'Schowek niedostępny. Skopiuj zaznaczony adres ręcznie.'
      } finally { button.disabled = false }
    }
  }
}

export async function showPlayers(el, ctx) {
  const { esc, icon, api } = ctx
  el.innerHTML = '<div class="sh-admin stack"><p class="muted">Wczytywanie kont…</p></div>'
  const root = el.firstElementChild
  async function refresh() {
    const filter = root.querySelector('select')?.value
    let players, shares, network, campaigns
    try {
      [players, shares, network, campaigns] = await Promise.all(['players', 'shares', 'network', 'campaigns'].map(k => api('/api/' + k)))
    } catch (e) {
      root.innerHTML = `<p class="sh-error" role="alert">${esc(e.message)}</p><button>Spróbuj ponownie</button>`
      root.querySelector('button').onclick = refresh
      return
    }
    if (!el.contains(root)) return
    const names = new Map(players.map(p => [p.id, p.login]))
    const worlds = new Map(campaigns.map(c => [c.id, c.title]))
    worlds.set('world', 'Świat')
    root.innerHTML = `<div class="row sh-between"><h1>Gracze i dostęp</h1>
      <button class="primary" data-add>${icon('user-plus')}Dodaj gracza</button></div>
      <div class="sh-columns"><div class="stack">
        <section class="panel sh-card">
          <h2>${icon('users')}Konta graczy <span class="sh-count">${players.length}</span></h2>
          ${players.map((p, i) => `<div class="sh-user row">
            <span class="sh-avatar">${esc(Array.from(p.login)[0].toUpperCase())}</span>
            <strong>${esc(p.login)}</strong>
            <button data-reset="${i}" aria-label="Zmień hasło gracza ${esc(p.login)}" title="Zmień hasło">${icon('key-round')}<span>Hasło</span></button>
            <button class="danger" data-remove="${i}" aria-label="Usuń konto gracza ${esc(p.login)}" title="Usuń konto">${icon('trash-2')}</button>
          </div>`).join('') || '<p class="muted sh-empty">Dodaj pierwszego gracza. Nowe konto ma pustą skrzynkę.</p>'}
        </section>
        <section class="panel sh-card">
          <div class="row sh-between"><h2>${icon('send')}Udostępnione fragmenty</h2>
            ${players.length ? `<select aria-label="Filtruj według gracza"><option value="">Wszyscy gracze</option>
              ${players.map(p => `<option value="${esc(p.id)}" ${filter === p.id ? 'selected' : ''}>${esc(p.login)}</option>`).join('')}</select>` : ''}
          </div>
          <div class="sh-grants"></div>
        </section>
      </div>${networkCard(network, ctx)}</div>`
    bindAddresses(root, network)
    const retry = root.querySelector('[data-network-retry]')
    if (retry) retry.onclick = async () => {
      retry.disabled = true
      await refresh()
    }
    const select = root.querySelector('select')
    function renderGrants() {
      const box = root.querySelector('.sh-grants')
      box.innerHTML = shares.map((s, i) => select?.value && s.playerId !== select.value ? '' : `
        <div class="sh-grant row">
          <details>
            <summary><strong>${esc(s.title)}</strong>
              <span class="muted">${esc(names.get(s.playerId))} · ${esc(worlds.get(s.campaignId) || 'Kampania')} · ${date(s.created)}</span>
            </summary>
            <div class="sh-text">${esc(s.body)}</div>
          </details>
          <button data-revoke="${i}" class="danger">${icon('undo-2')}Cofnij dostęp</button>
        </div>`).join('') || '<p class="muted sh-empty">Brak fragmentów. Otwórz wpis, zaznacz tekst i wybierz udostępnianie.</p>'
      box.querySelectorAll('[data-revoke]').forEach(button => {
        const share = shares[button.dataset.revoke]
        button.onclick = () => accountDialog(ctx, 'revoke', { ...share, login: names.get(share.playerId) }, refresh)
      })
      renderIcons()
    }
    if (select) select.onchange = renderGrants
    root.querySelector('[data-add]').onclick = () => accountDialog(ctx, 'player', null, refresh)
    for (const action of ['reset', 'remove']) {
      root.querySelectorAll('[data-' + action + ']').forEach(button => {
        button.onclick = () => accountDialog(ctx, action, players[button.dataset[action]], refresh)
      })
    }
    renderGrants()
  }
  await refresh()
}

export async function showInbox(el, ctx) {
  const { esc, icon, api } = ctx
  let box = el.querySelector('.sh-inbox')
  if (!box) {
    el.innerHTML = '<section class="sh-inbox stack"><h1>Moje materiały</h1><p class="muted">Wczytywanie…</p></section>'
    box = el.firstElementChild
  }
  let shares
  try { shares = await api('/api/shares') }
  catch (e) {
    box.innerHTML = `<h1>Moje materiały</h1><p class="sh-error" role="alert">${esc(e.message)}</p>`
    delete box.dataset.items
    return
  }
  // Snapshots are immutable. Do not disturb ongoing reading on periodic refresh.
  const ids = shares.map(s => s.id).join(',')
  if (box.dataset.items === ids) return
  box.dataset.items = ids
  box.innerHTML = `<h1>Moje materiały</h1>
    ${shares.map(s => `<article class="panel sh-card">
      <small class="row muted">${icon('mail')} ${date(s.created)}</small>
      <h2>${esc(s.title)}</h2>
      <div class="sh-text">${esc(s.body)}</div>
    </article>`).join('') || '<div class="panel sh-card muted">Gdy MG udostępni Ci pierwszy materiał, znajdziesz go tutaj.</div>'}`
  renderIcons()
}

export async function shareEntry(entry, fragment, ctx) {
  const { esc, icon, api, dialog, toast, scope } = ctx
  const players = await api('/api/players')
  if (!players.length) {
    const empty = dialog('Udostępnij fragment', `<div class="stack sh-form"><p>Najpierw utwórz konto gracza, któremu chcesz pokazać ten fragment.</p>
      <button class="primary" data-players>${icon('users')}Gracze i dostęp</button></div>`)
    empty.querySelector('[data-players]').onclick = () => { empty.close(); ctx.go('players') }
    renderIcons()
    return
  }
  const modal = dialog('Udostępnij fragment', `<form class="stack sh-form sh-draft">
    <fieldset><legend>Odbiorcy</legend><div class="row sh-choices">
      ${players.map(p => `<label class="sh-check"><input type="checkbox" name="playerIds" value="${esc(p.id)}">${esc(p.login)}</label>`).join('')}
    </div></fieldset>
    <label>Tytuł widoczny dla graczy<input name="title" maxlength="200" required placeholder="Np. List znaleziony na trakcie"></label>
    ${entry.body ? `<details class="sh-source" ${fragment ? '' : 'open'}>
      <summary>Wybierz tekst z oryginału MG</summary>
      <textarea readonly rows="6" aria-label="Oryginalny wpis MG">${esc(entry.body)}</textarea>
      <button type="button" data-select>${icon('text-select')}Wstaw zaznaczenie</button>
    </details>` : ''}
    <label>Fragment dla graczy<textarea name="body" rows="5" required maxlength="100000" placeholder="Wstaw zaznaczenie lub wpisz treść"></textarea></label>
    <p class="muted">Sprawdź, czy fragment nie zdradza sekretów. Późniejsze zmiany we wpisie pozostaną prywatne.</p>
    ${errorBox}
    <div class="row sh-actions"><button type="submit" class="primary">${icon('eye')}Pokaż podgląd</button></div>
  </form><div class="sh-review"></div>`)
  const draft = modal.querySelector('.sh-draft')
  const review = modal.querySelector('.sh-review')
  const body = draft.elements.body
  body.value = fragment || ''
  const source = draft.querySelector('.sh-source')
  if (source) source.querySelector('button').onclick = () => {
    const original = source.querySelector('textarea')
    const text = original.value.slice(original.selectionStart, original.selectionEnd)
    const error = draft.querySelector('.sh-error')
    if (!text.trim()) {
      error.textContent = 'Zaznacz wybrany fragment oryginału.'
      original.focus()
      return
    }
    error.textContent = ''
    body.value = text
    source.open = false
    body.focus()
  }
  bindForm(draft, async data => {
    const playerIds = data.getAll('playerIds')
    if (!playerIds.length) throw new Error('Zaznacz przynajmniej jednego odbiorcę.')
    const input = { title: data.get('title'), body: data.get('body') }
    const preview = await api('/api/preview', input)
    if (!preview.title || !preview.body) throw new Error('Uzupełnij tytuł i treść fragmentu.')
    const names = players.filter(p => playerIds.includes(p.id)).map(p => p.login)
    draft.hidden = true
    review.innerHTML = `<form class="sh-form stack">
      <p>Odbiorcy <strong>${esc(names.join(', '))}</strong></p>
      <article class="panel sh-card"><h2>${esc(preview.title)}</h2><div class="sh-text">${esc(preview.body)}</div></article>
      ${errorBox}
      <div class="row sh-actions"><button type="button">${icon('arrow-left')}Edytuj</button>
        <button class="primary" type="submit">${icon('send')}Udostępnij</button></div>
    </form>`
    const back = review.querySelector('[type=button]')
    back.onclick = () => { review.replaceChildren(); draft.hidden = false; body.focus() }
    bindForm(review.querySelector('form'), async () => {
      back.disabled = true
      try {
        await api('/api/publish', { ...input, campaignId: scope, entryId: entry.id, playerIds })
        modal.close()
        toast('Udostępniono wybrany fragment.')
      } finally { back.disabled = false }
    })
    renderIcons()
    back.focus({ preventScroll: true })
    review.scrollIntoView({ block: 'start' })
  })
  renderIcons()
}
