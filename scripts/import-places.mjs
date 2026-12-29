import {readFileSync,existsSync,mkdirSync,renameSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {randomUUID} from 'node:crypto'

// Importujemy wyłącznie jawny indeks. Nie są potrzebne oryginalne PDF-y, cytaty ani hasło.
export function extractPlaces({places,entries,sources,tiers={}}){
  if(![places,entries,sources].every(a=>Array.isArray(a)&&a.length))
    throw Error('Brakuje miejsc, wpisów lub źródeł. Wskaż public/data/index.json kompendium.')
  const ids=new Map()
  for(const {id,name,type,parent,aliases=[]} of places){
    if(typeof id!=='string'||!/^[a-z0-9-]{1,120}$/.test(id)||ids.has(id)||!name||!type||!Array.isArray(aliases))
      throw Error('Sprawdź nazwę i identyfikator miejsca '+id)
    ids.set(id,{id,name,type,parent,aliases})
  }
  for(const item of ids.values()){
    const seen=new Set()
    for(let p=item;p.parent;p=ids.get(p.parent)){
      if(seen.has(p.parent)||!ids.has(p.parent))throw Error('Niepoprawna hierarchia miejsc przy '+item.name)
      seen.add(p.parent)
    }
  }
  const library=new Map(sources.map(({id,title,short,edition,tier,campaign})=>
    [id,{id,title,short,edition,tier,label:tiers[tier]?.label,rank:tiers[tier]?.rank??99,scenario:!!campaign||['przygoda','kampania'].includes(tier)}]))
  const topics=[],used=new Set()
  for(const {id,title,kind='lore',places:keys,summary,refs=[],spoiler,facts} of entries){
    if(!keys?.length)continue
    if(!Array.isArray(keys)||keys.some(k=>!ids.has(k))||!title||typeof summary!=='string'||!id||used.has(id))
      throw Error('Nieprawidłowy wpis kompendium '+id)
    used.add(id)
    const citations=refs.map(({src,page,pageEnd})=>{
      if(!library.has(src))throw Error('Brak źródła '+src+' dla '+id)
      return {src,page,pageEnd}
    })
    topics.push({id,title,kind,places:[...new Set(keys)],summary,refs:citations,spoiler:!!spoiler,facts})
  }
  if(!topics.length)throw Error('Indeks nie zawiera materiałów powiązanych z miejscami.')
  return {places:[...ids.values()],topics,sources:[...library.values()]}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const path=resolve(process.argv.slice(2).find(a=>a!=='--apply')||'../Kompedium_zasad_WFRP/public/data/index.json')
  const output=join('data','places.json')
  const data=extractPlaces(JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,'')))
  const body=JSON.stringify(data)
  console.log('Miejsca:',data.places.length,' · Powiązane teksty:',data.topics.length)
  if(existsSync(output)&&readFileSync(output,'utf8')===body)console.log('Indeks jest aktualny.')
  else if(!process.argv.includes('--apply'))console.log('Podgląd. Dopisz --apply po ścieżce, aby zapisać lokalny indeks.')
  else{
    mkdirSync('data',{recursive:true})
    const tmp=join('data',randomUUID()+'.tmp')
    writeFileSync(tmp,body,{flag:'wx'})
    renameSync(tmp,output)
    console.log('Zaktualizowano',output)
  }
}
