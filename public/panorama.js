// Rysunek powstaje lokalnie. Stałe ziarno zachowuje profil miasta między widokami.
export function panorama(){
  let seed=2491
  const r=()=>((seed=seed*16807%2147483647)/2147483647)
  const n=x=>Math.round(x*10)/10
  const path=(d,c,params='')=>`<path d="${d}" fill="${c}" ${params}/>`
  const rect=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`
  let out=`<svg viewBox="0 0 1200 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#293946"/><stop offset=".45" stop-color="#9a8072"/><stop offset=".71" stop-color="#e6ac6c"/><stop offset="1" stop-color="#38394a"/></linearGradient>
    <radialGradient id="light"><stop stop-color="#ffdc97"/><stop offset="1" stop-color="#f9aa61" stop-opacity="0"/></radialGradient>
    <linearGradient id="mist" x2="0" y2="1"><stop stop-color="#39424c" stop-opacity="0"/><stop offset="1" stop-color="#e2bb8d" stop-opacity=".55"/></linearGradient>
    <filter id="grain"><feTurbulence baseFrequency=".6" numOctaves="3" stitchTiles="stitch"/></filter>
    <filter id="cloud"><feTurbulence type="fractalNoise" baseFrequency=".006 .026" numOctaves="4" seed="3"/><feColorMatrix type="saturate" values="0"/></filter>
    <filter id="blur"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <rect width="1200" height="300" fill="url(#sky)"/>
  <ellipse cx="816" cy="147" rx="360" ry="180" fill="url(#light)"/>
  <circle cx="839" cy="125" r="63" fill="#ffdd9e"/>
  <circle cx="839" cy="125" r="68" fill="none" stroke="#ffe0a6" opacity=".5"/>
  <rect width="1200" height="300" opacity=".48" filter="url(#cloud)" style="mix-blend-mode:overlay"/>
  <g filter="url(#blur)">`
  for(let i=0;i<34;i++){
    const x=n(r()*1250),y=n(25+r()*142)
    out+=`<ellipse cx="${x}" cy="${y}" rx="${n(30+r()*180)}" ry="${n(1+r()*7)}" fill="${i%2?'#ffdead':'#4a4650'}" opacity="${i%2?.19:.14}"/>`
  }
  out+='</g>'
  function ridge(y,amp,offset,col){
    let d='M0 300'
    let h=0
    for(let i=0;i<=1200;i+=4){
      h=h*.89+(r()-.5)*12
      d+=`L${i} ${n(y+h+amp*(Math.sin(i/61+offset)+.3*Math.sin(i/16+offset)))}`
    }
    out+=path(d+'V300Z',col)
  }
  ridge(168,25,4,'#94756a')
  ridge(190,34,2,'#645a5b')
  ridge(206,25,6,'#424857')
  out+=rect(0,120,1200,135,'url(#mist)')
  function tower(x,y,w,h,c,roof,flag=false){
    const t=-h,b=w*.5,tip=t-w*roof
    let a=rect(-b,t,w,h,c)+rect(-b,t,w*.24,h,'#ffe2a415')
    for(let f=t+7;f<-2;f+=12){
      for(let j=-b+3;j<b-1;j+=5){
        a+=rect(j,f,1.8,4,r()<.25?'#ffc078':'#0e1925')
      }
    }
    a+=rect(-b-2,t-3,w+4,5,c)+rect(-b-1,t+3,w+2,1.5,'#0f1b28')
    if(roof){
      a+=path(`M${-b-3} ${t-3}L-3 ${tip+10} 0 ${tip} 3 ${tip+10} ${b+3} ${t-3}Z`,c)
      a+=path(`M${-b-3} ${t-3}L0 ${tip} -1 ${t-3}Z`,'#edb97f27')
      a+=rect(-.6,tip-9,1.2,15,c)
      if(flag) a+=path(`M0 ${tip-8}q10 3 23 -1l-9 5 5 1-19 2Z`,'#5d3130')
    } else for(let j=-b-2;j<b+3;j+=6) a+=rect(j,t-7,3,6,c)
    out+=`<g transform="translate(${x} ${y})">${a}</g>`
  }
  for(let i=0;i<42;i++)tower(480+i*17,214,11+n(r()*18),n(10+r()*39),'#55535a',r()>.86?1.6:.49)
  out+=path('M560 300L688 227 770 212 795 182 818 176 838 152 876 143 904 125 966 149 992 188 1015 193 1070 264 1121 300Z','#222d39')
  for(let i=0;i<14;i++) tower(797+17*i,197,18,Math.round(20+50*Math.sin(i/14*Math.PI)+r()*22),'#37404a',i%3===0?1.55:.64)
  for(const [x,y,w,h,t,f] of [[908,160,29,79,1.65,1],[881,163,15,66,2],[928,156,15,72,2.1,1],[859,170,11,45,2.3],[948,185,18,78,1.3],[904,168,45,49,.55],[875,179,20,43,1.67],[920,179,17,50,1.7],[845,180,13,35,1.6],[970,192,15,54,1.7,1],[823,190,20,23,0],[865,192,31,34,0],[949,198,26,52,0],[898,180,17,46,2]])tower(x,y,w,h,'#202d38',t,f)
  out+=path('M448 251H800V207H448Z','#27303c')
  for(let x=458;x<800;x+=38)out+=path(`M${x} 253v-17q0-12 15-18 15 6 15 18v17Z`,'#a8917d')
  for(let i=0;i<44;i++)tower(492+15*i,246,n(10+r()*16),n(10+r()*29+Math.max(0,1-Math.abs(865-(492+15*i))/140)*30),'#28333d',r()>.89?1.6:.67)
  for(let i=0;i<13;i++){
    const x=n(676+r()*149),y=n(68+r()*62),s=n(.35+r()*.65)
    out+=`<path d="M-8 -3Q-3 -3 0 1Q3 -3 8 -4Q4 -1 0 3Z" fill="#303036" transform="translate(${x} ${y}) scale(${s})"/>`
  }
  out+=rect(0,166,1200,115,'url(#mist)')
  for(let layer=0;layer<3;layer++){
    const c=['#303e47','#192833','#101a24'][layer]
    for(let i=0;i<120;i++){
      const x=n(235+r()*980),y=n(215+layer*31+Math.sin(x/77)*13-Math.max(0,x-1030)*.45)
      const h=n((20+r()*41+Math.max(0,x-1110)*.68)*(layer*.2+.6))
      let d=`M${x} ${n(y-h)}`
      for(let k=1;k<=8;k++) d+=`L${n(x+k*h*.018)} ${n(y-h+k*h*.13)}l${n(-k*h*.011)} ${n(-h*.03)}`
      d+=`V300H${n(x-h*.12)}V${y}`
      for(let k=8;k>=1;k--)d+=`L${n(x-k*h*.02)} ${n(y-h+k*h*.13)}l${n(k*h*.011)} ${n(-h*.03)}`
      out+=path(d+'Z',c)
    }
  }
  return out+'<rect width="1200" height="300" filter="url(#grain)" opacity=".22" style="mix-blend-mode:soft-light"/></svg>'
}
