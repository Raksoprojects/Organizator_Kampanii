import assert from 'node:assert/strict'
import {test} from 'node:test'
import {setImmediate} from 'node:timers/promises'
import {JSDOM} from 'jsdom'
import {pickCards} from '../public/collection-picker.js'
import {folderDialog} from '../public/collection-form.js'
import {assignCollections} from '../public/collection-links.js'

const unsafe='"><img src=x onerror="alert(1)">'
const entry={id:'a',kind:'bn',title:'Łucja '+unsafe,aliases:['Wróżka'],path:'Postacie/Miasto/Łucja.md'}
const folder=(id,entries=[],parent='')=>({id,title:'Dział '+id,parent,icon:'folder',description:'',entries})

function setup(t){
  const {window}=new JSDOM('<main></main>')
  const previous={window:globalThis.window,document:globalThis.document}
  Object.assign(globalThis,{window,document:window.document})
  window.lucide={createIcons(){}}
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){
    this.open=false
    this.dispatchEvent(new window.Event('close'))
  }
  t.after(()=>{
    window.close()
    for(const [k,v] of Object.entries(previous)){
      if(v===undefined)delete globalThis[k]
      else globalThis[k]=v
    }
  })
  const find=selector=>window.document.querySelector(selector)
  const change=(selector,value,event='input')=>{
    const field=find(selector)
    field.value=value
    field.dispatchEvent(new window.Event(event,{bubbles:true}))
  }
  const click=selector=>{
    const el=find(selector)
    assert.ok(el,selector)
    el.click()
  }
  return {find,click,change}
}

test('wybór zachowuje karty pomiędzy stronami, filtrami i ponowieniem zapisu',async t=>{
  const {find,click,change}=setup(t)
  const list=[entry,{id:'x',kind:'bn',title:'Już dodana'},{id:'y',kind:'bn',title:'W koszu',deleted:true},
    ...Array.from({length:40},(_,i)=>({id:'m'+i,kind:'lokacja',title:'Wieś '+i}))]
  const attempts=[]
  const d=pickCards({entries:list},{...folder('f',['x']),title:unsafe},async ids=>{
    attempts.push(ids)
    if(attempts.length===1)throw Error('Problem z zapisem.')
  })
  assert.equal(find('input[value=x], input[value=y], img'),null)
  assert.equal(find('[type=submit]').disabled,true)
  assert.equal(d.querySelectorAll('[type=checkbox]').length,40)
  click('input[value=a]')
  assert.equal(find('[data-unpick=a] span').textContent,entry.title)
  assert.equal(find('img'),null)
  click('[data-next]')
  click('input[value=m39]')
  change('select','lokacja','change')
  assert.equal(find('input[value=a]'),null)
  assert.equal(find('input[value=m39]').checked,true)
  click('[data-unpick=m39]')
  assert.equal(find('input[value=m39]').checked,false)
  click('input[value=m15]')
  change('select','','change')
  change('input[type=search]','wrozka')
  assert.equal(d.querySelectorAll('[type=checkbox]').length,1)
  assert.equal(find('input[value=a]').checked,true)
  click('[type=submit]')
  await setImmediate()
  assert.ok(d.open)
  assert.match(find('[role=alert]').textContent,/Problem z zapisem/)
  click('[type=submit]')
  await setImmediate()
  assert.deepEqual(attempts,[['a','m15'],['a','m15']])
  assert.equal(d.open,false)
})

test('nowa kategoria zachowuje identyfikator i przypisania po błędzie zapisu',async t=>{
  const {find,click,change}=setup(t)
  const drafts=[]
  const d=folderDialog({folders:[folder('root')],parent:'root',entries:['a'],save:async item=>{
    drafts.push(item)
    if(drafts.length===1)throw Error(unsafe)
  }})
  change('[name=title]','   ')
  click('[type=submit]')
  assert.equal(drafts.length,0)
  change('[name=title]','  Wyprawa  ')
  change('[name=description]','  O zmierzchu  ')
  click('[value=compass]')
  click('[type=submit]')
  await setImmediate()
  assert.equal(find('[role=alert]').textContent,unsafe)
  assert.equal(find('img'),null)
  assert.equal(find('[data-close]').disabled,false)
  click('[type=submit]')
  await setImmediate()
  assert.match(drafts[0].id,/^[a-zA-Z0-9_-]{1,80}$/)
  assert.deepEqual(drafts[0],{id:drafts[0].id,title:'Wyprawa',description:'O zmierzchu',icon:'compass',parent:'root',entries:['a']})
  assert.deepEqual(drafts[0],drafts[1])
  assert.equal(d.open,false)
})

