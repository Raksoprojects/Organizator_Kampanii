import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { application } from '../server/app.mjs'
import { createBoards } from '../server/boards.mjs'
import { createStore } from '../server/store.mjs'

const card={id:'a',kind:'card',cardId:'karta-w-koszu',color:'red',x:-100000,y:1.75}
const note={id:'b',kind:'note',title:'Szyfr',text:'Tylko dla MG',color:'gold',x:12,y:100000}
const image={id:'c',kind:'image',file:'a'.repeat(64)+'.jpg',color:'blue',x:0,y:0}
const edge={id:'ab',from:'a',to:'b',label:'zna hasło'}
const state={title:'Spisek w porcie',nodes:[card,note,image],edges:[edge]}
const create={op:'save',rev:0,state}

function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const {id:scope}=store.changeCampaign({name:'Port'})
  return {db,store,scope,boards:createBoards(db,store)}
}

test('tablica ma własną wersję, lekki spis i zachowuje odnośnik do brakującej karty',t=>{
  const {db,store,scope,boards}=fixture(t)
  const version=store.version()
  const saved=boards.write(scope,create)
  assert.match(saved.id,/^[a-f0-9-]{36}$/)
  assert.equal(saved.rev,1)
  const phone=createBoards(db,store)
  const loaded=phone.read(scope,saved.id)
  const {updated}=loaded
  assert.equal(new Date(updated).toISOString(),updated)
  assert.deepEqual(loaded,{...saved,archived:false,updated,state})
  assert.deepEqual(phone.list(scope),[{...saved,archived:false,updated,title:state.title,nodes:3,edges:1}])
  const empty={title:'Nowa nazwa',nodes:[],edges:[]}
  const next=phone.write(scope,{...saved,op:'save',state:empty})
  assert.deepEqual(next,{id:saved.id,rev:2})
  for(const op of ['save','archive']){
    assert.throws(()=>boards.write(scope,{...saved,op,state}),{status:409})
  }
  assert.deepEqual(boards.read(scope,saved.id).state,empty)
  const [summary]=boards.list(scope)
  assert.equal(summary.nodes,0)
  assert.equal(summary.edges,0)
  assert.equal(summary.title,empty.title)
  assert.equal(store.version(),version)
  assert.deepEqual(store.read(scope),[])
})

test('archiwizacja i przywracanie są wersjonowane i nie nadpisują treści',t=>{
  const {scope,boards}=fixture(t)
  const saved=boards.write(scope,create)
  const archived=boards.write(scope,{...saved,op:'archive'})
  assert.equal(archived.rev,2)
  assert.equal(boards.list(scope)[0].archived,true)
  assert.equal(boards.read(scope,saved.id).archived,true)
  assert.throws(()=>boards.write(scope,{...saved,op:'restore'}),{status:409})
  assert.throws(()=>boards.write(scope,{...create,...archived}),{status:409})
  const restored=boards.write(scope,{...archived,op:'restore'})
  assert.deepEqual(restored,{id:saved.id,rev:3})
  assert.equal(boards.list(scope)[0].archived,false)
  assert.deepEqual(boards.read(scope,saved.id).state,state)
})

test('tablice kampanii nie są dziedziczone ani dostępne w archiwalnej kampanii',t=>{
  const {store,scope,boards}=fixture(t)
  const saved=boards.write(scope,create)
  const other=store.changeCampaign({name:'Las'}).id
  for(const target of ['world',other]){
    assert.deepEqual(boards.list(target),[])
    assert.throws(()=>boards.read(target,saved.id),{status:404})
    assert.throws(()=>boards.write(target,{...saved,op:'archive'}),{status:404})
  }
  boards.write('world',create)
  assert.deepEqual(boards.list(other),[])
  store.changeCampaign({id:scope,archived:true})
  assert.throws(()=>boards.list(scope),{status:404})
  assert.throws(()=>boards.read(scope,saved.id),{status:404})
  assert.throws(()=>boards.write(scope,create),{status:404})
  store.changeCampaign({id:scope,archived:false})
  assert.deepEqual(boards.read(scope,saved.id).state,state)
})

test('uszkodzone połączenia, rozmiary, obrazy i pozycje nie psują poprzedniego zapisu',t=>{
  const {scope,boards}=fixture(t)
  const saved=boards.write(scope,create)
  const before=boards.read(scope,saved.id)
  const invalid=[
    {title:' '},{title:'a'.repeat(161)},{nodes:null},{edges:null},{nodes:[null]},
    {nodes:[card,note,card]},{nodes:[{...card,cardId:''},note]},
    {nodes:[card,note,{...image,file:'../obcy.png'}]},
    {nodes:Array.from({length:201},(_,i)=>({...note,id:String(i)})),edges:[]},
    {edges:Array.from({length:501},(_,i)=>({...edge,id:String(i)}))},
    {edges:[edge,edge]},{edges:[null]},{edges:[{...edge,to:'brak'}]},
    {edges:[{...edge,to:'a'}]},{edges:[{...edge,label:'a'.repeat(121)}]}
  ]
  for(const patch of [{x:Infinity},{x:-100001},{y:'1'},{y:NaN},{color:'pink'},{kind:'other'},
    {title:'a'.repeat(161)},{text:'b'.repeat(4001)}]){
    invalid.push({nodes:[card,{...note,...patch}]})
  }
  for(const patch of invalid){
    assert.throws(()=>boards.write(scope,{...create,...saved,state:{...state,...patch}}),{status:400})
  }
  for(const patch of [{id:[]},{rev:'1'},{rev:-1},{op:'delete'},{rev:1,id:undefined}]){
    assert.throws(()=>boards.write(scope,{...create,...saved,...patch}),{status:400})
  }
  assert.deepEqual(boards.read(scope,saved.id),before)
})

test('API udostępnia pełną tablicę i spis tylko MG',async t=>{
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,'.'))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  let cookie=''
  async function request(path,data,status=200){
    const response=await fetch(origin+'/api/'+path,{
      method:data?'POST':'GET',headers:{cookie,origin,'content-type':'application/json','x-kroniki':'1'},
      body:JSON.stringify(data)
    })
    const issued=response.headers.get('set-cookie')
    if(issued)cookie=issued.split(';')[0]
    const result=await response.json()
    assert.equal(response.status,status,result.error)
    return result
  }
  const list='boards?scope=world'
  await request(list,undefined,401)
  await request('setup',{login:'Mistrz',password:'testowe hasło dla MG'})
  const saved=await request('boards',{...create,scope:'world'})
  const item=list+'&id='+saved.id
  assert.deepEqual((await request(item)).state,state)
  assert.equal((await request(list))[0].id,saved.id)
  await request('boards',{...create,...saved,scope:'world',rev:0},409)
  const player={login:'Gracz',password:'testowe hasło gracza'}
  await request('player',player)
  await request('login',player)
  await request(list,undefined,403)
  await request(item,undefined,403)
  await request('boards',{...saved,scope:'world',op:'archive'},403)
  assert.deepEqual(await request('shares'),[])
})
