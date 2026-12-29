// Jednorazowe przygotowanie dużego obrazu. Serwer nie potrzebuje biblioteki sharp.
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { saveImage } from '../server/images.mjs'

const root=resolve(import.meta.dirname,'..')
const [input,destination='data']=process.argv.slice(2)
if(!input||!/^(data|\.tmp[\\/][a-zA-Z0-9][a-zA-Z0-9_-]*)$/.test(destination))
  throw Error('Użycie: node scripts/tile-map.mjs assets/mapa.jpg [data lub .tmp/test]')
const source=resolve(input)
const folder=join(root,destination),cache=join(root,'.tmp')
const stat=path=>lstatSync(path,{throwIfNoEntry:false})
function directory(path){
  if(!stat(path))mkdirSync(path)
  if(!stat(path).isDirectory())throw Error('Oczekiwano katalogu bez dowiązania: '+path)
}
directory(cache)
const require=createRequire(import.meta.url)
const sharp=require('../.tmp/tiles/node_modules/sharp')
sharp.cache({memory:24,items:16,files:4})
sharp.concurrency(2)
const image=()=>sharp(source,{limitInputPixels:800_000_000,sequentialRead:true})
const {width,height}=await image().metadata()
if(Math.max(width,height)>2**21)throw Error('Przekroczono maksymalną długość boku planszy.')
const tileSize=512
const maxLevel=Math.max(0,Math.ceil(Math.log2(Math.max(width,height)/tileSize)))
const manifest={width,height,tileSize,maxLevel}
const cover=await image().resize({width:1872,height:1872,fit:'inside',withoutEnlargement:true})
  .jpeg({quality:89}).toBuffer()
directory(folder)
directory(join(folder,'files'))
directory(join(folder,'tiles'))
const {file}=saveImage(folder,'data:image/jpeg;base64,'+cover.toString('base64'),{map:true})
const path=join(folder,'files',file)
if(!stat(path).isFile()||stat(path).size!==cover.length||!readFileSync(path).equals(cover))
  throw Error('Istniejąca okładka jest uszkodzona: '+file)

// Kontrola każdej współrzędnej obejmuje również niepełne kafle przy krawędziach.
function check(tree,creating){
  let count=0
  for(let z=0;z<=maxLevel;z++){
    const level=join(tree,String(z)),span=tileSize*2**(maxLevel-z)
    if(!stat(level)?.isDirectory())throw Error('Brak poziomu '+z)
    const columns=Math.ceil(width/span),rows=Math.ceil(height/span)
    if(readdirSync(level).length!==columns*rows)throw Error('Nieprawidłowa liczba kafli na poziomie '+z)
    for(let x=0;x<columns;x++)for(let y=0;y<rows;y++){
      const base=join(level,x+'_'+y)
      if(creating&&stat(base+'.jpeg'))renameSync(base+'.jpeg',base+'.jpg')
      const tile=stat(base+'.jpg')
      if(!tile?.isFile()||tile.size<100||tile.size>2*1024*1024)throw Error('Niepoprawny kafel '+base)
      count++
    }
  }
  return count
}

const target=join(folder,'tiles',file)
if(stat(target)){
  const info=join(target,'manifest.json')
  const existing=stat(target).isDirectory()&&stat(info)?.isFile()&&stat(info).size<=4096&&
    JSON.parse(readFileSync(info,'utf8'))
  if(!existing||Object.keys(manifest).some(key=>manifest[key]!==existing[key]))
    throw Error('Istniejący zestaw kafli ma inny lub uszkodzony manifest. Pozostawiono go bez zmian.')
  console.log('Kafle są aktualne. Liczba kafli:',check(target,false))
}else{
  const stage=mkdtempSync(join(cache,'tile-map-'))
  const tree=join(stage,'map_files')
  console.log('Przygotowywanie mapy',width,'×',height,'w',stage)
  await image().jpeg({quality:90,chromaSubsampling:'4:4:4'})
    .tile({layout:'dz',size:tileSize,overlap:0,depth:'onetile'}).toFile(join(stage,'map.dz'))
  const count=check(tree,true)
  writeFileSync(join(tree,'manifest.json'),JSON.stringify(manifest),{flag:'wx'})
  renameSync(tree,target)
  unlinkSync(join(stage,'map.dzi'))
  rmdirSync(stage)
  console.log('Gotowe. Liczba kafli:',count)
}
console.log(file)
