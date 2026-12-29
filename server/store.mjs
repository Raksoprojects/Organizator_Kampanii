import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { placementIndex,confirmed as fact } from '../public/dates.js'
import { atlasSymbols,validMapPoint,validRegion } from '../public/atlas-model.js'
import { imagePattern } from './images.mjs'

export const kinds = ['wątek','sesja','wydarzenie','konsekwencja','bn','bg','lokacja','frakcja','przedmiot','stworzenie','sekret','notatka','indeks','źródło','szablon','mapa']
export const fail = (status, message) => { throw Object.assign(new Error(message), {status}) }
function str(value, limit = 512) {
  if (typeof value !== 'string' || value.length > limit) fail(400, 'Nieprawidłowa długość tekstu.')
  return value.trim()
}
const title = name => str(name, 350) || fail(400, 'Podaj nazwę.')
const list = a => [...new Set(a.map(t=>str(t,1024)).filter(Boolean))]
function transition(e,intoHistory,session){
  if(intoHistory){
    const origin={status:e.status??'',date:e.date??'',order:e.order||0,sortYear:e.sortYear??null,estimated:!!e.estimated}
    const patch={status:'potwierdzone'}
    if(session&&!e.related?.includes(session.id)){
      origin.addedSession=session.id
      patch.related=[...(e.related||[]),session.id]
    }
    return {origin,patch}
  }
  const prior=e.planOrigin,patch={status:prior?.status??'planowane'}
  if(prior){
    Object.assign(patch,{date:prior.date,sortYear:prior.sortYear,estimated:prior.estimated})
    if(prior.addedSession)patch.related=(e.related||[]).filter(key=>key!==prior.addedSession)
  }
  return {origin:null,patch}
}
function imageFile(file){
  if(typeof file!=='string'||!imagePattern.test(file))fail(400,'Nieprawidłowy plik obrazu.')
  return file
}
function mapColor(value){
  if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))fail(400,'Wybierz kolor w formacie #rrggbb.')
  return value
}
function mapStyle(item){
  const style={}
  if(item.layer!==undefined)style.layer=str(item.layer,60)
  if(item.note!==undefined)style.note=str(item.note,2000)
  if(item.color!==undefined)style.color=mapColor(item.color)
  return style
}
function mapPoint(point){
  if(!validMapPoint(point))fail(400,'Punkt poza mapą.')
  return {x:point.x,y:point.y}
}
function mapMarker(marker){
  const pin={...mapPoint(marker),label:str(marker.label,300),target:str(marker.target??''),file:imageFile(marker.file),...mapStyle(marker)}
  if(marker.mapTarget)pin.mapTarget=str(marker.mapTarget)
  if(marker.placeId!==undefined&&marker.placeId!==''){
    if(typeof marker.placeId!=='string'||!/^[a-z0-9-]{1,120}$/.test(marker.placeId))fail(400,'Niepoprawna lokacja z kompendium.')
    pin.placeId=marker.placeId
  }
  if(marker.symbol!==undefined){
    if(!atlasSymbols.includes(marker.symbol))fail(400,'Wybierz symbol pinezki.')
    pin.symbol=marker.symbol
  }
  return pin
}
function checkPartyMarkers(markers,previous){
  // Starszy Atlas dopuszczał kilka drużyn. Zachowaj ich notatki i pozwól MG
  // stopniowo zmniejszyć liczbę znaczników, ale nie utworzyć kolejnego duplikatu.
  function counts(pins=[]){
    const result=new Map()
    for(const {file,symbol} of pins)if(symbol==='party')result.set(file,(result.get(file)||0)+1)
    return result
  }
  const prior=counts(previous)
  for(const [file,count] of counts(markers)){
    if(count>1&&count>(prior.get(file)||0))fail(400,'Drużyna jest już na tej planszy. Przenieś jej znacznik albo wybierz symbol „Bohater”.')
  }
}
function mapRoutes(routes){
  if(!Array.isArray(routes)||routes.length>100)fail(400,'Na karcie zmieści się łącznie 100 tras i obszarów.')
  const ids=new Set()
  return routes.map(route=>{
    const id=route?.id
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||ids.has(id))fail(400,'Nieprawidłowy lub powtórzony identyfikator trasy lub obszaru.')
    ids.add(id)
    if(route.kind==='region'){
      if(!validRegion(route.points))fail(400,'Wskaż od 3 do 200 różnych punktów. Granice obszaru nie mogą się przecinać.')
      const label=str(route.label,300)||fail(400,'Podaj nazwę obszaru.')
      const opacity=route.opacity===undefined?25:route.opacity
      if(!Number.isInteger(opacity)||opacity<5||opacity>80)fail(400,'Ustaw krycie obszaru od 5 do 80%.')
      const region={file:imageFile(route.file),id,kind:'region',label,target:str(route.target??''),...mapStyle(route),opacity,points:route.points.map(mapPoint)}
      if(route.fill!==undefined)region.fill=mapColor(route.fill)
      return region
    }
    if(route.kind!==undefined)fail(400,'Nieznany rodzaj oznaczenia na mapie.')
    if(!Array.isArray(route.points)||route.points.length<2||route.points.length>200)fail(400,'Trasa powinna mieć od 2 do 200 punktów.')
    const label=str(route.label,300)||fail(400,'Podaj nazwę trasy.')
    const path={file:imageFile(route.file),id,label,...mapStyle(route),points:route.points.map(mapPoint)}
    if(route.stage!==undefined){
      if(!['planned','travelled'].includes(route.stage))fail(400,'Wybierz prawidłowy status trasy.')
      path.stage=route.stage
    }
    if(route.target!==undefined)path.target=str(route.target??'')
    return path
  })
}
function mapScales(scales){
  if(!Array.isArray(scales)||scales.length>50)fail(400,'Na karcie zmieści się 50 skal.')
  const files=new Set()
  return scales.map(scale=>{
    const file=imageFile(scale?.file)
    if(files.has(file))fail(400,'Każda plansza może mieć tylko jedną skalę.')
    files.add(file)
    const unit=str(scale.unit,12)||fail(400,'Podaj jednostkę odległości.')
    const perWidth=scale.perWidth
    if(!Number.isFinite(perWidth)||perWidth<=0)fail(400,'Podaj dodatnią odległość dla szerokości planszy.')
    return {file,unit,perWidth}
  })
}
function keepGalleryData(entry) {
  if(entry.markers?.length||entry.mapRoutes?.length||entry.mapScales?.length) {
    const files=new Set(entry.images?.map(image=>image.file))
    for(const field of ['markers','mapRoutes','mapScales']){
      if(entry[field]?.length)entry[field]=entry[field].filter(item=>files.has(item.file))
    }
  }
  return entry
}
export function openDB(folder) {
  mkdirSync(join(folder,'files'),{recursive:true})
  const db = new DatabaseSync(join(folder, 'kroniki.sqlite'))
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;')
  return db
}
export function createStore(db) {
  db.exec('CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, title TEXT NOT NULL, archived INTEGER DEFAULT 0);'+
    'CREATE TABLE IF NOT EXISTS entries(scope TEXT, id TEXT, contents TEXT, rev INTEGER DEFAULT 1, deleted INTEGER DEFAULT 0, updated TEXT, PRIMARY KEY(scope,id));'+
    "CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value INTEGER); INSERT OR IGNORE INTO settings VALUES ('version',1);")
  const get=(q,...a)=>db.prepare(q).get(...a)
  const run=(q,...a)=>db.prepare(q).run(...a)
  const all=(q,...a)=>db.prepare(q).all(...a)
  const bump=()=>run("UPDATE settings SET value=value+1 WHERE key='version'")
  const version=()=>get("SELECT value FROM settings WHERE key='version'").value
  const campaigns=()=>all('SELECT * FROM campaigns ORDER BY rowid')
  const campaign=id=>id==='world'||get('SELECT id FROM campaigns WHERE id=? AND archived=0',id)||fail(404,'Kampania niedostępna.')
  const record=(scope,id)=>get('SELECT * FROM entries WHERE scope=? AND id=?',scope,id)
  // Starsze wpisy mogą mieć pinezki na obrazach usuniętych przed wprowadzeniem tej reguły.
  const view=row=>row&&keepGalleryData({...JSON.parse(row.contents),scope:row.scope,id:row.id,version:row.scope+'_'+row.rev,deleted:!!row.deleted,updated:row.updated})
  const effective=(scope,id)=>record(scope,id)||record('world',id)
  function read(scope) {
    campaign(scope)
    const result=new Map()
    for(const row of all("SELECT * FROM entries WHERE scope='world' OR scope=? ORDER BY scope='world' DESC",scope)) {
      const e=view(row)
      if(result.has(e.id)) e.override=true
      result.set(row.id,e)
    }
    return [...result.values()].filter(e=>!e.deleted || e.scope===scope)
  }
  function changeCampaign({id,name,archived}) {
    if(!id) {
      id=randomUUID()
      run('INSERT INTO campaigns(id,title) VALUES(?,?)',id,title(name))
    } else {
      if (!get('SELECT id FROM campaigns WHERE id=?',id)) fail(404,'Nie ma tej kampanii.')
      if (typeof archived==='boolean') run('UPDATE campaigns SET archived=? WHERE id=?',+archived,id)
      else run('UPDATE campaigns SET title=? WHERE id=?',title(name),id)
    }
    bump()
    return {id}
  }
  function importVault(scope, name, entries, refresh=false) {
    let count=0
    const insert=db.prepare('INSERT INTO entries(scope,id,contents,rev) VALUES(?,?,?,?) ON CONFLICT(scope,id) '+
      (refresh?'DO UPDATE SET contents=excluded.contents,rev=excluded.rev WHERE entries.updated IS NULL AND entries.deleted=0 AND entries.contents<>excluded.contents':'DO NOTHING'))
    db.exec('BEGIN IMMEDIATE')
    try {
      run('INSERT OR IGNORE INTO campaigns(id,title) VALUES(?,?)',scope,title(name))
      const rev=version()+1
      for(const row of entries) count+=insert.run(scope,row.id,JSON.stringify(row),rev).changes
      if(count)bump()
      db.exec('COMMIT')
    } catch(e) {db.exec('ROLLBACK');throw e}
    return count
  }
  function save(scope,input,action='save',prior) {
    campaign(scope)
    const id=input.id||randomUUID()
    const old=view(effective(scope,id))
    if(input.id&&!old) fail(404,'Nie odnaleziono wpisu.')
    if(old&&old.version!==input.version) fail(409,'Wpis zmienił się na innym urządzeniu. Zachowaj swój tekst i odśwież widok przed połączeniem zmian.')
    if(action==='revert' && scope!=='world' && record('world',id) && old?.scope===scope) {
      run('DELETE FROM entries WHERE scope=? AND id=?',scope,id)
      bump()
      return {id}
    }
    const e=old?{...old}:{id,meta:{},body:'',path:'',aliases:[],tags:[],related:[],date:'',status:'',next:'',order:0}
    if(action==='save'){
      if(old?.deleted) fail(400,'Najpierw przywróć wpis z kosza.')
      if(old?.kind==='wydarzenie'&&(input.kind??old.kind)==='wydarzenie'&&'status' in input&&typeof input.status==='string'){
        const intoHistory=fact({...old,status:input.status})
        if(intoHistory!==fact(old)){
          if(prior===undefined){
            const move=transition(old,intoHistory)
            prior=move.origin
            // Zmiany wpisane przez MG w formularzu mają pierwszeństwo.
            if('date' in input){delete move.patch.sortYear;delete move.patch.estimated}
            input={...move.patch,...input}
            if(!intoHistory&&old.planOrigin?.addedSession&&Array.isArray(input.related))
              input.related=input.related.filter(key=>key!==old.planOrigin.addedSession)
          }
          const meta=input.meta??old.meta
          if(meta&&typeof meta==='object'&&!Array.isArray(meta)){
            input={...input,meta:{...meta}}
            if('status' in meta)input.meta.status=input.status
            if('date' in input&&'data_swiata' in meta)input.meta.data_swiata=input.date
          }
        }
      }
      for(const k of ['body','date','status','next','notes','realDate','summary','appearance','development','known','gm']) if(k in input) {
        const value=input[k]
        if(typeof value!=='string'||value.length>8_000_000) fail(400,'Treść jest za długa.')
        e[k]=value
      }
      if(input.kind!==undefined) e.kind=input.kind
      if(!kinds.includes(e.kind)) fail(400,'Wybierz rodzaj wpisu.')
      e.title=title(input.title??e.title)
      for(const field of ['era','lane'])if(field in input)e[field]=str(input[field],120)
      for(const field of ['estimated','important'])if(field in input)e[field]=input[field]===true
      if('chapter' in input){
        if(!Number.isInteger(input.chapter)||input.chapter<0||input.chapter>999)fail(400,'Wybierz numer rozdziału od 1 do 999 lub 0 dla braku rozdziału.')
        e.chapter=input.chapter
      }
      if('sortYear' in input){
        if(input.sortYear===null)delete e.sortYear
        else if(Number.isInteger(input.sortYear)&&Math.abs(input.sortYear)<100000)e.sortYear=input.sortYear
        else fail(400,'Sprawdź rok porządkowy.')
      }
      if(prior===null||e.kind!=='wydarzenie')delete e.planOrigin
      else if(prior)e.planOrigin=prior
      if(input.meta!==undefined) {
        if(!input.meta||typeof input.meta!=='object'||Array.isArray(input.meta)) fail(400,'Metadane powinny być obiektem.')
        e.meta=input.meta
      }
      if(input.order!==undefined) {
        e.order=Number(input.order)||0
        if(!Number.isSafeInteger(e.order)||e.order<0||e.order>1e8)fail(400,'Pozycja musi być nieujemną liczbą całkowitą.')
      }
      if(input.images!==undefined){
        if(!Array.isArray(input.images)||input.images.length>50)fail(400,'Na karcie zmieści się 50 obrazów.')
        e.images=input.images.map(item=>({file:imageFile(item?.file),caption:str(item.caption??'',1024)}))
      }
      if(input.reveals!==undefined){
        if(!Array.isArray(input.reveals)||input.reveals.length>100)fail(400,'Na karcie zmieści się 100 sekretów.')
        e.reveals=input.reveals.map(item=>({text:str(item?.text,50000),condition:str(item.condition??'',50000),unlocked:item.unlocked===true}))
      }
      if(input.markers!==undefined){
        if(!Array.isArray(input.markers)||input.markers.length>1000)fail(400,'Zbyt wiele pinezek.')
        e.markers=input.markers.map(mapMarker)
      }
      if(input.mapRoutes!==undefined)e.mapRoutes=mapRoutes(input.mapRoutes)
      if(input.mapScales!==undefined)e.mapScales=mapScales(input.mapScales)
      keepGalleryData(e)
      if(input.markers!==undefined)checkPartyMarkers(e.markers,old?.markers)
      if(input.pinned!==undefined) e.pinned=!!input.pinned
      for(const k of ['aliases','tags','related']) if(k in input) {
        if(!Array.isArray(input[k])) fail(400,'Nieprawidłowa lista.')
        e[k]=list(input[k])
      }
      if(old && old.title!==e.title) e.aliases=list([...(e.aliases||[]),old.title])
      if(input.positions) {
        e.positions={}
        for(const [key,p] of Object.entries(input.positions)) if(/^[a-zA-Z0-9_-]+$/.test(key)&&Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)) e.positions[key]=p
      }
    } else if(old && ['delete','restore'].includes(action)) e.deleted=action==='delete'
    else fail(400,'Niedostępna operacja.')
    const {scope:_,version:__,deleted,updated,...contents}=e
    run('INSERT INTO entries(scope,id,contents,deleted,updated,rev) VALUES(?,?,?,?,?,?) ON CONFLICT(scope,id) DO UPDATE SET contents=excluded.contents, deleted=excluded.deleted, rev=excluded.rev, updated=excluded.updated',scope,id,JSON.stringify(contents),+!!deleted,new Date().toISOString(),version()+1)
    bump()
    return {id}
  }
  function entry(scope,id){
    campaign(scope)
    const e=view(effective(scope,id))
    if(e && e.scope!=='world' && record('world',id))e.override=true
    return e
  }
  function reorder(scope,{id,target,position,base}){
    db.exec('BEGIN IMMEDIATE')
    try {
      if(version()!==base)fail(409,'Kolejność mogła się zmienić. Odśwież oś czasu.')
      const events=read(scope).filter(e=>e.kind==='wydarzenie'&&!e.deleted)
      const scene=events.find(e=>e.id===id)
      if(!scene)fail(404,'Brak wydarzenia.')
      const ordered=events.filter(e=>e.order&&fact(e)===fact(scene)).sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title,'pl',{numeric:true}))
      const changes=[]
      const set=(e,order)=>{
        if(e.order===order)return
        save(scope,{id:e.id,version:e.version,order})
        changes.push(entry(scope,e.id))
      }
      if(position==='append'&&!scene.order){
        set(scene,(ordered.at(-1)?.order||0)+1)
      }else{
        const i=ordered.indexOf(scene)
        const j=ordered.findIndex(e=>e.id===target)
        if(i<0||j<0||Math.abs(i-j)!==1||(i>j?'before':'after')!==position)fail(400,'Wybierz sąsiednie sceny.')
        const other=ordered[j]
        if(scene.order!==other.order && ordered.every((e,k)=>!k||e.order!==ordered[k-1].order)){
          set(scene,other.order)
          set(other,scene.order)
        }else{
          ordered[i]=other
          ordered[j]=scene
          ordered.forEach((e,k)=>set(e,k+1))
        }
      }
      db.exec('COMMIT')
      return {changes,version:version()}
    }catch(err){db.exec('ROLLBACK');throw err}
  }
  function write(scope,input,action,base){
    const placement=input?.placement
    if(!placement||placement.mode==='manual'||(action&&action!=='save')){
      const {id}=save(scope,input,action)
      return {id,entry:entry(scope,id),version:version()}
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      if(base!==version())fail(409,'Ktoś zmienił oś czasu. Odśwież ją przed wstawieniem sceny.')
      const prior=input.id&&entry(scope,input.id)?.planOrigin
      const {id}=save(scope,input)
      const item=entry(scope,id)
      if(item.kind!=='wydarzenie')fail(400,'Wybierz wydarzenie.')
      const rows=read(scope).filter(e=>e.kind==='wydarzenie'&&e.id!==id&&e.order&&!e.deleted&&fact(e)===fact(item))
        .sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title,'pl',{numeric:true}))
      let at
      if(placement.mode==='date'){
        at=placementIndex(rows,item)
        if(prior?.order&&!fact(item)&&!('date' in input)&&!('chapter' in input)){
          at=rows.findIndex(row=>row.order>prior.order)
          if(at<0)at=rows.length
        }
      }else{
        const target=rows.findIndex(e=>e.id===placement.target)
        if(target<0||!['before','after'].includes(placement.mode))fail(400,'Wybierz wydarzenie z określoną pozycją.')
        at=target+Number(placement.mode==='after')
      }
      const changed=new Set([id])
      const move=(e,order)=>{
        if(e.order!==order){
          save(scope,{id:e.id,version:e.version,order})
          changed.add(e.id)
        }
      }
      if(at<0)move(item,0)
      else{
        let next=at===0?1:rows[at-1].order+1
        move(item,next)
        for(const row of rows.slice(at)){
          if(row.order>next)break
          move(row,++next)
        }
      }
      const changes=[...changed].map(key=>entry(scope,key))
      db.exec('COMMIT')
      return {id,entry:changes[0],changes,version:version(),base}
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  function transfer(scope,{base,ids,to,mode='date',target,date,sessionId}){
    if(!['historia','wydarzenie'].includes(to)||!Array.isArray(ids)||!ids.length||ids.length>500||
       new Set(ids).size!==ids.length||!['date','before','after','append'].includes(mode))fail(400,'Sprawdź wybór wydarzeń.')
    db.exec('SAVEPOINT move_events')
    try{
      if(base!==version())fail(409,'Oś czasu uległa zmianie. Odśwież widok przed przeniesieniem.')
      const all=read(scope).filter(e=>!e.deleted)
      const intoHistory=to==='historia'
      const events=all.filter(e=>e.kind==='wydarzenie')
      const rows=events.filter(e=>e.order&&fact(e)===intoHistory)
        .sort((a,b)=>a.order-b.order||a.title.localeCompare(b.title,'pl',{numeric:true}))
      const session=sessionId&&all.find(e=>e.id===sessionId&&e.kind==='sesja'&&fact(e))
      if(sessionId&&(!session||!intoHistory))fail(400,'Wybierz rozegraną sesję.')
      let cursor=rows.length
      if(['before','after'].includes(mode)){
        cursor=rows.findIndex(e=>e.id===target)
        if(cursor<0)fail(400,'Wybierz miejsce na osi docelowej.')
        if(mode==='after')cursor++
      }
      const moved=new Map()
      for(const id of ids){
        const e=events.find(e=>e.id===id)
        if(!e||fact(e)===intoHistory)fail(400,'Przenosić można tylko wydarzenia z przeciwnej osi.')
        const {origin,patch}=transition(e,intoHistory,session)
        const prior=e.planOrigin
        if(intoHistory&&date!==undefined&&date!==''){
          patch.date=str(date)
          patch.sortYear=null
          patch.estimated=false
        }
        const item={...e,...patch}
        let at=cursor
        if(mode==='date'){
          at=placementIndex(rows,item)
          if(!intoHistory&&prior?.order){
            item.order=prior.order
            at=rows.findIndex(row=>row.order>prior.order)
          }
          if(at<0)at=rows.length
        }else cursor++
        rows.splice(at,0,item)
        moved.set(id,{patch,origin})
      }
      const changes=[]
      let last=0
      for(let i=0;i<rows.length;i++){
        const e=rows[i], move=moved.get(e.id)
        const order=move?last+1:Math.max(last+1,e.order)
        last=order
        if(!move&&order===e.order)continue
        save(scope,{id:e.id,version:e.version,...move?.patch,order},'save',move?.origin)
        changes.push(entry(scope,e.id))
      }
      db.exec('RELEASE move_events')
      return {changes,version:version(),base}
    }catch(error){db.exec('ROLLBACK TO move_events; RELEASE move_events');throw error}
  }
  return {campaigns,campaign,changeCampaign,importVault,save,read,version,entry,reorder,write,transfer}
}
