// Granice liczymy w pikselach oryginalnej mapy. Ostatni kafel w wierszu
// i kolumnie bywa krótszy, więc każdy poziom kończy się dokładnie na 100%.
export function visibleTiles(meta,{x,y,w,h,sw,sh},ratio=1){
  if(!(w>0&&h>0&&sw>0&&sh>0))return []
  const {width,height,tileSize,maxLevel}=meta
  const demand=Math.max(1,w*Math.max(1,Math.min(ratio,2)))
  let z=Math.max(0,Math.min(maxLevel,Math.ceil(Math.log2(demand/width))+maxLevel))
  const left=Math.max(0,-x/w),right=Math.min(1,(sw-x)/w)
  const top=Math.max(0,-y/h),bottom=Math.min(1,(sh-y)/h)
  if(right<=left||bottom<=top)return []
  while(z>=0){
    const span=tileSize*2**(maxLevel-z)
    const i0=Math.floor(left*width/span),i1=Math.ceil(right*width/span)
    const j0=Math.floor(top*height/span),j1=Math.ceil(bottom*height/span)
    // Ogranicz pamięć również przy dużym ekranie o dużej gęstości pikseli.
    if((i1-i0)*(j1-j0)>40){z--;continue}
    const tiles=[]
    for(let i=i0;i<i1;i++)for(let j=j0;j<j1;j++){
      tiles.push({z,x:i,y:j,left:i*span/width,top:j*span/height,
        width:Math.min(span,width-i*span)/width,height:Math.min(span,height-j*span)/height})
    }
    return tiles
  }
  return []
}

export function tileLayer(image,meta,file){
  const doc=image.ownerDocument
  const layer=doc.createElement('div')
  layer.className='atlas-tiles'
  layer.setAttribute('aria-hidden','true')
  image.after(layer)
  const active=new Map()
  let timer
  function draw(view){
    const ratio=Math.min(2,window.devicePixelRatio||1)
    const tiles=view.w*ratio<=image.naturalWidth?[]:visibleTiles(meta,view,ratio)
    const keep=new Set()
    for(const t of tiles){
      const key='&z='+t.z+'&x='+t.x+'&y='+t.y
      keep.add(key)
      if(active.has(key))continue
      const img=doc.createElement('img')
      img.alt=''
      img.draggable=false
      img.decoding='async'
      img.hidden=true
      Object.assign(img.style,{left:t.left*100+'%',top:t.top*100+'%',width:t.width*100+'%',height:t.height*100+'%'})
      img.onload=()=>{img.hidden=false}
      // Uszkodzenie fragmentu nie zasłania dostępnej mapy poglądowej.
      img.onerror=()=>img.remove()
      img.src='/api/tile?file='+encodeURIComponent(file)+key
      active.set(key,img)
      layer.append(img)
    }
    for(const [key,img] of active)if(!keep.has(key)){
      img.remove()
      img.removeAttribute('src')
      active.delete(key)
    }
  }
  return {
    update(view){
      clearTimeout(timer)
      timer=setTimeout(()=>draw(view),80)
    },
    stop(){
      clearTimeout(timer)
      for(const img of active.values())img.removeAttribute('src')
      active.clear()
      layer.remove()
    }
  }
}
