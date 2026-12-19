import {clean} from './common.js'
import {chapterOf,chapterName} from './dates.js'

// Zachowaj kolejność widocznej listy. Po ręcznym przesunięciu ta sama
// epoka może pojawić się ponownie w innym miejscu osi.
export function overview(host,entries,mode,jump){
  host.replaceChildren()
  host.hidden=entries.length<2||!['historia','wydarzenie'].includes(mode)
  if(host.hidden)return ()=>{}

  const doc=host.ownerDocument
  const strip=doc.createElement('nav')
  strip.setAttribute('aria-label','Miniatura osi czasu')
  const points=[], groups=[]
  function button(parent,name,label,index){
    const b=doc.createElement('button')
    b.type='button'
    b.className=name
    b.title=label
    b.setAttribute('aria-label',label)
    b.onclick=()=>jump(index)
    parent.append(b)
    return b
  }
  for(const [index,entry] of entries.entries()){
    const label=mode==='historia'?entry.era||'Bez epoki':chapterName(chapterOf(entry))
    let group=groups.at(-1)
    if(group?.label!==label){
      const box=doc.createElement('div')
      const heading=button(box,'tl-o-name','Przejdź do początku · '+label,index)
      heading.textContent=mode==='wydarzenie'?label.replace(/^Rozdział /,''):label
      const track=doc.createElement('div')
      track.className='tl-o-track'
      box.append(track)
      strip.append(box)
      group={box,track,heading,label,start:index,number:groups.length}
      groups.push(group)
    }
    const title=[label,entry.important?'★ Przełomowe':'',clean(entry.date),entry.title].filter(Boolean).join(' · ')
    const point=button(group.track,'tl-o-point',title,index)
    if(entry.important)point.classList.add('tl-o-major')
    point.tabIndex=-1
    point.onkeydown=event=>{
      if(event.altKey||event.metaKey||event.ctrlKey)return
      const target={
        ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:points.length-1,
        PageUp:groups[group.number-1]?.start??0,
        PageDown:groups[group.number+1]?.start??points.length-1
      }[event.key]
      if(typeof target!=='number')return
      event.preventDefault()
      points[target]?.point.focus()
    }
    points.push({point,group})
  }
  for(const {box,track} of groups)box.style.flexGrow=String(track.childElementCount)
  host.append(strip)

  let active
  function highlight(index){
    const next=points[index]
    if(!next||next===active)return
    if(active){
      active.point.tabIndex=-1
      active.point.removeAttribute('aria-current')
      active.group.heading.removeAttribute('aria-current')
    }
    active=next
    active.point.tabIndex=0
    active.point.setAttribute('aria-current','step')
    active.group.heading.setAttribute('aria-current','true')
    // Na telefonie przewijaj wyłącznie pasek, bez skoku strony do góry.
    if(strip.scrollWidth>strip.clientWidth){
      const x=active.point.offsetLeft+active.point.offsetWidth/2
      if(x<strip.scrollLeft+8||x>strip.scrollLeft+strip.clientWidth-8)
        strip.scrollLeft=x-strip.clientWidth/2
    }
  }
  highlight(0)
  return highlight
}
