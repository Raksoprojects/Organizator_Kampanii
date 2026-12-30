import {readFile,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {fold} from '../public/links.js'
import {fail} from './store.mjs'

const group=k=>k==='miejsce'?'places':['bn','profil-bn','organizacja','kult'].includes(k)?'people':
  ['przygoda','wydarzenie'].includes(k)?'story':k==='lore'?'lore':'other'
const pageSize=12

export function placeReader({places,topics,sources}){
  const byId=new Map(places.map(p=>[p.id,[]]))
  const refs=new Map(sources.map(r=>[r.id,r]))
  for(const t of topics){
    const books=t.refs.map(r=>refs.get(r.src))
    const record={...t,group:group(t.kind),scenario:t.kind==='przygoda'||books.some(s=>s.scenario)}
    for(const id of t.places)byId.get(id).push(record)
  }
  const list=places.map(p=>{
    const related=byId.get(p.id)
    const score=t=>{
      const first=t.places[0]===p.id
      return (t.spoiler?2000:0)+(t.scenario?1000:0)+(first?0:500)+(t.kind==='miejsce'?0:200)
        +(fold(t.title).startsWith(fold(p.name.split(' (')[0]))?0:100)+(refs.get(t.refs[0]?.src)?.rank??99)
    }
    const scores=new Map(related.map(t=>[t,score(t)]))
    related.sort((a,b)=>scores.get(a)-scores.get(b)||a.title.localeCompare(b.title,'pl'))
    return {...p,count:related.length}
  })
  return params=>{
    const id=params.get('id')
    if(!id)return {places:list,total:topics.length}
    const rows=byId.get(id)
    if(!rows)fail(404,'Nie ma takiego miejsca w kompendium.')
    if(params.get('brief')==='1'){
      const p=list.find(p=>p.id===id),parent=list.find(parent=>parent.id===p.parent)
      const text=rows.find(t=>!t.spoiler&&!t.scenario&&t.kind==='miejsce'&&t.places[0]===id&&
        fold(t.title).startsWith(fold(p.name.split(' (')[0])))
      const book=refs.get(text?.refs[0]?.src)
      return {name:p.name,type:p.type,parent:parent?.name,count:rows.length,
        summary:text?.summary.split(/\r?\n/)[0].slice(0,320),source:book?.short,page:text?.refs[0]?.page}
    }
    const q=fold(params.get('q')||'').trim(),filter=params.get('group')||'all'
    const offset=Number(params.get('offset')||0)
    if(!Number.isSafeInteger(offset)||offset<0||q.length>180)fail(400,'Sprawdź zakres lub długość zapytania.')
    const counts={all:0,places:0,people:0,lore:0,story:0,other:0}
    if(!Object.hasOwn(counts,filter))fail(400,'Nieznana grupa materiałów.')
    const hits=[]
    for(const t of rows){
      if(q&&!fold([t.title,t.summary,...Object.values(t.facts||{}),...t.refs.map(r=>refs.get(r.src).title)].join(' ')).includes(q))continue
      counts.all++
      counts[t.group]++
      if(filter==='all'||filter===t.group)hits.push(t)
    }
    const items=hits.slice(offset,offset+pageSize).map(t=>({...t,
      refs:t.refs.map(r=>({...refs.get(r.src),page:r.page,pageEnd:r.pageEnd}))}))
    return {items,counts,total:hits.length,offset,pageSize}
  }
}

export function placesApi(folder,demo){
  const path=join(folder,'places.json')
  let version,reader=demo&&placeReader(demo)
  return async params=>{
    if(!demo){
      const file=await stat(path).catch(e=>{if(e.code!=='ENOENT')throw e})
      if(!file){version=reader=undefined;return {places:[],total:0}}
      const key=file.mtimeMs+':'+file.size
      if(key!==version){
        const next=readFile(path,'utf8').then(json=>placeReader(JSON.parse(json)))
        version=key
        reader=next
        next.catch(()=>{if(reader===next)version=undefined})
      }
    }
    return (await reader)(params)
  }
}
