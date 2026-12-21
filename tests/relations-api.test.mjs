import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createRelations } from '../server/relations.mjs'
import { createStore } from '../server/store.mjs'

const world='world'
const edge=(kind,from,to,note='')=>({kind,from,to,note})

function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const scope=store.changeCampaign({name:'Port'}).id
  const other=store.changeCampaign({name:'Góry'}).id
  const card=(kind,title)=>store.save(world,{kind,title}).id
  const a=card('bn','Anna'),b=card('bg','Borys'),c=card('bn','Celina')
  const x=card('frakcja','Cech'),y=card('frakcja','Rada'),z=card('frakcja','Straż')
  const {read,write}=createRelations(db,store)
  const save=(scope,edge)=>write(scope,{rev:read(scope).rev,op:'save',edge})
  const act=(scope,op,id)=>write(scope,{rev:read(scope).rev,op,id})
  return {db,store,scope,other,a,b,c,x,y,z,read,write,save,act}
}

test('kampania zmienia lub ukrywa tylko wybraną więź i przywraca aktualną wersję świata',t=>{
  const {db,store,scope,other,a,b,c,read,save,act}=fixture(t)
  const version=store.version(),entries=store.read(scope)
  assert.deepEqual(read(scope),{rev:'0:0',edges:[],hidden:[]})
  const first=edge('parent',a,b,'Tylko MG')
  const [original]=save(world,first).edges
  const {id}=original
  assert.match(id,/^[a-f0-9-]{36}$/)
  assert.deepEqual(original,{...first,id,origin:'world'})
  assert.deepEqual(read(scope),read(world))
  const changed={...original,kind:'adopt',note:'Zmiana tylko w Porcie'}
  const override={...changed,origin:'override'}
  assert.deepEqual(save(scope,changed).edges,[override])
  const [latest]=save(world,{...original,note:'Nowszy opis'}).edges
  const [,second]=save(world,edge('sibling',b,c)).edges
  assert.deepEqual(read(scope).edges,[override,second])
  assert.deepEqual(act(scope,'revert',id).edges,[latest,second])
  save(scope,changed)
  const hidden=act(scope,'delete',id)
  assert.deepEqual(hidden.hidden,[latest])
  assert.deepEqual(hidden.edges,[second])
  assert.deepEqual(createRelations(db,store).read(scope),hidden)
  const [newest]=save(world,{...latest,note:'Nowe fakty'}).edges
  assert.deepEqual(read(scope).hidden,[newest])
  const visible=act(scope,'revert',id)
  assert.deepEqual(visible.hidden,[])
  assert.deepEqual(visible.edges,[newest,second])
  assert.deepEqual(read(other),read(world))
  assert.deepEqual(read(world).edges,visible.edges)
  assert.deepEqual(store.read(scope),entries)
  assert.equal(store.version(),version)
})

test('usunięcie ze świata zachowuje lokalną wersję i usuwa nieaktualne ukrycie',t=>{
  const {scope,other,a,b,read,save,act}=fixture(t)
  const [original]=save(world,edge('partner',a,b)).edges
  const {id}=original
  save(scope,{...original,note:'W Porcie'})
  act(other,'delete',id)
  assert.deepEqual(act(world,'delete',id),{rev:'2:0',edges:[],hidden:[]})
  assert.deepEqual(read(other),{rev:'2:1',edges:[],hidden:[]})
  assert.deepEqual(read(scope).edges,[{...original,note:'W Porcie',origin:'local'}])
  assert.throws(()=>act(scope,'revert',id),{status:400})
  assert.deepEqual(act(scope,'delete',id),{rev:'2:2',edges:[],hidden:[]})
})

test('stary zapis po zmianie świata lub kampanii nie nadpisuje nowszej wersji',t=>{
  const {scope,other,a,b,c,read,write,save,act}=fixture(t)
  const request={rev:read(scope).rev,op:'save',edge:edge('partner',a,b)}
  const [item]=save(world,edge('sibling',a,c)).edges
  assert.throws(()=>write(scope,request),{status:409})
  const rev=read(scope).rev
  save(other,edge('sibling',b,c))
  write(scope,{...request,rev})
  const before=read(scope)
  assert.throws(()=>write(scope,{rev,op:'delete',id:item.id}),{status:409})
  assert.deepEqual(read(scope),before)
  const hidden=act(scope,'delete',item.id)
  save(world,{...item,note:'Nowy opis'})
  assert.throws(()=>write(scope,{rev:hidden.rev,op:'revert',id:item.id}),{status:409})
  assert.equal(read(scope).hidden[0].note,'Nowy opis')
})

test('walidacja sprawdza skuteczne typy kart i kierunek więzi w danej kampanii',t=>{
  const {store,scope,other,a,b,x,y,save,read}=fixture(t)
  const local=store.save(scope,{kind:'bg',title:'Dora'}).id
  const note=store.save(world,{kind:'notatka',title:'Sekret'}).id
  for(const kind of ['parent','adopt','partner','sibling']){
    save(scope,edge(kind,a,b))
    for(const id of [x,note])assert.throws(()=>save(scope,edge(kind,a,id)),{status:400})
  }
  for(const kind of ['member','leader']){
    save(scope,edge(kind,x,local))
    for(const [from,to] of [[local,x],[a,b],[x,y]]){
      assert.throws(()=>save(scope,edge(kind,from,to)),{status:400})
    }
  }
  for(const kind of ['ally','rival','enemy','trade','branch']){
    save(scope,edge(kind,x,y))
    assert.throws(()=>save(scope,edge(kind,a,b)),{status:400})
  }
  for(const target of [world,other]){
    assert.throws(()=>save(target,edge('leader',x,local)),{status:400})
    assert.deepEqual(read(target).edges,[])
  }
  store.save(other,{...store.entry(other,a),kind:'notatka'})
  assert.throws(()=>save(other,edge('parent',a,b)),{status:400})
  save(world,edge('member',y,a))
})

