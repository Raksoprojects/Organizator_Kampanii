import {esc,icon,dialog,icons,categories} from './common.js'
import {fold} from './links.js'

export function atlas(entry,ctx){
  const images=(entry.images||[]).filter((image,i,all)=>all.findIndex(p=>p.file===image.file)===i)
  let image=images[0]
  if(!image)return ctx.edit(entry)
  const d=dialog(entry.title,`<div class="stack">
    ${images.length>1?`<label>Plansza<select data-board>
      ${images.map((p,i)=>`<option value="${i}">${i+1} · ${esc(p.caption||'Ilustracja '+(i+1))}</option>`).join('')}
    </select></label>`:''}
    <div class="row mapbar"><button data-zoom="-1" aria-label="Pomniejsz">${icon('minus')}</button>
      <button data-zoom="0">100%</button><button data-zoom="1" aria-label="Powiększ">${icon('plus')}</button>
      <button class="primary" data-add aria-pressed="false">${icon('map-pin-plus')} Dodaj pinezkę</button></div>
    <p class="muted" role="status">Kliknij pinezkę, aby otworzyć jej kartę.</p>
    <div class="maparea"><div class="mapframe"><img draggable="false" alt="${esc(image.caption||entry.title)}" src="/api/image?file=${encodeURIComponent(image.file)}"><div class="mapdots"></div></div></div>
    <div class="maplegend"></div>
  </div>`)
  d.classList.add('atlas')
  let current=entry,adding=false,z=1
  const get=sel=>d.querySelector(sel)
  const frame=get('.mapframe'),legend=get('.maplegend'),dots=get('.mapdots')
  function hint(on){
    adding=on
    get('[data-add]').setAttribute('aria-pressed',String(on))
    get('[role=status]').textContent=on?'Wskaż miejsce na mapie.':'Pinezka otwiera wpis. Pod mapą możesz edytować etykietę i położenie.'
    frame.classList.toggle('adding',on)
  }
  let relocating=null
  function zoomTo(scale){
    z=Math.max(1,Math.min(5,scale))
    frame.style.width=z*100+'%'
    get('[data-zoom="0"]').textContent=z*100+'%'
  }
  const board=get('[data-board]')
  if(board)board.onchange=()=>{
    image=images[Number(board.value)]
    relocating=null
    hint(false)
    zoomTo(1)
    const img=get('.mapframe img')
    img.src='/api/image?file='+encodeURIComponent(image.file)
    img.alt=image.caption||entry.title
    get('.maparea').scrollLeft=get('.maparea').scrollTop=0
    render()
  }
  function render(){
    const visible=(current.markers||[]).map((m,i)=>({...m,i})).filter(m=>m.file===image.file)
    dots.innerHTML=visible.map((m,n)=>`<button data-pin="${m.i}" style="top:${m.y*100}%;left:${m.x*100}%" title="${esc(m.label)}" aria-label="${esc(m.label)}">${n+1}</button>`).join('')
    legend.innerHTML=visible.map((m,n)=>`<div class="row"><button data-pin="${m.i}">${n+1}. ${esc(m.label)}</button><button title="Przenieś" data-relocate="${m.i}">${icon('move')}</button><button title="Edytuj" data-modify="${m.i}">${icon('pencil')}</button></div>`).join('')||'<span class="muted">Na tej mapie nie ma jeszcze pinezek.</span>'
    icons()
  }
  async function commit(markers){
    d.inert=true
    try {
      current=await ctx.persist(current,{markers})
      render()
    } finally {d.inert=false}
  }
  function change(m,i){
    const box=dialog(i===undefined?'Dodaj pinezkę':'Edytuj pinezkę',`<form class="stack">
      <label>Etykieta<input maxlength="300" name="label" placeholder="Nazwa miejsca" value="${esc(m.label)}"></label>
      <label>Znajdź powiązaną kartę<input type="search" placeholder="Nazwa lub alias…"></label>
      <select aria-label="Powiązana karta" name="target" size="6"></select>
      <p class="error" role="alert"></p>
      <div class="row">${i!==undefined?'<button type="button" class="danger">Usuń pinezkę</button>':''}<button class="primary" type="submit">Zapisz</button></div></form>`)
    const form=box.querySelector('form'),search=form.querySelector('input[type=search]'),select=form.elements.target
    const choices=()=>{
      const q=fold(search.value.trim())
      const items=ctx.entries.filter(e=>e.id!==entry.id&&fold([e.title,...(e.aliases||[])].join(' ')).includes(q)).slice(0,60)
      const active=ctx.index.byId.get(m.target)
      if(active&&!q&&!items.includes(active))items.unshift(active)
      select.innerHTML='<option value="">Bez odnośnika</option>'+items.map(e=>`<option value="${esc(e.id)}">${esc(e.title)} · ${categories[e.kind][2]}</option>`).join('')
      select.value=q?items[0]?.id||'':m.target||''
    }
    search.oninput=choices
    choices()
    const submit=async remove=>{
      const list=[...(current.markers||[])]
      try{
        if(remove)list.splice(i,1)
        else{
          const target=select.value,label=form.elements.label.value.trim()||ctx.index.byId.get(target)?.title
          if(!label)throw Error('Podaj etykietę albo wybierz kartę.')
          list[i??list.length]={...m,label,target}
        }
        form.inert=true
        await commit(list)
        box.close()
      }catch(err){box.querySelector('.error').textContent=err.message}
      finally{form.inert=false}
    }
    form.onsubmit=ev=>{ev.preventDefault();submit(false)}
    if(i!==undefined)form.querySelector('.danger').onclick=()=>submit(true)
  }
  d.onclick=async ev=>{
    const b=ev.target.closest('button')
    if(!b){
      if(!adding||!frame.contains(ev.target))return
      const rect=frame.getBoundingClientRect()
      const xy={x:(ev.clientX-rect.left)/rect.width,y:(ev.clientY-rect.top)/rect.height}
      hint(false)
      if(relocating!==null){
        const i=relocating
        relocating=null
        try{await commit(current.markers.map((m,j)=>j===i?{...m,...xy}:m))}
        catch(err){get('[role=status]').textContent=err.message}
      }else change({...xy,file:image.file})
      return
    }
    const {zoom,pin,modify,relocate}=b.dataset
    if(zoom!==undefined)zoomTo(zoom==='0'?1:z+.5*Number(zoom))
    if(b.hasAttribute('data-add')){relocating=null;hint(!adding)}
    if(relocate!==undefined){relocating=Number(relocate);hint(true)}
    if(modify!==undefined)change(current.markers[modify],Number(modify))
    if(pin!==undefined){
      const m=current.markers[pin]
      if(m.target&&ctx.index.byId.has(m.target)){d.close();ctx.go('entry',m.target)}
      else change(m,Number(pin))
    }
  }
  render()
}
