import {bindGestures,zoomAt} from './board-gestures.js'
import {tileLayer} from './atlas-tiles.js'

// Kopiujemy ilustrację tylko raz na planszę, przy pierwszym powiększeniu.
// Podczas przesuwania zmieniamy wyłącznie położenie ramki.
function overview(stage,image,focus){
  if(!window.CanvasRenderingContext2D)return
  const box=stage.ownerDocument.createElement('div')
  box.className='atlas-overview'
  box.hidden=true
  box.innerHTML=`<button type="button" class="atlas-fold" aria-expanded="true">Minimapa</button>
    <button type="button" class="atlas-jump" aria-label="Przesuń mapę strzałkami lub kliknij wybrane miejsce" title="Kliknij, aby przesunąć mapę">
      <canvas></canvas><span></span>
    </button>`
  const fold=box.querySelector('.atlas-fold'),jump=box.querySelector('.atlas-jump')
  const thumbnail=jump.querySelector('canvas'),outline=jump.querySelector('span')
  const pen=thumbnail.getContext('2d')
  if(!pen)return
  stage.append(box)
  let ready=false,center,step
  fold.onclick=()=>{
    jump.hidden=!jump.hidden
    fold.setAttribute('aria-expanded',String(!jump.hidden))
  }
  jump.onclick=e=>{
    const r=jump.getBoundingClientRect()
    if(!r.width||!r.height)return
    if(!e.detail&&!e.clientX&&!e.clientY)return focus()
    focus({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height})
  }
  jump.onkeydown=e=>{
    const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!move)return
    e.preventDefault()
    focus({x:center.x+move[0]*step.x,y:center.y+move[1]*step.y})
  }
  function draw(){
    const ratio=image.naturalWidth/image.naturalHeight
    thumbnail.width=Math.max(1,Math.round(Math.min(304,208*ratio)))
    thumbnail.height=Math.max(1,Math.round(Math.min(208,304/ratio)))
    thumbnail.style.setProperty('--ratio',ratio)
    pen.imageSmoothingQuality='high'
    pen.drawImage(image,0,0,thumbnail.width,thumbnail.height)
    ready=true
  }
  function update({scale,x,y},w,h,sw,sh){
    box.hidden=scale<=1
    if(box.hidden)return
    if(!ready)draw()
    center={x:(sw/2-x)/w,y:(sh/2-y)/h}
    step={x:sw/3/w,y:sh/3/h}
    const inset=n=>Math.max(0,n*100)+'%'
    Object.assign(outline.style,{left:inset(-x/w),right:inset((x+w-sw)/w),top:inset(-y/h),bottom:inset((y+h-sh)/h)})
  }
  return {update,reset(){ready=false;box.hidden=true},stop(){box.remove()}}
}

// Rozmiar zdjęcia zmienia się, ale pinezki i uchwyty są zawsze tej samej wielkości.
export function atlasCamera(stage,onLoad,resized=()=>{}){
  const zoomRange={min:1,max:12}
  const frame=stage.querySelector('.mapframe'),image=frame.querySelector('img')
  const percent=stage.querySelector('[data-zoom="0"]')
  const mini=overview(stage,image,focus)
  let tiles,controller,previousWidth,originalWidth=0
  let aspect,baseWidth=1,screenW=0,screenH=0,view={scale:1,x:0,y:0}
  const clamp=(n,max,size)=>size>=max?(size-max)/2:Math.min(14,Math.max(size-max-14,n))
  const pan=next=>{
    if(!aspect)return
    const scale=next.scale
    const width=baseWidth*scale,height=width*aspect
    const x=clamp(next.x,width,screenW),y=clamp(next.y,height,screenH)
    view={scale,x,y}
    Object.assign(frame.style,{width:width+'px',height:height+'px',left:x+'px',top:y+'px'})
    percent.textContent=Math.round(100*scale)+'%'
    mini?.update(view,width,height,screenW,screenH)
    tiles?.update({x,y,w:width,h:height,sw:screenW,sh:screenH})
    if(tiles&&previousWidth!==width){
      previousWidth=width
      resized(width,height)
    }
  }
  function focus(p={x:.5,y:.5},scale=view.scale){
    scale=Math.min(zoomRange.max,Math.max(zoomRange.min,scale))
    const w=baseWidth*scale
    pan({scale,x:screenW/2-w*p.x,y:screenH/2-w*aspect*p.y})
  }
  function resize(){
    if(!aspect)return
    const x=(screenW/2-view.x)/(baseWidth*view.scale)
    const y=(screenH/2-view.y)/(baseWidth*view.scale*aspect)
    const first=!screenW
    screenW=stage.clientWidth
    screenH=stage.clientHeight
    baseWidth=Math.max(1,Math.min(screenW,screenH/aspect))
    focus(first?undefined:{x,y})
  }
  // Gesty są liczone względem stałego okna, a nie przesuwanej planszy.
  const moving=bindGestures(stage.querySelector('.atlas-surface'),{view:()=>view,pan,position:()=>undefined,zoomRange})
  const observer=window.ResizeObserver&&new window.ResizeObserver(resize)
  observer?.observe(stage)
  function resetTiles(){
    controller?.abort()
    tiles?.stop()
    tiles=null
    originalWidth=previousWidth=0
    zoomRange.max=12
    stage.classList.remove('atlas-hd')
  }
  async function loadTiles(file,signal){
    try{
      const res=await window.fetch('/api/tiles?file='+encodeURIComponent(file),{signal})
      if(!res.ok)return
      const meta=await res.json()
      if(signal.aborted||!(meta.width>image.naturalWidth)||!meta.height||meta.tileSize!==512||!Number.isInteger(meta.maxLevel))return
      const center={x:(screenW/2-view.x)/(baseWidth*view.scale),y:(screenH/2-view.y)/(baseWidth*view.scale*aspect)}
      aspect=meta.height/meta.width
      originalWidth=meta.width
      baseWidth=Math.max(1,Math.min(screenW,screenH/aspect))
      tiles=tileLayer(image,meta,file)
      zoomRange.max=Math.max(12,Math.min(160,Math.ceil(1.6*meta.width/Math.max(300,baseWidth))))
      stage.classList.add('atlas-hd')
      focus(center)
      onLoad()
    }catch{
      // Okładka jest samodzielną planszą także po przywróceniu samej bazy i obrazów.
    }
  }
  function load(item,title){
    resetTiles()
    mini?.reset()
    aspect=undefined
    screenW=screenH=0
    view={scale:1,x:0,y:0}
    percent.textContent='100%'
    stage.classList.remove('atlas-failed','atlas-ready')
    image.alt=item.caption||title
    image.onload=()=>{
      if(!image.naturalWidth)return
      aspect=image.naturalHeight/image.naturalWidth
      resize()
      stage.classList.add('atlas-ready')
      onLoad()
      if(window.fetch&&item.file.endsWith('.jpg')){
        controller=new AbortController()
        loadTiles(item.file,controller.signal)
      }
    }
    image.onerror=()=>stage.classList.add('atlas-failed')
    image.src='/api/image?file='+encodeURIComponent(item.file)
  }
  function zoom(n){
    if(n===0)return focus(undefined,1)
    pan(zoomAt(view,n>0?1.4:1/1.4,screenW/2,screenH/2,0,0,zoomRange))
  }
  const localScale=()=>tiles?Math.min(zoomRange.max,Math.max(3,originalWidth*.88/baseWidth)):2
  return {load,zoom,focus,localScale,moving,aspect:()=>aspect,stop(){
    resetTiles()
    mini?.stop()
    observer?.disconnect()
    image.onload=image.onerror=null
  }}
}
