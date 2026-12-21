export const categories={
 'wątek':['Wątki','git-branch','Wątek'],
 'wydarzenie':['Wydarzenia','calendar-days','Wydarzenie'],
 'konsekwencja':['Konsekwencje','footprints','Konsekwencja'],
 'sesja':['Sesje','book-open','Sesja'],
 'bg':['Drużyna','shield','Postać gracza'],
 'bn':['Bohaterowie niezależni','users','BN'],
 'lokacja':['Lokacje','map-pin','Lokacja'],
 'frakcja':['Frakcje','flag','Frakcja'],
 'przedmiot':['Przedmioty','gem','Przedmiot'],
 'stworzenie':['Stworzenia','paw-print','Stworzenie'],
 'sekret':['Sekrety','key-round','Sekret'],
 'mapa':['Mapy','map','Mapa'],
 'notatka':['Notatki','notebook-pen','Notatka'],
 'indeks':['Indeksy','list-tree','Indeks'],
 'źródło':['Źródła','library','Źródło'],
 'szablon':['Szablony','files','Szablon']
}
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const icon=name=>`<i data-lucide="${esc(name)}" aria-hidden="true"></i>`
export const icons=()=>window.lucide.createIcons()
export const byTitle=(a,b)=>a.title.localeCompare(b.title,'pl',{numeric:true})
export const clean=s=>String(s??'').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g,'$2').replace(/[*#\[\]_>]/g,'').trim()
// Podglądy przy przewijaniu nie powinny rozwijać materiałów MG.
export function excerpt(e) {
  if (e.kind === 'sekret' || e.meta?.tylko_mg === true) return ''
  const source = e.summary?.trim() || e.appearance?.trim() || e.body || ''
  const publicPart = source.slice(0,4000).split(/^[ \t]*(?:\x60{3}|~{3}|>\s*\[!(?:secret|sekret|warning|mg)|#{1,6}\s+.*(?:sekret|tajemnic|\bMG\b|🔒))/im)[0]
  const line = publicPart.split(/\r?\n/).find(s => s.trim() && !/^\s*(?:#|>|!|\||---|[-*]?\s*$)/.test(s))
  const text = clean(line).replace(/^-\s+/, '')
  return text.length > 200 ? text.slice(0, 198) + '…' : text
}
export async function api(url,data) {
  const res=await fetch(url,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Kroniki':'1'},body:JSON.stringify(data)})
  const result=await res.json()
  if(!res.ok){
    if(res.status===401 && url!=='/api/login') window.dispatchEvent(new Event('expired'))
    throw Object.assign(new Error(result.error),{status:res.status})
  }
  return result
}
let timeout
export function toast(text) {
  const el=document.querySelector('#toast')
  el.textContent=text
  el.classList.add('visible')
  clearTimeout(timeout)
  timeout=setTimeout(()=>el.classList.remove('visible'),4200)
}
export function dialog(title,html){
  const d=document.createElement('dialog')
  d.setAttribute('aria-label',title)
  d.innerHTML=`<div class="dialoghead row"><h2>${esc(title)}</h2><button class="bare" aria-label="Zamknij" data-close>${icon('x')}</button></div>${html}`
  document.body.append(d)
  d.querySelector('[data-close]').onclick=()=>d.close()
  d.addEventListener('close',()=>d.remove())
  icons()
  d.showModal()
  return d
}
export function confirmAction(title,text,label,action) {
  const d=dialog(title,`<p>${esc(text)}</p><p class="error"></p><div class="row end"><button data-cancel>Anuluj</button><button class="danger" data-ok>${esc(label)}</button></div>`)
  d.querySelector('[data-cancel]').onclick=()=>d.close()
  d.querySelector('[data-ok]').onclick=async()=>{try{await action();d.close()}catch(e){d.querySelector('.error').textContent=e.message}}
  return d
}

