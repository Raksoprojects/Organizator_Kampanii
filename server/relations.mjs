import { randomUUID } from 'node:crypto'
import { fail } from './store.mjs'

const parents=['parent','adopt']
const diplomacy=['ally','rival','enemy','trade']
const symmetric=['partner','sibling',...diplomacy]
const person=kind=>kind==='bn'||kind==='bg'

function check(valid,message='Sprawdź dane relacji.'){
  if(!valid)fail(400,message)
}
function key(value){
  check(typeof value==='string'&&value.length<=512&&value.trim()&&!value.includes('\0'))
  return value
}
function checkCards(store,scope,{from,to,kind}){
  check(key(from)!==key(to),'Wybierz dwie różne karty.')
  const a=store.entry(scope,from),b=store.entry(scope,to)
  check(a&&b&&!a.deleted&&!b.deleted,'Wybierz dostępne karty lub przywróć je z kosza.')
  if(parents.includes(kind)||kind==='partner'||kind==='sibling'){
    check(person(a.kind)&&person(b.kind),'Wybierz dwie postacie.')
  }else if(kind==='member'||kind==='leader'){
    check(a.kind==='frakcja'&&person(b.kind),'Wybierz frakcję i postać.')
  }else{
    check(kind==='branch'||diplomacy.includes(kind),'Nieznany rodzaj relacji.')
    check(a.kind==='frakcja'&&b.kind==='frakcja','Wybierz dwie frakcje.')
  }
}

function checkGraph({id,from,to,kind},edges,campaign){
  const where=campaign?' w kampanii „'+campaign+'”':''
  const family=parents.includes(kind),children=new Map()
  for(const edge of edges){
    if(edge.id===id)continue
    if(edge.kind===kind&&((edge.from===from&&edge.to===to)||
      (symmetric.includes(kind)&&edge.from===to&&edge.to===from))){
      fail(400,'Taka relacja już istnieje'+where+'.')
    }
    if(family?parents.includes(edge.kind):kind==='branch'&&edge.kind==='branch'){
      if(!children.has(edge.from))children.set(edge.from,[])
      children.get(edge.from).push(edge.to)
    }
  }
  // Połączenie domknie cykl, jeśli już istnieje droga od celu do źródła.
  const seen=new Set([to])
  for(const node of seen){
    for(const child of children.get(node)??[]){
      if(child===from)fail(400,'Ta relacja utworzyłaby cykl '+(family?'w drzewie rodzinnym':'w hierarchii frakcji')+where+'.')
      seen.add(child)
    }
  }
}

export function createRelations(db,store){
  // Wiersz z pustym rodzajem ukrywa jedną relację świata w kampanii.
  // Osobny licznik zachowuje wersję również po usunięciu ostatniej relacji.
  db.exec(`
    CREATE TABLE IF NOT EXISTS relation_versions(scope TEXT PRIMARY KEY, rev INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS relations(
      scope TEXT NOT NULL, id TEXT NOT NULL, source TEXT, target TEXT, kind TEXT, note TEXT,
      PRIMARY KEY(scope,id)
    ) STRICT;
  `)
  const rows=db.prepare(`SELECT v.scope,v.rev,r.id,r.source,r.target,r.kind,r.note
    FROM relation_versions v LEFT JOIN relations r ON r.scope=v.scope
    WHERE v.scope='world' OR v.scope=? ORDER BY v.scope='world' DESC,r.rowid`)
  const inheriting=db.prepare(`SELECT id,title FROM campaigns c
    WHERE EXISTS (SELECT 1 FROM relations WHERE scope=c.id)
    AND NOT EXISTS (SELECT 1 FROM relations WHERE scope=c.id AND id=?)`)
  const put=db.prepare(`INSERT INTO relations(scope,id,source,target,kind,note) VALUES(?,?,?,?,?,?)
    ON CONFLICT(scope,id) DO UPDATE SET source=excluded.source,target=excluded.target,
    kind=excluded.kind,note=excluded.note`)
  const remove=db.prepare('DELETE FROM relations WHERE scope=? AND id=?')
  const clearHidden=db.prepare('DELETE FROM relations WHERE id=? AND kind IS NULL')
  const bump=db.prepare(`INSERT INTO relation_versions(scope,rev) VALUES(?,1)
    ON CONFLICT(scope) DO UPDATE SET rev=rev+1`)

  function snapshot(scope){
    let world=0,local=0
    const edges=new Map(),hidden=[]
    for(const row of rows.all(scope)){
      const {id,source:from,target:to,kind,note}=row
      if(row.scope==='world')world=row.rev
      else local=row.rev
      if(!id)continue
      if(kind===null){
        hidden.push(edges.get(id))
        edges.delete(id)
      }else{
        const origin=row.scope==='world'?'world':edges.has(id)?'override':'local'
        edges.set(id,{id,from,to,kind,note,origin})
      }
    }
    return {rev:world+':'+local,edges:[...edges.values()],hidden}
  }
  function read(scope){
    store.campaign(key(scope))
    return snapshot(scope)
  }
  function write(scope,data){
    check(typeof data?.rev==='string'&&/^\d+:\d+$/.test(data.rev))
    const {rev,op,edge}=data
    check(['save','delete','revert'].includes(op))
    db.exec('BEGIN IMMEDIATE')
    try{
      const current=read(scope)
      if(current.rev!==rev)fail(409,'Relacje świata lub kampanii zmieniły się. Wczytaj nowszą wersję.')
      const create=op==='save'&&edge?.id===undefined
      const id=create?randomUUID():key(op==='save'?edge.id:data.id)
      const old=current.edges.find(item=>item.id===id)
      const hidden=current.hidden.find(item=>item.id===id)
      if(!create&&!old&&!(op==='revert'&&hidden))fail(404,'Brak takiej relacji.')
      if(op==='save'){
        check(edge&&typeof edge==='object'&&!Array.isArray(edge))
        const {from,to,kind,note=''}=edge
        check(typeof note==='string'&&note.length<=2000&&!note.includes('\0'),'Notatka może mieć do 2000 znaków.')
        checkCards(store,scope,edge)
        const next={id,from,to,kind}
        checkGraph(next,current.edges)
        if(scope==='world'&&(old?.from!==from||old?.to!==to||old?.kind!==kind)){
          for(const campaign of inheriting.all(id))checkGraph(next,snapshot(campaign.id).edges,campaign.title)
        }
        put.run(scope,id,from,to,kind,note)
      }else if(op==='revert'){
        check(hidden||old.origin==='override','Ta relacja nie ma wersji świata do przywrócenia.')
        const original=hidden??snapshot('world').edges.find(item=>item.id===id)
        checkCards(store,scope,original)
        checkGraph(original,current.edges)
        remove.run(scope,id)
      }else if(scope!=='world'&&old.origin!=='local'){
        put.run(scope,id,null,null,null,null)
      }else{
        remove.run(scope,id)
        if(scope==='world')clearHidden.run(id)
      }
      bump.run(scope)
      const result=snapshot(scope)
      db.exec('COMMIT')
      return result
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {read,write}
}