test('edycja zachowuje karty i wyklucza jako rodzica własną gałąź oraz zbyt głębokie pozycje',async t=>{
  const {find,click,change}=setup(t)
  const current={...folder('aa',['a','b']),title:unsafe,description:'</textarea>'+unsafe}
  const folders=[current,folder('child',[],'aa'),folder('leaf',[],'child'),
    ...Array.from({length:12},(_,i)=>folder('f'+i,[],i?'f'+(i-1):''))]
  let saved
  folderDialog({folders,folder:current,save:f=>{saved=f}})
  assert.equal(find('img'),null)
  assert.equal(find('[name=title]').value,current.title)
  assert.equal(find('[name=description]').value,current.description)
  assert.equal(find('option[value=aa],option[value=child],option[value=leaf]'),null)
  assert.equal(find('option[value=f8]').disabled,false)
  assert.equal(find('option[value=f9]').disabled,true)
  change('[name=parent]','f8','change')
  change('[name=title]','Dowody')
  click('[type=submit]')
  await setImmediate()
  assert.deepEqual(saved,{...current,parent:'f8',title:'Dowody'})
  assert.equal(current.title,unsafe)
})

test('konflikt 409 przy przypisaniu karty łączy lokalny wybór z nowym stanem z telefonu',async t=>{
  const {find,click}=setup(t)
  let server={rev:4,folders:[folder('old',['a','b']),{...folder('new',[],'old'),title:unsafe},folder('third')]}
  const writes=[],reads=[]
  let saved
  const ctx={scope:'graufeld',entries:[entry],api:async (url,data)=>{
    if(!data){reads.push(url);return structuredClone(server)}
    writes.push({url,data})
    if(data.rev!==server.rev)throw Object.assign(Error('Spis zmieniony'),{status:409})
    return {rev:server.rev+1,folders:data.folders}
  }}
  const d=assignCollections(ctx,entry,s=>{saved=s})
  await setImmediate()
  assert.equal(find('img'),null)
  assert.equal(find('[type=submit]').disabled,true)
  click('input[value=old]')
  click('input[value=new]')
  server={rev:5,folders:[folder('old',['a','b','c']),folder('new',['d'],'old'),folder('third',['a'])]}
  click('[type=submit]')
  await setImmediate()
  assert.equal(saved,undefined)
  assert.ok(d.open)
  assert.equal(find('[data-reload]').hidden,false)
  assert.equal(find('[type=submit]').disabled,true)
  click('[data-reload]')
  await setImmediate()
  assert.equal(find('input[value=old]').checked,false)
  assert.equal(find('input[value=new]').checked,true)
  assert.equal(find('input[value=third]').checked,true)
  click('[type=submit]')
  await setImmediate()
  assert.deepEqual(reads,Array(2).fill('/api/collections?scope=graufeld'))
  assert.deepEqual(writes.map(r=>[r.url,r.data.scope,r.data.rev]),[
    ['/api/collections','graufeld',4],['/api/collections','graufeld',5]])
  assert.deepEqual(saved,{rev:6,folders:[folder('old',['b','c']),folder('new',['d','a'],'old'),folder('third',['a'])]})
  assert.equal(d.open,false)
})

test('z karty można otworzyć folder źródłowy lub utworzyć pierwszą kategorię z tym wpisem',async t=>{
  const {find,click,change}=setup(t)
  let route,saved
  const ctx={scope:'world',entries:[entry],go:(...args)=>{route=args},api:async (url,data)=>
    data?{rev:data.rev+1,folders:data.folders}:{rev:0,folders:[]}}
  assignCollections(ctx,entry)
  await setImmediate()
  click('.cl-source')
  assert.deepEqual(route,['collections','src:Postacie/Miasto'])
  assignCollections(ctx,entry,s=>{saved=s})
  await setImmediate()
  click('[data-create]')
  change('[name=title]','Mieszkańcy')
  click('.collection-form [type=submit]')
  await setImmediate()
  assert.equal(saved.rev,1)
  assert.equal(saved.folders[0].title,'Mieszkańcy')
  assert.deepEqual(saved.folders[0].entries,['a'])
  assert.equal(find('dialog'),null)
})
