// Odległość ekranowa zależy od powiększenia, ale nie od pozycji kamery.
// Drużyna zawsze pozostaje dostępna nad znacznikiem miejsca.
export function groupPins(rows,width,height){
  if(!(width>0&&height>0))return rows.map(row=>[row])
  const cells=new Map(),groups=[]
  const radius=36
  for(const row of rows){
    if(row.item.symbol==='party'){groups.push([row]);continue}
    const x=row.item.x*width,y=row.item.y*height
    const col=Math.floor(x/radius),line=Math.floor(y/radius)
    let group
    for(let i=col-1;!group&&i<=col+1;i++)for(let j=line-1;!group&&j<=line+1;j++){
      const near=cells.get(i+','+j)
      if(near?.length)group=near.find(([first])=>Math.hypot(first.item.x*width-x,first.item.y*height-y)<radius)
    }
    if(group)group.push(row)
    else{
      group=[row]
      const key=col+','+line
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(group)
      groups.push(group)
    }
  }
  return groups
}
