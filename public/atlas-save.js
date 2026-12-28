const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const conflict=()=>{throw Error('To samo oznaczenie lub plansza zmieniły się na innym urządzeniu. Zachowaj swoją notatkę i wczytaj nowszą mapę.')}

// Nie nadpisuj kompletu oznaczeń aktualną wersją z jednego urządzenia.
// Po konflikcie przenieś tylko jedną zmianę, jeśli można ją jednoznacznie wskazać.
export function mergeAtlasChange(before,patch,latest){
  if(!latest||latest.deleted||latest.kind!=='mapa'||!same(before.images,latest.images))conflict()
  const [field]=Object.keys(patch)
  const base=before[field]||[],next=patch[field],other=latest[field]||[]
  if(same(base,other))return {patch}
  if(field==='mapScales'){
    const scale=(list,file)=>list.find(s=>s.file===file)
    const files=new Set([...base,...next].map(s=>s.file))
    const changed=[...files].filter(file=>!same(scale(base,file),scale(next,file)))
    if(changed.length!==1||!same(scale(base,changed[0]),scale(other,changed[0])))conflict()
    return {patch:{mapScales:[...other.filter(s=>s.file!==changed[0]),...next.filter(s=>s.file===changed[0])]}}
  }
  if(next.length===base.length+1&&same(base,next.slice(0,-1))){
    const added=next.at(-1)
    if(added.id&&other.some(f=>f.id===added.id))conflict()
    return {patch:{[field]:[...other,added]},index:other.length}
  }
  const i=base.findIndex((f,i)=>!same(f,next[i]))
  if(i<0)conflict()
  const original=base[i]
  const matches=other.flatMap((f,j)=>same(f,original)?[j]:[])
  if(matches.length!==1||base.filter(f=>same(f,original)).length!==1)conflict()
  const index=matches[0],merged=other.slice()
  if(next.length===base.length-1&&same(next,base.filter((_,k)=>k!==i)))merged.splice(index,1)
  else if(next.length===base.length&&base.every((f,k)=>k===i||same(f,next[k])))merged[index]=next[i]
  else conflict()
  return {patch:{[field]:merged},index}
}

export async function saveAtlas(ctx,entry,patch){
  try{return {entry:await ctx.persist(entry,patch)}}
  catch(err){
    if(err.status!==409||!ctx.api)throw err
    const state=await ctx.api('/api/state?scope='+encodeURIComponent(ctx.scope))
    const latest=state.entries.find(e=>e.id===entry.id)
    const merged=mergeAtlasChange(entry,patch,latest)
    return {entry:await ctx.persist(latest,merged.patch),index:merged.index}
  }
}
