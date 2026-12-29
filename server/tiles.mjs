import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { imagePattern } from './images.mjs'

// Kafle można odtworzyć z oryginału. Brak lub błąd manifestu nie może
// przeszkodzić w pracy na zwykłej planszy, również po odzyskaniu kopii.
async function readSmall(path,limit){
  const stat=await lstat(path)
  if(!stat.isFile()||!stat.size||stat.size>limit)return null
  const bytes=await readFile(path)
  return bytes.length===stat.size?bytes:null
}

export async function readTiles(folder,params,fragment){
  const file=params.get('file')
  if(!imagePattern.test(file)||params.getAll('file').length!==1)return null
  const files=join(folder,'files'),tiles=join(folder,'tiles'),root=join(tiles,file)
  try{
    for(const dir of [files,tiles,root])if(!(await lstat(dir)).isDirectory())return null
    if(!(await lstat(join(files,file))).isFile())return null
    const meta=await readSmall(join(root,'manifest.json'),4096)
    if(!meta)return null
    const {width,height,tileSize,maxLevel}=JSON.parse(meta.toString('utf8'))
    if(![width,height].every(n=>Number.isInteger(n)&&n>=1&&n<=2**21)||
      tileSize!==512||maxLevel!==Math.max(0,Math.ceil(Math.log2(Math.max(width,height)/tileSize))))return null
    if(!fragment)return {width,height,tileSize,maxLevel}

    const coord=key=>params.getAll(key).length===1&&/^(0|[1-9]\d{0,3})$/.test(params.get(key))?Number(params.get(key)):NaN
    const z=coord('z'),x=coord('x'),y=coord('y')
    if(![z,x,y].every(Number.isInteger)||z>maxLevel)return null
    const span=tileSize*2**(maxLevel-z)
    if(x*span>=width||y*span>=height)return null
    const level=join(root,String(z))
    if(!(await lstat(level)).isDirectory())return null
    const jpg=await readSmall(join(level,x+'_'+y+'.jpg'),2*1024*1024)
    if(!jpg||jpg.length<100||jpg.readUIntBE(0,3)!==0xffd8ff||jpg.readUInt16BE(jpg.length-2)!==0xffd9||
       !jpg.includes(Buffer.from([0xff,0xda])))return null
    return jpg
  }catch{
    return null
  }
}
