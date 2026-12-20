import http from 'node:http'
import https from 'node:https'
import { networkInterfaces } from 'node:os'
import { X509Certificate } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync,readFileSync,writeFileSync } from 'node:fs'
import selfsigned from 'selfsigned'
import QRCode from 'qrcode'
import { openDB } from './store.mjs'
import { application } from './app.mjs'

const port=Number(process.env.PORT||4310)
const lanPort=port+1
const folder='data'
const db=openDB(folder)
const network=[]
const handler=application(db,folder,network)
const loopback=http.createServer(handler)
loopback.listen(port,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+port
  console.log('Kroniki • '+url)
  if(process.platform==='win32'&&process.argv.includes('--open')){
    execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},err=>{
      if(err)console.log('Otwórz w przeglądarce adres '+url)
    })
  }
})
loopback.on('error',err=>{console.error(err.message);process.exit(1)})
const interfaces=new Map()
for(const [name,items] of Object.entries(networkInterfaces())){
  for(const item of items||[]){
    if(item.family==='IPv4'&&!item.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address)){
      interfaces.set(item.address,name)
    }
  }
}
const addresses=[...interfaces.keys()]
if(addresses.length && !process.argv.includes('--local')){
  const path='data/lan.json'
  let tls=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null
  const previous=tls&&new X509Certificate(tls.cert)
  if(!previous||Date.parse(previous.validTo)<Date.now()+86400000||addresses.some(ip=>!previous.checkIP(ip))){
    const pems=await selfsigned.generate([{name:'commonName',value:'Kroniki'}],{
      keySize:2048,algorithm:'sha256',extensions:[
        {name:'basicConstraints',cA:false},
        {name:'keyUsage',digitalSignature:true,keyEncipherment:true},
        {name:'extKeyUsage',serverAuth:true},
        {name:'subjectAltName',altNames:addresses.map(ip=>({type:7,ip}))}
      ]
    })
    tls={key:pems.private,cert:pems.cert}
    writeFileSync(path,JSON.stringify(tls),{mode:0o600})
  }
  const fingerprint=new X509Certificate(tls.cert).fingerprint256
  for (const address of addresses){
    const url='https://'+address+':'+lanPort
    const qr=await QRCode.toDataURL(url,{margin:2,width:220})
    const server=https.createServer(tls,handler)
    server.on('error',err=>console.warn('Wi-Fi:',err.message))
    server.listen(lanPort,address,()=>{
      network.push({name:interfaces.get(address),url,qr,fingerprint})
      console.log('Sieć lokalna • '+url+' • SHA-256 '+fingerprint)
    })
  }
}

