import {bindGestures,zoomAt} from './board-gestures.js'

const zoomRange={min:1,max:12}

// Rozmiar zdjęcia zmienia się, ale pinezki i uchwyty są zawsze tej samej wielkości.
export function atlasCamera(stage,onLoad){
  const frame=stage.querySelector('.mapframe'),image=frame.querySelector('img')
  const percent=stage.querySelector('[data-zoom="0"]')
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
  function load(item,title){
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
    }
    image.onerror=()=>stage.classList.add('atlas-failed')
    image.src='/api/image?file='+encodeURIComponent(item.file)
  }
  function zoom(n){
    if(n===0)return focus(undefined,1)
    pan(zoomAt(view,n>0?1.4:1/1.4,screenW/2,screenH/2,0,0,zoomRange))
  }
  return {load,zoom,focus,moving,aspect:()=>aspect,stop(){
    observer?.disconnect()
    image.onload=image.onerror=null
  }}
}
