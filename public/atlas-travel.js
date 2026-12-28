import {fold} from './links.js'
import {dialog,esc,icon} from './common.js'

const names={road:'Droga',river:'Rzeka',sea:'Morze',other:'Inna trasa'}
const fmt=n=>n.toLocaleString('pl-PL',{maximumFractionDigits:2})
const normalize=name=>fold(name).trim().replaceAll('’',"'")
const asMiles=(n,unit)=>{
  if(!Number.isFinite(n)||n<=0)return null
  switch(normalize(unit)){
    case 'm':return n/1609.344
    case 'km':return n/1.609344
    case 'mi':case 'mi imp.':case 'mil':case 'mila':case 'mile':case 'miles':return n
    default:return null
  }
}

// Zachowaj kierunek opisu rzeki z publikacji, także przy szukaniu powrotu.
export function routesFor(routes,from,to){
  const a=normalize(from),b=normalize(to)
  if(!a||!b||a===b)return []
  const pair=(x,y)=>routes.filter(r=>normalize(r.from)===x&&normalize(r.to)===y)
  const direct=pair(a,b)
  const reverse=pair(b,a).filter(r=>!direct.some(d=>d.type===r.type)).map(r=>({...r,reverse:true}))
  return [...direct,...reverse].sort((a,b)=>['road','river','sea','other'].indexOf(a.type)-['road','river','sea','other'].indexOf(b.type))
}

export function travelTime(value,unit,speed,conditions){
  const km=['m','km'].includes(normalize(unit))
  const length=km?(normalize(unit)==='m'?value/1000:value):asMiles(value,unit)
  const range=speed?.[km?'km':'mi']?.[conditions]
  if(!Number.isFinite(length)||length<=0||!Array.isArray(range)||range.length!==2||range.some(n=>!Number.isFinite(n)||n<=0))return null
  const days=range.map(n=>Math.ceil(length/n))
  return {fast:Math.min(...days),slow:Math.max(...days),range,unit:km?'km':'mi'}
}

const cityOptions=(cities,selected)=>['',...cities].map(c=>`<option value="${esc(c)}" ${normalize(c)===normalize(selected)?'selected':''}>${esc(c||'Wybierz miejsce')}</option>`).join('')
const routeLabel=r=>`${names[r.type]||'Trasa'} · ${fmt(r.miles)} mi`
const dayLabel=({fast,slow})=>fast===slow?(slow===1?'1 dzień':slow+' dni'):fast+'–'+slow+' dni'

