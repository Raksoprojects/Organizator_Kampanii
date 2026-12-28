import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const bad=message=>{throw Object.assign(new Error(message),{status:400})}
export const imagePattern=/^[0-9a-f]{64}\.(?:png|jpg|gif|webp)$/
export const maxMapMiB=16
export function saveImage(folder,src,{map=false}={}){
  if(typeof src!=='string'||!src.match(/^data:image\/(?:jpeg|png|gif|webp);base64,/))bad('Wybierz JPG, PNG, GIF lub WebP.')
  const limit=map===true?maxMapMiB:8
  const maxBytes=limit*1024*1024
  const sizeError='Nieprawidłowy rozmiar obrazu. Maksymalnie '+limit+' MiB.'
  const encoded=src.slice(src.indexOf(',')+1)
  if(encoded.length>4*Math.ceil(maxBytes/3))bad(sizeError)
  const bytes=Buffer.from(encoded,'base64')
  if(bytes.length>maxBytes||bytes.length<12)bad(sizeError)
  const prefix=bytes.subarray(0,12)
  const ext=prefix.readUInt32BE(0)===0x89504e47&&prefix.readUInt32BE(4)===0x0d0a1a0a?'png':
    prefix.readUIntBE(0,3)===0xffd8ff?'jpg':
    /^GIF8[79]a/.test(prefix.toString('ascii'))?'gif':
    prefix.toString('ascii',0,4)==='RIFF'&&prefix.toString('ascii',8,12)==='WEBP'?'webp':''
  if(!ext)bad('Nie rozpoznano pliku obrazu.')
  const file=createHash('sha256').update(bytes).digest('hex')+'.'+ext
  const root=join(folder,'files')
  mkdirSync(root,{recursive:true})
  const path=join(root,file)
  if(!existsSync(path))writeFileSync(path,bytes,{flag:'wx'})
  return {file}
}
