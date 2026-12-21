import { byTitle, esc, icon } from './common.js'
import { compatible } from './relation-list.js'
import { isAvailable, peer } from './relation-map.js'
import { modes, otherRole } from './relation-types.js'

export function relationActions(entry) {
  return Object.keys(modes).filter(mode => compatible(mode, entry)).map(mode =>
    `<button data-relation-mode="${mode}">${icon(modes[mode].icon)}${modes[mode].label}</button>`
  ).join('')
}

function neighbors(edges, id, byId) {
  const roles = new Map()
  for (const edge of edges) {
    if (edge.from !== id && edge.to !== id) continue
    if (!isAvailable(edge, byId)) continue
    const card = byId.get(peer(edge, id))
    if (!roles.has(card)) roles.set(card, [])
    roles.get(card).push(otherRole(edge, id))
  }
  return [...roles.keys()].sort(byTitle).map(card =>
    `<button data-relation-peer="${esc(card.id)}"><small>${esc(roles.get(card).join(' · '))}</small>${esc(card.title)}</button>`
  )
}

export function showRelationsOnCard(sheet, entry, ctx) {
  if (!sheet.querySelector('[data-relation-mode]')) return
  const toc = sheet.querySelector('.ed-toc')
  let rev, stopped = false, pending = false
  async function check() {
    if (pending || stopped || !sheet.isConnected) return
    pending = true
    try {
      const state = await ctx.api('/api/relations?scope=' + encodeURIComponent(ctx.scope))
      if (stopped || !sheet.isConnected) return
      sheet.querySelector('.ed-relations-error')?.remove()
      if (rev === state.rev) return
      const section = sheet.querySelector('details.ed-relations')
      const rows = neighbors(state.edges, entry.id, ctx.index.byId)
      const open = section?.open ?? true
      section?.remove()
      rev = state.rev
      if (rows.length) toc.insertAdjacentHTML('afterend', `<details class="panel ed-section ed-relations" ${open?'open':''}>
        <summary>Rody i frakcje · ${rows.length}</summary>
        <div class="ed-list">${rows.join('')}</div></details>`)
    } catch (error) {
      if (stopped || !sheet.isConnected || sheet.querySelector('.ed-relations-error')) return
      toc.insertAdjacentHTML('afterend', `<div class="panel ed-relations ed-relations-error">
        Nie udało się odświeżyć relacji.<button>Spróbuj ponownie</button></div>`)
      toc.nextElementSibling.querySelector('button').onclick = check
    } finally {
      pending = false
    }
  }
  check()
  return { check, busy: () => pending, dirty: () => false, stop() { stopped = true } }
}
