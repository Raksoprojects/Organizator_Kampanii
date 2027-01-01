import { createReadStream, existsSync } from 'node:fs'
import { lstat, readFile } from 'node:fs/promises'
import { join, extname, basename } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createStore,fail } from './store.mjs'
import { createAuth,plainFragment } from './auth.mjs'
import { saveImage,imagePattern,maxMapMiB } from './images.mjs'
import { readTiles } from './tiles.mjs'
import { placesApi } from './places.mjs'
import { createScreens } from './screens.mjs'
import { createBoards } from './boards.mjs'
import { createCollections } from './collections.mjs'
import { createCalendar } from './calendar.mjs'
import { createRelations } from './relations.mjs'
import { createDecisions } from './decisions.mjs'

const vendors = {
  '/icons.js':'lucide/dist/umd/lucide.min.js',
  '/markdown.js':'markdown-it/dist/browser/markdown-it.umd.min.js'
}
for (const part of ['latin','latin-ext']) {
  vendors['/inter-'+part+'.woff2']='@fontsource-variable/inter/files/inter-'+part+'-wght-normal.woff2'
  vendors['/serif-'+part+'.woff2']='@fontsource/cormorant-garamond/files/cormorant-garamond-'+part+'-600-normal.woff2'
}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.pdf':'application/pdf','.jpg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'}
// Kodowanie base64 zajmuje 4 znaki na 3 bajty. Zostaw miejsce na nagłówek obrazu i JSON.
const imagePayloadLimit=4*Math.ceil(maxMapMiB*1024*1024/3)+1024
async function payload(req,limit=12_000_000){
  if(req.headers['content-type']!=='application/json' || req.headers['x-kroniki']!=='1') fail(400,'Oczekiwano żądania aplikacji.')
  if(Number(req.headers['content-length'])>limit) fail(413,'Za duże żądanie.')
  const chunks=[]
  let size=0
  for await (const chunk of req) {
    size+=chunk.length
    if(size>limit) fail(413,'Za duże żądanie.')
    chunks.push(chunk)
  }
  try {
    const data=JSON.parse(Buffer.concat(chunks).toString())
    if(data && typeof data==='object' && !Array.isArray(data)) return data
  } catch {}
  fail(400,'Nieprawidłowe dane.')
}
export function application(db,folder,network=[],{decisions,travel,places}={}) {
  const guide=placesApi(folder,places)
  const store=createStore(db),auth=createAuth(db),attempts=new Map()
  const screens=createScreens(db,store)
  const boards=createBoards(db,store)
  const collections=createCollections(db,store)
  const calendar=createCalendar(db,store)
  const relations=createRelations(db,store)
  decisions??=createDecisions(folder,store)
  const cache=new Map()
  return async (req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
    const json=data=>{
      res.setHeader('Content-Type','application/json; charset=utf-8')
      res.end(JSON.stringify(data??{}))
    }
    function file(path,name) {
      if(!existsSync(path)) fail(404,'Plik niedostępny.')
      res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream')
      if(name) res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(name))
      createReadStream(path).on('error',()=>res.destroy()).pipe(res)
    }
    try {
      const {remoteAddress:ip,localAddress,localPort,encrypted}=req.socket
      const local=ip==='127.0.0.1' || ip==='::1' || ip==='::ffff:127.0.0.1'
      const host=req.headers.host
      if(![localAddress+':'+localPort,...(local?['localhost:'+localPort,'127.0.0.1:'+localPort]:[])].includes(host)) fail(403,'Nieznany adres serwera.')
      if(req.headers.origin && req.headers.origin!==(encrypted?'https://':'http://')+host) fail(403,'Niewłaściwe źródło żądania.')
      if(!['GET','POST'].includes(req.method)) fail(405,'Niedostępna metoda.')
      const post=req.method==='POST'
      const url=new URL(req.url,'http://localhost'),route=url.pathname
      if (!post&&!route.startsWith('/api/')) {
        const path=route==='/'?'/index.html':route
        if(Object.hasOwn(vendors,path)) return file(join('node_modules',vendors[path]))
        if(/^\/[a-z0-9-]+\.(js|css|html|svg|png)$/.test(path)) return file('public'+path)
        fail(404,'Nie ma takiej strony.')
      }
      const upload=post&&route==='/api/image'
      const data=post&&!upload?await payload(req):{}
      const token=req.headers.cookie?.match(/(?:^|;\s*)kroniki=([a-zA-Z0-9_-]+)/)?.[1]
      const cookie=(t,age)=>res.setHeader('Set-Cookie','kroniki='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(encrypted?'; Secure':''))
      const user=auth.user(token)
      if(!post&&route==='/api/me') return json({user,setup:!auth.hasOwner(),local})
      if(post&&['/api/login','/api/setup'].includes(route)){
        const now=Date.now()
        let attempt=attempts.get(ip)
        if(!attempt||attempt.until<now) attempts.set(ip,attempt={count:0,until:now+60_000})
        if(++attempt.count>10) fail(429,'Odczekaj minutę przed kolejną próbą.')
        if(route==='/api/setup'){
          if(!local) fail(403,'Załóż konto MG na komputerze.')
          auth.setup(data.login,data.password)
        }
        const session=auth.login(data.login,data.password)
        attempts.delete(ip)
        cookie(session.token,604800)
        return json(session.user)
      }
      if(post&&route==='/api/logout'){auth.logout(token);cookie('',0);return json()}
      if(!user) fail(401,'Zaloguj się ponownie.')
      if(!post&&route==='/api/shares') return json(auth.shares(user))
      if(user.role!=='gm') fail(403,'Tylko dla MG.')
      if(upload){
        const {image,map}=await payload(req,imagePayloadLimit)
        return json(saveImage(folder,image,{map}))
      }
      const scope=post?data.scope:url.searchParams.get('scope')
      if(!post) switch(route){
        case '/api/places':return json(await guide(url.searchParams))
        case '/api/travel':{
          if(travel)return json(travel)
          const path=join(folder,'travel.json')
          if(!existsSync(path))return json({routes:[],speeds:[]})
          const data=JSON.parse(await readFile(path,'utf8'))
          return json({routes:data.routes,speeds:data.speeds})
        }
        case '/api/tiles':
        case '/api/tile':{
          const fragment=route==='/api/tile'
          const result=await readTiles(folder,url.searchParams,fragment)
          if(!fragment)return json(result??{})
          if(!result)fail(404,'Fragment mapy niedostępny.')
          res.setHeader('Content-Type','image/jpeg')
          return res.end(result)
        }
        case '/api/image':{
          const name=url.searchParams.get('file')
          if(!imagePattern.test(name))fail(404,'Nieprawidłowy adres obrazu.')
          const original=join(folder,'files',name)
          if(url.searchParams.get('preview')==='1'){
            if(!(await lstat(original).catch(()=>null))?.isFile())fail(404,'Plik niedostępny.')
            // Miniatury to opcjonalna pamięć podręczna. Brak lub uszkodzenie nie blokuje dostępu do mapy.
            const dir=join(folder,'previews'),path=join(dir,name+'.jpg')
            const stats=(await lstat(dir).catch(()=>null))?.isDirectory()&&await lstat(path).catch(()=>null)
            if(stats&&stats.isFile()&&stats.size>=100&&stats.size<=2*1024*1024){
              const jpg=await readFile(path).catch(()=>null)
              if(jpg?.length===stats.size&&jpg.readUIntBE(0,3)===0xffd8ff&&jpg.readUInt16BE(jpg.length-2)===0xffd9
                 &&jpg.includes(Buffer.from([0xff,0xda]))){
                res.setHeader('Content-Type','image/jpeg')
                return res.end(jpg)
              }
            }
          }
          return file(original)
        }
        case '/api/campaigns':return json(store.campaigns())
        case '/api/screen':return json(screens.read(scope,url.searchParams.get('key')))
        case '/api/boards':return json(url.searchParams.has('id')?boards.read(scope,url.searchParams.get('id')):boards.list(scope))
        case '/api/calendar':return json(calendar.read(scope))
        case '/api/relations':return json(relations.read(scope))
        case '/api/decisions':return json(decisions.read(scope))
        case '/api/collections':return json(collections.read(scope))
        case '/api/network':return json(network)
        case '/api/players':return json(auth.players(user))
        case '/api/version':return json({version:store.version()})
        case '/api/state':{
          store.campaign(scope)
          const version=store.version()
          const key=scope+'_'+version
          if(!cache.has(key)){
            cache.clear()
            const entries=store.read(scope)
            cache.set(key,gzipSync(JSON.stringify({version,entries}),{level:3}))
          }
          res.setHeader('Content-Type','application/json')
          res.setHeader('Content-Encoding','gzip')
          return res.end(cache.get(key))
        }
        case '/api/file':{
          const entry=store.entry(scope,url.searchParams.get('id'))
          if(!entry?.asset||entry.deleted||basename(entry.asset)!==entry.asset) fail(404,'Brak załącznika.')
          return file(join(folder,'files',entry.asset),basename(entry.path))
        }
      }
      if(post) switch(route) {
        case '/api/campaign':return json(store.changeCampaign(data))
        case '/api/reorder':return json(store.reorder(scope,data))
        case '/api/transfer':return json(store.transfer(scope,data))
        case '/api/entry':return json(store.write(scope,data.entry,data.action,data.base))
        case '/api/screen':return json(screens.write(scope,data))
        case '/api/boards':return json(boards.write(scope,data))
        case '/api/calendar':return json(calendar.write(scope,data))
        case '/api/relations':return json(relations.write(scope,data))
        case '/api/decisions':return json(decisions.write(scope,data))
        case '/api/collections':return json(collections.write(scope,data))
        case '/api/player':return json(auth.addPlayer(user,data.login,data.password))
        case '/api/reset':return json(auth.resetPassword(user,data.id,data.password))
        case '/api/remove':return json(auth.removePlayer(user,data.id))
        case '/api/revoke':return json(auth.revoke(user,data.id))
        case '/api/preview':return json({title:plainFragment(data.title),body:plainFragment(data.body)})
        case '/api/publish':{
          const entry=store.entry(data.campaignId,data.entryId)
          if(!entry||entry.deleted) fail(404,'Brak wpisu.')
          if(entry.meta?.tylko_mg===true) fail(403,'Udostępnianie z tej karty jest zablokowane.')
          return json(auth.publish(user,data))
        }
      }
      fail(404,'Brak takiej operacji.')
    }catch(error){
      if(!error.status) console.error(error)
      res.statusCode=error.status||500
      json({error:error.status?error.message:'Błąd serwera. Sprawdź konsolę.'})
    }
  }
}
