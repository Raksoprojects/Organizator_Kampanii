import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { application } from '../server/app.mjs'
import { createAuth } from '../server/auth.mjs'
import { saveImage } from '../server/images.mjs'

const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const jpeg=Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8Af//Z','base64')
const size={width:29952,height:22528,tileSize:512,maxLevel:6}

test('piramida kafli jest opcjonalna i dostępna wyłącznie dla MG',async t=>{
  const tmp=resolve('.tmp')
  mkdirSync(tmp,{recursive:true})
  assert.ok(lstatSync(tmp).isDirectory())
  const prefix=join(tmp,'atlas-tiles-'),folder=mkdtempSync(prefix)
  const db=new DatabaseSync(':memory:')
  const server=createServer(application(db,folder))
  t.after(async()=>{
    await new Promise(done=>server.close(done))
    db.close()
    assert.ok(resolve(folder).startsWith(prefix))
    rmSync(folder,{recursive:true,force:true})
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const auth=createAuth(db),password='testowe hasło do kafli'
  const owner=auth.setup('Mistrz',password)
  auth.addPlayer(owner,'Gracz',password)
  const gm=auth.login('Mistrz',password).token,player=auth.login('Gracz',password).token
  const {file}=saveImage(folder,image,{map:true})
  const dir=join(folder,'tiles',file),manifest=join(dir,'manifest.json')
  const meta='tiles?file='+file,part='tile?file='+file,edge=part+'&z=6&x=58&y=43'
  const read=async (path,status=200,token=gm)=>{
    const response=await fetch(origin+'/api/'+path,{headers:{cookie:'kroniki='+token}})
    assert.equal(response.status,status,path)
    assert.equal(response.headers.get('cache-control'),'no-store')
    if(response.headers.get('content-type')==='image/jpeg')return Buffer.from(await response.arrayBuffer())
    const body=await response.json()
    if(status>=400)assert.deepEqual(Object.keys(body),['error'])
    return body
  }
  assert.deepEqual(await read(meta),{})
  for(const z of ['0','5','6'])mkdirSync(join(dir,z),{recursive:true})
  writeFileSync(manifest,JSON.stringify({...size,source:'prywatny plik MG'}))
  for(const [z,name] of [['0','0_0'],['5','29_21'],['6','58_43'],['6','59_43'],['6','58_44']]){
    writeFileSync(join(dir,z,name+'.jpg'),jpeg)
  }
  await t.test('serwer zwraca jedynie wymiary, a kafle nie trafiają do gości ani graczy',async()=>{
    for(const url of [meta,edge]){
      await read(url,401,'')
      await read(url,403,player)
    }
    assert.deepEqual(await read(meta),size)
    assert.deepEqual(await read(edge),jpeg)
    assert.deepEqual(await read(part+'&z=0&x=0&y=0'),jpeg)
    assert.deepEqual(await read(part+'&z=5&x=29&y=21'),jpeg)
  })
  await t.test('wymagane są jednoznaczne współrzędne w granicach właściwego poziomu',async()=>{
    for(const query of ['z=6&x=59&y=43','z=6&x=58&y=44','z=6&x=058&y=43','z=7&x=0&y=0',
      'z=0&x=0','z=0&x=-1&y=0','z=0&x=0.0&y=0','z=0&x=0&y=0&y=1','z=..%2f0&x=0&y=0']){
      await read(part+'&'+query,404)
    }
    await read(edge+'&file='+file,404)
    await read('tile?file=..%2f'+file+'&z=0&x=0&y=0',404)
  })
  await t.test('brakujące i uszkodzone pliki nie blokują wyświetlenia podstawowego obrazu',async()=>{
    const tile=join(dir,'6','58_43.jpg')
    writeFileSync(tile,jpeg.subarray(0,-2))
    await read(edge,404)
    writeFileSync(tile,jpeg)
    for(const raw of ['{',' '.repeat(5000)+JSON.stringify(size),JSON.stringify({...size,maxLevel:5}),
      JSON.stringify({...size,tileSize:1024}),JSON.stringify({...size,height:0})]){
      writeFileSync(manifest,raw)
      assert.deepEqual(await read(meta),{})
      await read(edge,404)
    }
    writeFileSync(manifest,JSON.stringify(size))
    rmSync(join(folder,'files',file))
    assert.deepEqual(await read(meta),{})
    await read(edge,404)
  })
})
