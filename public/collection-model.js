// Katalogi źródłowe są odtwarzane z nazw plików. Nie modyfikują wpisów ani ich ścieżek.
export function sourceFolders(entries){
  const folders=new Map()
  for(const entry of entries){
    if(entry.deleted||!entry.id||typeof entry.path!=='string')continue
    const parts=entry.path.split(/[\\/]+/)
    parts.pop()
    let parent=''
    for(const title of parts){
      if(!title.trim()||title==='.')continue
      const id=(parent?parent+'/':'src:')+title
      if(!folders.has(id))folders.set(id,{id,title,parent,icon:'folder',description:'',entries:[]})
      parent=id
    }
    if(parent)folders.get(parent).entries.push(entry.id)
  }
  const order=new Intl.Collator('pl',{numeric:true})
  const children=childIndex(folders.values())
  for(const rows of children.values())rows.sort((a,b)=>order.compare(a.title,b.title))
  const result=[],stack=[...(children.get('')||[])].reverse()
  while(stack.length){
    const row=stack.pop()
    result.push(row)
    const nested=children.get(row.id)
    if(nested)stack.push(...nested.reverse())
  }
  return result
}

function childIndex(folders){
  const children=new Map()
  for(const row of folders){
    if(!children.has(row.parent))children.set(row.parent,[])
    children.get(row.parent).push(row)
  }
  return children
}

export function breadcrumbs(folders,id){
  const byId=new Map(folders.map(f=>[f.id,f]))
  const path=[],seen=new Set()
  for(let f=byId.get(id);f;f=byId.get(f.parent)){
    if(seen.has(f.id))throw Error('W drzewie kategorii wykryto cykl.')
    seen.add(f.id)
    path.push(f)
  }
  return path.reverse()
}

export function branchIds(folders,id){
  const children=childIndex(folders)
  const result=new Set()
  if(id!==''&&!folders.some(f=>f.id===id))return result
  const stack=[id]
  while(stack.length){
    const key=stack.pop()
    if(result.has(key))throw Error('W drzewie kategorii wykryto cykl.')
    if(key!=='')result.add(key)
    for(const child of children.get(key)||[])stack.push(child.id)
  }
  return result
}

function findFolder(folders,id){
  const folder=folders.find(f=>f.id===id)
  if(!folder)throw Error('Nie znaleziono kategorii.')
  return folder
}

// Kolejność w tablicy określa kolejność rodzeństwa. Cała gałąź wędruje z rodzicem.
export function moveFolder(folders,id,parent,beforeId=''){
  const folder=findFolder(folders,id)
  if(parent!=='')findFolder(folders,parent)
  const branch=branchIds(folders,id)
  if(branch.has(parent))throw Error('Nie można przenieść kategorii do niej samej ani do jej podkategorii.')
  if(beforeId!==''&&findFolder(folders,beforeId).parent!==parent)
    throw Error('Wybierz pozycję w kategorii docelowej.')
  if(beforeId===id)return [...folders]
  const result=folders.filter(f=>!branch.has(f.id))
  const children=folders.filter(f=>f.id!==id&&branch.has(f.id))
  const at=beforeId===''?result.length:result.findIndex(f=>f.id===beforeId)
  result.splice(at,0,{...folder,parent},...children)
  return result
}

export function removeFolder(folders,id){
  const folder=findFolder(folders,id)
  const lifted=folders.filter(f=>f.parent===id).map(f=>({...f,parent:folder.parent}))
  return folders.flatMap(f=>f.id===id?lifted:f.parent===id?[]:[f])
}

function changeCards(folders,id,change){
  const folder=findFolder(folders,id)
  const entries=change(folder.entries)
  return folders.map(f=>f===folder?{...f,entries}:f)
}

export function addCards(folders,id,ids){
  if(!Array.isArray(ids)||ids.some(key=>typeof key!=='string'||!key.trim()))throw Error('Wybierz poprawne karty.')
  return changeCards(folders,id,entries=>[...new Set([...entries,...ids])])
}

export function moveCard(folders,id,cardId,beforeId=''){
  return changeCards(folders,id,entries=>{
    if(!entries.includes(cardId)||beforeId!==''&&!entries.includes(beforeId))
      throw Error('Nie znaleziono karty w tej kategorii.')
    if(beforeId===cardId)return [...entries]
    const result=entries.filter(key=>key!==cardId)
    result.splice(beforeId===''?result.length:result.indexOf(beforeId),0,cardId)
    return result
  })
}

export function removeCard(folders,id,cardId){
  return changeCards(folders,id,entries=>{
    if(!entries.includes(cardId))throw Error('Nie znaleziono karty w tej kategorii.')
    return entries.filter(key=>key!==cardId)
  })
}

// Tworzymy nowy układ odnośników. Oryginalne ścieżki pozostają przy kartach.
export function copyBranch(sources,id,makeId=()=>crypto.randomUUID()){
  const keys=branchIds(sources,id)
  if(!keys.size)throw Error('Brak folderów do skopiowania.')
  const ids=new Map([...keys].map(key=>[key,makeId()]))
  return sources.filter(f=>keys.has(f.id)).map(f=>({
    ...f,id:ids.get(f.id),parent:ids.get(f.parent)||'',title:f.title.trim().slice(0,100),entries:[...f.entries]
  }))
}
