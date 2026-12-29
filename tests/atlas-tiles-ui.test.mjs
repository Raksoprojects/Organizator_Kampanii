import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {setTimeout as delay} from 'node:timers/promises'
import {visibleTiles,tileLayer} from '../public/atlas-tiles.js'
import {atlasCamera} from '../public/atlas-camera.js'

const meta={width:29952,height:22528,tileSize:512,maxLevel:6}
const corner={x:390-meta.width,y:700-meta.height,w:meta.width,h:meta.height,sw:390,sh:700}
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
