const defaultZoom={min:.1,max:2.5}

// Punkt pod kursorem lub między palcami zostaje w tym samym miejscu podczas zbliżania.
export function zoomAt(view,factor,x,y,dx=0,dy=0,range=defaultZoom){
  const scale=Math.max(range.min,Math.min(range.max,view.scale*factor))
  return {x:x+dx-(x-view.x)*scale/view.scale,y:y+dy-(y-view.y)*scale/view.scale,scale}
}

export function bindGestures(stage,{view,pan,position,move,finish,zoomRange}){
  let drag,blockClick=false
  const pointers=new Map()
  const point=e=>{
    const rect=stage.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  function pinch(){
    const [a,b]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  function end(){
    if(drag?.node&&drag.moved)finish()
    drag=null
    stage.classList.remove('dragging')
  }
  stage.addEventListener('wheel',e=>{
    e.preventDefault()
    if(pointers.size)return
    const {x,y}=point(e)
    pan(zoomAt(view(),Math.exp(-Math.sign(e.deltaY)*.15),x,y,0,0,zoomRange))
  },{passive:false})
  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointers.size>=2)return
    const p=point(e)
    pointers.set(e.pointerId,p)
    if(pointers.size===2){
      blockClick=true
      end()
      stage.setPointerCapture?.(e.pointerId)
      return
    }
    blockClick=false
    const node=position(e.target.closest('[data-node]')?.dataset.node)
    drag={p,node,start:{...(node||view())}}
  })
  stage.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return
    const p=point(e)
    if(pointers.size===2){
      const a=pinch()
      pointers.set(e.pointerId,p)
      const b=pinch()
      pan(zoomAt(view(),b.d/a.d,a.x,a.y,b.x-a.x,b.y-a.y,zoomRange))
      return
    }
    pointers.set(e.pointerId,p)
    if(!drag)return
    const {node,start}=drag,dx=p.x-drag.p.x,dy=p.y-drag.p.y
    if(!drag.moved){
      if(Math.hypot(dx,dy)<5)return
      stage.setPointerCapture?.(e.pointerId)
      stage.classList.add('dragging')
      drag.moved=blockClick=true
    }
    if(node)move(node,start.x+dx/view().scale,start.y+dy/view().scale)
    else pan({...start,x:start.x+dx,y:start.y+dy})
  })
  function release(e){
    if(e.type==='lostpointercapture'&&e.target!==stage)return
    if(!pointers.delete(e.pointerId))return
    end()
    if(pointers.size)drag={p:pointers.values().next().value,start:view()}
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release)
  stage.addEventListener('pointerleave',e=>{if(!stage.hasPointerCapture?.(e.pointerId))release(e)})
  stage.addEventListener('click',e=>{
    if(blockClick&&e.detail){
      blockClick=false
      e.stopImmediatePropagation()
      e.preventDefault()
    }
  },true)
  return ()=>!!pointers.size
}