test('kosz zachowuje istniejące relacje i nie blokuje edycji innych',t=>{
  const {store,scope,a,b,c,read,save}=fixture(t)
  const [parent]=save(world,edge('parent',a,b)).edges
  const before=read(scope)
  store.save(scope,store.entry(scope,a),'delete')
  assert.deepEqual(read(scope),before)
  assert.throws(()=>save(scope,{...parent,note:'Nowa notatka'}),{status:400})
  assert.throws(()=>save(scope,edge('sibling',c,a)),{status:400})
  assert.equal(save(scope,edge('partner',b,c)).edges.length,2)
  store.save(scope,store.entry(scope,a),'restore')
  assert.deepEqual(read(scope).edges[0],parent)
  assert.equal(save(scope,{...parent,note:'Po przywróceniu'}).edges[0].origin,'override')
})

test('nie można powielić więzi nawet po zamianie stron relacji symetrycznej',t=>{
  const {scope,a,b,x,y,save,read}=fixture(t)
  for(const kind of ['partner','sibling','ally','rival','enemy','trade']){
    const [from,to]=['partner','sibling'].includes(kind)?[a,b]:[x,y]
    save(world,edge(kind,from,to))
    const before=read(scope)
    for(const item of [edge(kind,from,to),edge(kind,to,from,'Inny opis')]){
      assert.throws(()=>save(scope,item),{status:400})
    }
    assert.deepEqual(read(scope),before)
  }
  save(scope,edge('member',x,a))
  assert.throws(()=>save(scope,edge('member',x,a)),{status:400})
})

test('rodzice i adopcje tworzą wspólną hierarchię, a podległość frakcji ma własną',t=>{
  const {scope,a,b,c,x,y,z,save,read,act}=fixture(t)
  for(const [first,second,from,mid,to] of [['parent','adopt',a,b,c],['branch','branch',x,y,z]]){
    const {id}=save(world,edge(first,from,mid)).edges.at(-1)
    assert.throws(()=>save(scope,edge(second,mid,from)),/cykl/)
    save(scope,edge(second,mid,to))
    const before=read(scope)
    for(const target of [scope,world])assert.throws(()=>save(target,edge(first,to,from)),/cykl/)
    assert.deepEqual(read(scope),before)
    act(scope,'delete',id)
    const after=save(scope,edge(first,to,from))
    assert.throws(()=>act(scope,'revert',id),/cykl/)
    assert.deepEqual(read(scope),after)
  }
})

test('zmiany świata uwzględniają tylko kampanie dziedziczące daną więź',t=>{
  const {scope,a,b,c,save,read,act}=fixture(t)
  const [item]=save(world,edge('partner',a,b)).edges
  save(scope,edge('partner',b,c))
  const changed={...item,from:c}
  assert.throws(()=>save(world,changed),/Port/)
  assert.deepEqual(read(world).edges,[item])
  save(scope,{...item,note:'Własna wersja'})
  save(world,changed)
  const before=read(scope)
  assert.throws(()=>act(scope,'revert',item.id),{status:400})
  assert.deepEqual(read(scope),before)
})

test('nieprawidłowe dane, obce identyfikatory i archiwum nie modyfikują zapisanych relacji',t=>{
  const {store,scope,other,a,b,c,read,write,save,act}=fixture(t)
  const valid=edge('sibling',a,b,'ą'.repeat(2000))
  const before=save(scope,valid)
  const {rev,edges:[item]}=before
  assert.equal(item.note,valid.note)
  for(const patch of [{from:''},{to:' '},{to:a},{from:null},{to:1},{from:'a\0'},{kind:'other'},
    {note:null},{note:17},{note:'a\0'},{note:'ą'.repeat(2001)},{id:''},{id:[]}]){
    assert.throws(()=>save(scope,{...item,...patch}),{status:400})
  }
  for(const data of [{},null,{rev,op:'save',edge:null},{rev,op:'delete'},{rev,op:'invalid'},
    ...[undefined,null,1,'',{},'1','1:-1'].map(rev=>({rev,op:'save',edge:edge('sibling',b,c)}))]){
    assert.throws(()=>write(scope,data),{status:400})
  }
  assert.throws(()=>save(other,item),{status:404})
  assert.throws(()=>act(other,'delete',item.id),{status:404})
  assert.throws(()=>act(scope,'revert',item.id),{status:400})
  store.changeCampaign({id:scope,archived:true})
  for(const target of [scope,'brak']){
    assert.throws(()=>read(target),{status:404})
    assert.throws(()=>write(target,{rev,op:'delete',id:item.id}),{status:404})
  }
  store.changeCampaign({id:scope,archived:false})
  assert.deepEqual(read(scope),before)
})