export async function planTravel(ctx,measurement={}){
  const d=dialog('Plan podróży','<div class="journey"><p role="status">Odczytuję odległości…</p></div>')
  d.classList.add('journey-box')
  const root=d.querySelector('.journey')
  const {distance,unit,from='',to='',points=0}=measurement
  let routes=[],speeds=[],failed=false,demo=false
  try{
    const data=await ctx.api('/api/travel')
    demo=data?.demo===true
    const list=Array.isArray(data?.routes)?data.routes:[]
    routes=list.filter(r=>r&&typeof r.from==='string'&&typeof r.to==='string'&&Number.isFinite(r.miles)&&r.miles>0&&Object.hasOwn(names,r.type))
    speeds=Array.isArray(data?.speeds)?data.speeds.filter(s=>s&&typeof s.name==='string'&&['river','road'].includes(s.type)):[]
    failed=!Array.isArray(data?.routes)||list.length!==routes.length
  }catch{failed=true}
  if(!d.open)return
  const cityNames=[from,to,...routes.flatMap(r=>[r.from,r.to])].filter(Boolean)
  const cities=[...new Map(cityNames.map(s=>[normalize(s),s])).values()].sort((a,b)=>a.localeCompare(b,'pl'))
  const measured=Number.isFinite(distance)&&distance>0&&unit
  const meter=measured?fmt(distance)+' '+unit:''
  root.innerHTML=`${points?`<div class="journey-map">${icon('ruler')} <div><strong>${esc(meter||'Brak skali')}</strong>
      <small>${points===2?'W linii prostej':'Po wyznaczonej trasie'} · ${points} pkt · ${esc([from,to].filter(Boolean).join(' → ')||'pomiar na mapie')}</small></div></div>`:''}
    ${routes.length?`<div class="journey-pair"><label>Skąd<select name="from">${cityOptions(cities,from)}</select></label>
      <button type="button" aria-label="Zamień kierunek" data-swap>${icon('arrow-left-right')}</button>
      <label>Dokąd<select name="to">${cityOptions(cities,to)}</select></label></div>`:
      `<p>${failed?'Nie udało się odczytać tabeli podróży.':'Brak lokalnej tabeli podróży.'} ${!measured?'Ustaw skalę i wskaż punkty narzędziem Pomiar.':''}</p>`}
    <div data-result></div>
    <div class="row end"><button data-end>Wróć do mapy</button></div>`
  const find=s=>root.querySelector(s)
  find('[data-end]').onclick=()=>d.close()
  function update(){
    const a=find('[name=from]')?.value??from,b=find('[name=to]')?.value??to
    const same=normalize(a)===normalize(from)&&normalize(b)===normalize(to)||
      normalize(a)===normalize(to)&&normalize(b)===normalize(from)
    if(points)find('.journey-map').hidden=!same
    const matches=points>2&&same?[]:routesFor(routes,a,b)
    const choices=matches.slice()
    if(same&&measured)choices.push({type:'map',miles:asMiles(distance,unit)})
    const output=find('[data-result]')
    const info=matches.length||!routes.length||points>2&&same?'':a&&b?(a===b?'Wybierz różne miejscowości.':'Brak bezpośredniego wpisu w tabeli dla tej pary.'):!points?'Wybierz początek i koniec podróży lub wskaż je na mapie narzędziem Pomiar.':''
    output.innerHTML=`${info?`<p>${info}</p>`:''}
      ${choices.length?`<label>Źródło odległości<select name="variant">${choices.map((r,i)=>`<option value="${i}">${esc(r.type==='map'?'Szacunek z mapy · '+meter:routeLabel(r))}</option>`).join('')}</select></label>
      <div data-details></div>`:''}`
    if(!choices.length)return
    function details(){
      const r=choices[Number(find('[name=variant]').value)]
      const map=r.type==='map'
      const modes=speeds.filter(s=>map||s.type===r.type)
      const dist=map?distance:r.miles,u=map?unit:'mi'
      find('[data-details]').innerHTML=`<div class="journey-route">
        <h3>${esc(fmt(dist)+' '+u)}${r.miles?' <small>≈ '+(['m','km'].includes(normalize(u))?fmt(r.miles)+' mi':fmt(r.miles*1.609344)+' km')+'</small>':''}</h3>
        ${map?`<p>Szacunek ze skali planszy. ${points===2?'Dodaj punkty na zakrętach, żeby uwzględnić przebieg drogi.':'Odległość obejmuje kolejne odcinki pomiaru.'}</p>`:
        `<p>${esc([r.from+' → '+r.to,r.via].filter(Boolean).join(' · '))}</p>
         ${r.reverse?'<p class="journey-warn">Wpis dotyczy przeciwnego kierunku. Opis nurtu pochodzi z oryginalnego wpisu.</p>':''}
         ${demo?'<small>Przykładowe odległości kampanii Dzwony nad Graufeld</small>':`<small>Jackdays, Travel Distances in the Empire, s. ${esc(r.page)} · wartość z tabeli</small>
         <small>Gitzman ${esc(r.gitzman??'–')} mi · Andy Law ${esc(r.law??'–')} mi${Number.isInteger(r.danger)?' · ryzyko '+['niskie','umiarkowane','wysokie'][r.danger]:''}</small>`}
         ${r.warning?`<p class="journey-warn">${esc(r.warning)}</p>`:''}`}</div>
        ${modes.length?`<div class="journey-speeds">
          <label>Środek podróży<select name="vehicle">${modes.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('')}</select></label>
          <label>Warunki<select name="condition"><option value="0">Najlepsze</option><option value="1" selected>Średnie</option><option value="2">Trudne</option></select></label>
        </div><div class="journey-duration" role="status"></div>`:
          `<p>${r.type==='sea'?'Tabela prędkości nie zawiera żeglugi morskiej.':'Brak tabeli prędkości dla tej trasy.'}</p>`}`
      if(!modes.length)return
      function time(){
        const t=travelTime(dist,u,modes[Number(find('[name=vehicle]').value)],Number(find('[name=condition]').value))
        find('.journey-duration').innerHTML=t?`<strong>${dayLabel(t)}</strong> · ${t.range.join('–')} ${t.unit} dziennie
          <small>Według tabeli prędkości podróży MG. Dni marszu lub żeglugi zaokrąglono w górę, bez postojów.</small>`:'Wybierz na mapie metry, kilometry albo mile, żeby obliczyć czas podróży.'
      }
      find('[name=vehicle]').onchange=time
      find('[name=condition]').onchange=time
      time()
    }
    find('[name=variant]').onchange=details
    details()
  }
  if(routes.length){
    const a=find('[name=from]'),b=find('[name=to]')
    a.onchange=b.onchange=update
    find('[data-swap]').onclick=()=>{const v=a.value;a.value=b.value;b.value=v;update()}
  }
  update()
  window.lucide.createIcons({root})
}
