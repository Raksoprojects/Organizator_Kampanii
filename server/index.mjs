import http from 'node:http'
import https from 'node:https'
import { networkInterfaces } from 'node:os'
import { X509Certificate } from 'node:crypto'
import { existsSync,readFileSync,writeFileSync } from 'node:fs'
import selfsigned from 'selfsigned'
import QRCode from 'qrcode'
import { openDB } from './store.mjs'
import { application } from './app.mjs'

const port=Number(process.env.PORT||4310)
const lanPort=port+1
const folder=process.argv.includes('--demo')?'.tmp/demo':'data'
const db=openDB(folder)
const network=[]
const handler=application(db,folder,network)
const loopback=http.createServer(handler)
loopback.listen(port,'127.0.0.1',()=>console.log('Kroniki • http://127.0.0.1:'+port))
loopback.on('error',err=>{console.error(err.message);process.exit(1)})
const addresses=Object.values(networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i=>i.address)
if(addresses.length && !process.argv.includes('--local') && folder==='data'){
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
      network.push({url,qr,fingerprint})
      console.log('Sieć lokalna • '+url+' • SHA-256 '+fingerprint)
    })
  }
}

