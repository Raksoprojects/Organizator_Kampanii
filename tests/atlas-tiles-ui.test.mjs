import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {setTimeout as delay} from 'node:timers/promises'
import {visibleTiles,tileLayer} from '../public/atlas-tiles.js'
import {atlasCamera} from '../public/atlas-camera.js'
import {groupPins} from '../public/atlas-clusters.js'
import {atlas} from '../public/atlas.js'

const meta={width:29952,height:22528,tileSize:512,maxLevel:6}
const corner={x:390-meta.width,y:700-meta.height,w:meta.width,h:meta.height,sw:390,sh:700}
test('grupy na mapie HD rozdzielają się po powiększeniu, drużyna pozostaje dostępna',()=>{
  const rows=[{item:{x:.47,y:.2}},{item:{x:.51,y:.2}},{item:{x:.51,y:.2,symbol:'party'}}]
  assert.deepEqual(groupPins(rows,600,300),[rows.slice(0,2),rows.slice(2)])
  assert.deepEqual(groupPins(rows,1200,600),rows.map(r=>[r]))
})
test('wybór z grupy otwiera punkt na mapie HD i wczytuje szczegóły w jego sąsiedztwie',async t=>{
  const {window}=new JSDOM('<main></main>')
  const {document}=window
  Object.assign(globalThis,{window,document})
  window.lucide={createIcons(){}}
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'))}
  window.fetch=async()=>({ok:true,json:async()=>meta})
  const find=s=>document.querySelector(s)
  const file='demo.jpg',markers=['Port','Ratusz'].map((label,i)=>({label,file,x:.5+i*.005,y:.5}))
  const ui=atlas({kind:'mapa',title:'Atlas',images:[{file}],markers},{},find('main'))
  t.after(()=>{ui.stop();window.close();delete globalThis.window;delete globalThis.document})
  Object.defineProperties(find('.maparea'),{clientWidth:{value:600},clientHeight:{value:400}})
  const img=find('.mapframe img')
  Object.defineProperties(img,{naturalWidth:{value:1872},naturalHeight:{value:1408}})
  img.onload()
  await delay(5)
  find('[data-group="0"]').click()
  find('[data-choice="1"]').click()
  assert.match(find('.atlas-selected').textContent,/Ratusz/)
  assert.equal(find('[data-group]'),null)
  assert.ok(parseInt(find('[data-zoom="0"]').textContent)>1200)
  await delay(130)
  assert.ok(find('.atlas-tiles img'))
})
test('telefon pobiera cztery widoczne kafle w narożniku, w tym dwa niepełne',()=>{
  const tiles=visibleTiles(meta,corner,2)
  assert.deepEqual(tiles.map(t=>[t.z,t.x,t.y]),[[6,57,42],[6,57,43],[6,58,42],[6,58,43]])
  const last=tiles.at(-1)
  assert.equal(last.width*meta.width,256)
  assert.equal(last.left+last.width,1)
  assert.equal(last.top+last.height,1)
  assert.equal(visibleTiles(meta,{...corner,x:400}).length,0)
})
test('duży ekran korzysta z niższego poziomu zamiast pobrać tysiące plików',()=>{
  const tiles=visibleTiles(meta,{x:0,y:0,w:8192,h:6161,sw:8192,sh:6161},2)
  assert.ok(tiles.length>0&&tiles.length<=40)
  assert.ok(tiles.every(t=>t.z<6))
})
test('szybki ruch, błąd i powrót do widoku ogólnego pozostawiają okładkę',async t=>{
  const {window}=new JSDOM('<div><img src="/cover"></div>')
  globalThis.window=window
  t.after(()=>{window.close();delete globalThis.window})
  const cover=window.document.querySelector('img')
  Object.defineProperty(cover,'naturalWidth',{value:1872})
  const layer=tileLayer(cover,meta,'demo.jpg')
  const parts=()=>[...window.document.querySelectorAll('.atlas-tiles img')]
  layer.update({...corner,x:0,y:0})
  layer.update(corner)
  await delay(120)
  assert.equal(parts().length,4)
  assert.match(parts()[3].src,/z=6&x=58&y=43/)
  parts()[0].dispatchEvent(new window.Event('error'))
  assert.equal(parts().length,3)
  layer.update({...corner,w:390,h:293,x:0,y:0})
  await delay(120)
  assert.equal(parts().length,0)
  layer.update(corner)
  layer.stop()
  await delay(120)
  assert.equal(cover.parentElement.children.length,1)
  assert.equal(cover.getAttribute('src'),'/cover')
})
test('spóźniona odpowiedź o HD nie zmienia kolejnej planszy',async t=>{
  const {window}=new JSDOM('<main><div class="atlas-surface"><div class="mapframe"><img></div></div><button data-zoom="0"></button></main>')
  globalThis.window=window
  t.after(()=>{window.close();delete globalThis.window})
  const stage=window.document.querySelector('main'),img=stage.querySelector('img')
  Object.defineProperties(img,{naturalWidth:{value:1872},naturalHeight:{value:1408}})
  const camera=atlasCamera(stage,()=>{})
  const {promise,resolve}=Promise.withResolvers()
  window.fetch=()=>promise
  camera.load({file:'first.jpg'},'Pierwsza')
  img.onload()
  camera.load({file:'second.png'},'Druga')
  img.onload()
  resolve({ok:true,json:async()=>meta})
  await delay(5)
  assert.equal(stage.querySelector('.atlas-tiles'),null)
  assert.equal(stage.classList.contains('atlas-hd'),false)
  camera.stop()
})
