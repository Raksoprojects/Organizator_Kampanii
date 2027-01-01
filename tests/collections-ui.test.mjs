import assert from 'node:assert/strict'
import {test} from 'node:test'
import {setImmediate} from 'node:timers/promises'
import {JSDOM} from 'jsdom'
import {showCollections} from '../public/collections.js'

const card=(id,title,path,kind='notatka')=>({id,title,path,kind,aliases:[],tags:[]})
const folder=(id,title,entries,parent='')=>({id,title,entries,parent,icon:'folder',description:''})
const sample=[
  folder('sesja','Nad rzeką',['a','b']),
  folder('tropy','Ślady',['a','c'],'sesja'),
  folder('inne','Inne miejsca',['d'])
]

async function setup(t,folders=sample,initial=''){
  const {window}=new JSDOM('<main></main>')
  const previous={window:globalThis.window,document:globalThis.document}
  Object.assign(globalThis,{window,document:window.document})
  window.lucide={createIcons(){}}
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){
    this.open=false
    this.dispatchEvent(new window.Event('close'))
  }
  const entries=[
    card('a','Most','01 Miasto/Most.md','lokacja'),
    card('b','Wieża','01 Miasto/Wieża.md','lokacja'),
    card('c','Łódź','01 Miasto/Port/Łódź.md'),
    card('d','Las','02 Puszcza/Las.md','lokacja'),
    card('e','Podróż','')
  ]
  const find=s=>window.document.querySelector(s)
  const click=s=>{
    const b=find(s)
    assert.ok(b,s)
    b.click()
  }
  const input=(s,value,type='input')=>{
    const field=find(s)
    field.value=value
    field.dispatchEvent(new window.Event(type,{bubbles:true}))
  }
  const rows=()=>Array.from(window.document.querySelectorAll('[data-row]'),el=>el.dataset.row)
  const server={rev:0,folders:structuredClone(folders)}
  const routes=[],writes=[],messages=[]
  const ctx={
    scope:'demo',entries,index:{byId:new Map(entries.map(e=>[e.id,e]))},
    collectionRoute:id=>routes.push(id),toast:m=>messages.push(m),
    api:async(url,data)=>{
      if(!data){
        assert.equal(url,'/api/collections?scope=demo')
        return structuredClone(server)
      }
      assert.equal(url,'/api/collections')
      assert.equal(data.scope,'demo')
      if(data.rev!==server.rev)throw Object.assign(Error('Konflikt'),{status:409})
      server.rev++
      server.folders=structuredClone(data.folders)
      writes.push(structuredClone(data))
      return structuredClone(server)
    }
  }
  const screen=showCollections(find('main'),ctx,initial)
  t.after(()=>{
    screen.stop()
    window.close()
    for(const [key,value] of Object.entries(previous)){
      if(value===undefined)delete globalThis[key]
      else globalThis[key]=value
    }
  })
  await setImmediate()
  return {find,click,input,rows,ctx,server,routes,writes,messages,screen}
}

test('pusty spis otwiera foldery importu oraz udostępnia karty bez ścieżki',async t=>{
  const {find,click,rows,routes,writes}=await setup(t,[])
  assert.equal(find('[data-tab=source]').getAttribute('aria-pressed'),'true')
  assert.equal(routes.at(-1),'src:01 Miasto')
  assert.deepEqual(rows(),['a','b'])
  click('.toc-children [data-folder]')
  assert.equal(routes.at(-1),'src:01 Miasto/Port')
  assert.deepEqual(rows(),['c'])
  click('[data-folder="src:"]')
  assert.deepEqual(rows(),['e'])
  click('[data-tab=mine]')
  assert.deepEqual(rows(),['a','b','c','d','e'])
  assert.equal(writes.length,0)
})

test('kopia gałęzi odtwarza podkategorie i zachowuje oryginalne ścieżki kart',async t=>{
  const {click,find,ctx,server,routes,writes}=await setup(t,[],'src:01 Miasto')
  const before=structuredClone(ctx.entries)
  click('[data-toc=copy]')
  assert.equal(writes.length,0)
  click('dialog [data-ok]')
  await setImmediate()
  assert.equal(writes.length,1)
  assert.equal(server.folders.length,2)
  const [main,port]=server.folders
  assert.notEqual(main.id,'src:01 Miasto')
  assert.equal(port.parent,main.id)
  assert.deepEqual(main.entries,['a','b'])
  assert.deepEqual(port.entries,['c'])
  assert.equal(routes.at(-1),main.id)
  assert.equal(find('[data-tab=mine]').getAttribute('aria-pressed'),'true')
  assert.deepEqual(ctx.entries,before)
})

test('wyszukiwanie obejmuje podkategorie i liczy wspólną kartę jeden raz',async t=>{
  const {click,input,rows,find}=await setup(t)
  assert.deepEqual(rows(),['a','b'])
  assert.equal(find('[data-folder=sesja] small').textContent,'3')
  click('[data-toc-all]')
  assert.deepEqual(rows(),['a','b','c'])
  input('[data-toc-query]','lodz')
  assert.deepEqual(rows(),['c'])
  input('[data-toc-kind]','lokacja','change')
  assert.deepEqual(rows(),[])
  input('[data-toc-query]','')
  assert.deepEqual(rows(),['a','b'])
  input('[data-toc-search]','slady')
  assert.ok(find('.toc-tree [data-folder=sesja]'))
  assert.ok(find('.toc-tree [data-folder=tropy]'))
  assert.equal(find('.toc-tree [data-folder=inne]'),null)
})

