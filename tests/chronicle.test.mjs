import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from '../server/store.mjs'
import {dateKey,confirmed} from '../public/dates.js'
import {createIndex} from '../public/links.js'
import {JSDOM} from 'jsdom'
import {atlas} from '../public/atlas.js'
import {editor} from '../public/editor.js'

test('data określa chronologię, nigdy status wydarzenia',()=>{
  const keys=['3 Czasu Zbiorów 2523','2523-08-03','03.08.2523','3 Erntezeit 2523'].map(date=>dateKey({date}))
  assert.equal(new Set(keys).size,1)
  assert.ok(keys[0])
  assert.equal(dateKey({date:'1k5 dni po spotkaniu'}),'')
  assert.equal(dateKey({date:'20–23 Czasu Zbiorów 2523'}),'02523-08-20 00:00')
  assert.ok(dateKey({date:'2523-08-04'})>keys[0])
  assert.equal(confirmed({kind:'wydarzenie',date:'2066 KI'}),false)
  assert.equal(confirmed({kind:'sesja',status:'planowana',order:13}),false)
  assert.equal(confirmed({kind:'sesja',status:'rozegrana',order:12}),true)
})
test('wstawienie, przeniesienie i pozycja według daty nie zmieniają kroniki',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const s=createStore(db)
  const {id:scope}=s.changeCampaign({name:'Próba'})
  const add=(title,date,status='planowane',placement={mode:'date'})=>s.write(scope,{title,kind:'wydarzenie',date,placement,status},'save',s.version()).id
  const get=id=>s.entry(scope,id)
  const history=add('Zapis','2523-01-02','potwierdzone')
  const before=get(history)
  const a=add('A','2523-01-01'),b=add('B','2523-01-03'),c=add('C','2523-01-02')
  const d=add('D','po bitwie')
  assert.deepEqual([a,b,c,d].map(id=>get(id).order),[1,3,2,0])
  s.write(scope,{id:d,version:get(d).version,placement:{mode:'after',target:a}},'save',s.version())
  assert.deepEqual([a,b,c,d].map(id=>get(id).order),[1,4,3,2])
  assert.throws(()=>add('Zła grupa','','planowane',{mode:'before',target:history}),{status:400})
  assert.equal(s.read(scope).length,5)
  assert.deepEqual(get(history),before)
})
test('metadane, powiązania sekretów i pinezki zachowują się po ponownym odczycie',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const file='0'.repeat(64)+'.jpg'
  const {id:a}=store.save('world',{kind:'bn',title:'Rybak'})
  const {id:b}=store.save('world',{kind:'lokacja',title:'Młyn'})
  const {id}=store.save('world',{kind:'mapa',title:'Doliny',markers:[{target:a,x:.4,y:.5,label:'Bród',file}],images:[{file,caption:'Szkic'}],reveals:[{condition:'Przeszukano [[Młyn]]',text:'Dowód',unlocked:false}],known:'Pole',gm:'Ukryte'})
  const e=store.entry('world',id)
  assert.equal(e.images[0].file,file)
  assert.deepEqual(createIndex(store.read('world')).links.get(id),new Set([a,b]))
  assert.throws(()=>store.save('world',{...e,images:[{file:'spoza.png'}]}),{status:400})
  assert.throws(()=>store.save('world',{...e,markers:[{x:1.04,y:0,file}]}),{status:400})
})

function mapData(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const store=createStore(db)
  const images=['Port','Miasto'].map((caption,i)=>({file:String(i).repeat(64)+'.png',caption}))
  const markers=images.map(({file,caption})=>({
    file,label:caption,target:store.save('world',{kind:'lokacja',title:caption}).id,x:.2,y:.6
  }))
  const {id}=store.save('world',{kind:'mapa',title:'Okolica',images,markers})
  return {store,id,images,markers}
}

test('usunięcie planszy usuwa tylko jej pinezki i powiązania w tej kampanii',t=>{
  const {store,id,images,markers}=mapData(t)
  const {id:scope}=store.changeCampaign({name:'Próba'})
  const setImages=images=>store.save(scope,{id,images,version:store.entry(scope,id).version})
  setImages([images[1],images[0]])
  assert.deepEqual(store.entry(scope,id).markers,markers)
  setImages([images[1]])
  const index=createIndex(store.read(scope))
  assert.deepEqual(store.entry(scope,id).markers,[markers[1]])
  assert.deepEqual(index.links.get(id),new Set([markers[1].target]))
  assert.equal(index.backlinks.get(markers[0].target).size,0)
  setImages([])
  setImages(images)
  assert.deepEqual(store.entry(scope,id).markers,[])
  assert.deepEqual(store.entry('world',id).markers,markers)
})

function dialogs(t){
  const {window}=new JSDOM()
  window.lucide={createIcons(){}}
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'))}
  const orig={window:globalThis.window,document:globalThis.document}
  globalThis.window=window
  globalThis.document=window.document
  t.after(()=>{
    window.close()
    for(const [k,v] of Object.entries(orig))if(v===undefined)delete globalThis[k];else globalThis[k]=v
  })
  return selector=>window.document.querySelector(selector)
}

test('atlas przełącza plansze i przenosi pinezkę tylko na wybranym obrazie',async t=>{
  const find=dialogs(t)
  const {store,id,images,markers}=mapData(t)
  const entry=()=>store.entry('world',id)
  atlas(entry(),{persist:(e,patch)=>{
    store.save('world',{id,version:e.version,...patch})
    return entry()
  }})
  assert.equal(find('.mapdots button').title,'Port')
  find('[data-relocate]').click()
  find('[data-zoom="1"]').click()
  const select=find('[data-board]')
  select.value='1'
  select.dispatchEvent(new window.Event('change'))
  assert.equal(find('.mapdots button').title,'Miasto')
  assert.ok(find('.mapframe img').src.endsWith(images[1].file))
  assert.equal(find('[data-zoom="0"]').textContent,'100%')
  assert.equal(find('[data-add]').getAttribute('aria-pressed'),'false')
  const frame=find('.mapframe')
  frame.getBoundingClientRect=()=>({width:200,height:100,left:0,top:0})
  find('[data-relocate]').click()
  frame.dispatchEvent(new window.MouseEvent('click',{bubbles:true,clientX:150,clientY:50}))
  await Promise.resolve()
  assert.deepEqual(entry().markers,[markers[0],{...markers[1],x:.75,y:.5}])
})

test('edytor chroni wstępnie wypełnione szkice i pyta o usunięcie pinezek',async t=>{
  const find=dialogs(t)
  const {store,id,images}=mapData(t)
  const ctx={scope:'world',entries:store.read('world')}
  for(const initial of [{title:'A'},{summary:'B'},{appearance:'C'},{images}]){
    const form=editor({kind:'bn',...initial},ctx)
    form.querySelector('[data-close]').click()
    find('[data-discard]').click()
    assert.equal(form.open,false)
  }
  const form=editor(store.entry('world',id),ctx)
  const remove=form.querySelector('.ke-image [data-remove]')
  remove.click()
  find('dialog:not(.ke-dialog) [data-cancel]').click()
  assert.equal(form.querySelectorAll('.ke-image').length,2)
  remove.click()
  find('[data-ok]').click()
  await Promise.resolve()
  assert.equal(form.querySelectorAll('.ke-image').length,1)
})