test('kolejność i odłączenie dotyczą tylko wybranej kategorii',async t=>{
  const {click,rows,server,ctx,writes}=await setup(t)
  click('[data-toc=order]')
  click('[data-row=b] [data-toc=up]')
  await setImmediate()
  assert.deepEqual(rows(),['b','a'])
  click('[data-toc=order]')
  click('[data-row=a] [data-toc=detach]')
  click('dialog [data-ok]')
  await setImmediate()
  assert.deepEqual(rows(),['b'])
  assert.deepEqual(writes.map(w=>w.rev),[0,1])
  assert.deepEqual(server.folders[0].entries,['b'])
  assert.deepEqual(server.folders[1].entries,['a','c'])
  assert.ok(ctx.index.byId.has('a'))
})

test('przeciągnięcie karty pod ostatni wiersz zapisuje jej nowe miejsce',async t=>{
  const {click,find,server,rows,screen}=await setup(t)
  click('[data-toc=order]')
  const first=find('[data-row=a]'),last=find('[data-row=b]')
  const drag=(target,type)=>{
    const event=new window.MouseEvent(type,{bubbles:true,cancelable:true,clientY:20})
    Object.defineProperty(event,'dataTransfer',{value:{setData(){}}})
    target.dispatchEvent(event)
  }
  drag(first,'dragstart')
  assert.ok(screen.busy())
  drag(last,'dragover')
  drag(last,'drop')
  await setImmediate()
  assert.equal(screen.busy(),false)
  assert.deepEqual(rows(),['b','a'])
  assert.deepEqual(server.folders[0].entries,['b','a'])
})

test('po konflikcie zapisu można wczytać spis z drugiego urządzenia bez jego nadpisania',async t=>{
  const {click,find,server,writes,rows}=await setup(t)
  click('[data-toc=order]')
  server.rev++
  server.folders[0].entries=['d','a']
  click('[data-row=b] [data-toc=up]')
  await setImmediate()
  assert.equal(find('.toc-conflict').hidden,false)
  assert.equal(writes.length,0)
  click('[data-toc=reload]')
  await setImmediate()
  assert.equal(find('.toc-conflict').hidden,true)
  assert.deepEqual(rows(),['d','a'])
})

test('odświeżenie wychodzi z trybu kolejności, gdy w kategorii pozostaje jedna karta',async t=>{
  const {click,find,screen,server,rows}=await setup(t)
  click('[data-toc=order]')
  server.rev++
  server.folders[0].entries=['b']
  await screen.check()
  assert.deepEqual(rows(),['b'])
  assert.equal(find('.toc-filters').hidden,false)
  assert.equal(find('[data-toc=up]'),null)
})

test('spóźniona odpowiedź odczytu nie cofa zapisu kolejności',async t=>{
  const {ctx,screen,click,rows,server}=await setup(t)
  const stale=structuredClone(server),previous=ctx.api
  const {promise,resolve}=Promise.withResolvers()
  ctx.api=(url,data)=>data?previous(url,data):promise
  const pending=screen.check()
  click('[data-toc=order]')
  click('[data-row=a] [data-toc=down]')
  await setImmediate()
  resolve(stale)
  await pending
  assert.deepEqual(rows(),['b','a'])
  assert.deepEqual(server.folders[0].entries,['b','a'])
})

test('odświeżanie spisu czeka na zamknięcie potwierdzenia odłączenia karty',async t=>{
  const {click,screen,server,rows}=await setup(t)
  click('[data-row=a] [data-toc=detach]')
  server.rev++
  server.folders[0].entries=['a','b','c']
  await screen.check()
  assert.deepEqual(rows(),['a','b'])
  click('dialog [data-cancel]')
  await screen.check()
  assert.deepEqual(rows(),['a','b','c'])
})

test('wymuszone odświeżenie rozpoczęte przed otwarciem edytora nie podmienia wersji formularza',async t=>{
  const {ctx,click,find,input,screen,server,writes}=await setup(t)
  const {promise,resolve}=Promise.withResolvers()
  const previous=ctx.api
  let submittedRev
  ctx.api=(url,data)=>{
    if(!data)return promise
    submittedRev=data.rev
    return previous(url,data)
  }
  const pending=screen.check(true)
  click('.toc-heading [data-toc=edit]')
  input('dialog [name=title]','Plan z komputera')
  server.rev++
  server.folders[0].title='Plan z telefonu'
  resolve(structuredClone(server))
  await pending
  click('dialog [type=submit]')
  await setImmediate()
  assert.equal(submittedRev,0)
  assert.equal(writes.length,0)
  assert.equal(server.folders[0].title,'Plan z telefonu')
  assert.equal(find('dialog [name=title]').value,'Plan z komputera')
  assert.equal(find('.toc-conflict').hidden,false)
})
