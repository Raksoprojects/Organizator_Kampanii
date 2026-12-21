import {fold} from './links.js'
const closedStatuses=new Set(['zakończony','zamknięty','zamknięta','zamknięte','zrealizowana','rozwiązana','rozstrzygnięta','odrzucona','odrzucone','odrzucony','rozegrana','rozegrane','zakończona','zakończone','odwołane','odwołana','odwołany','potwierdzone'])
export const isOpen=e=>!closedStatuses.has(e.status?.trim().toLowerCase())&&!(e.kind==='wydarzenie'&&e.status?.trim().toLowerCase()==='do weryfikacji')
export function timelineGroup(e){
  if(confirmed(e))return e.kind==='sesja'?'sesja':'historia'
  if(e.kind==='sesja')return isOpen(e)?'plany':null
  return e.kind
}
export function confirmed(e){
  const status=e.status?.trim().toLowerCase()
  return e.kind==='sesja'?status==='rozegrana':e.kind==='wydarzenie'&&['rozegrane','potwierdzone'].includes(status)
}

const numerals=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX']
export function chapterOf(e){
  if(e.chapter!==undefined)return Number(e.chapter)||0
  const value=String(e.meta?.rozdzial??'').match(/\brozdział\s+([ivx]+|\d+)(?=[:.\s,]|$)/i)?.[1]?.toUpperCase()
  return value?Math.max(0,Number(value)||numerals.indexOf(value)):0
}
export const chapterName=n=>n?'Rozdział '+(numerals[n]||n):'Bez rozdziału'
export const approximate=e=>!!e.estimated||/^(?:~|ok\.|(?:okolo|ok|circa)(?=\s|\d|$)|(?:przed|po|pomiedzy|miedzy)(?=\s|$))/.test(fold(e.date).trim())
const yearKey=y=>y<0?'!'+String(99999+y).padStart(5,'0'):String(y).padStart(5,'0')
// Przy braku daty można wskazać rok porządkowy. Nie wyliczamy go z samego rozdziału.
export const months=[
  ['Nachexen','Nachhexen','Po Wiedźmach','Po Czarach'],
  ['Jahrdrung','Zmiany Roku','Przełomu Roku'],
  ['Pflugzeit','Pfugzeit','Czasu Orki','Orki'],
  ['Sigmarzeit','Czasu Sigmara','Sigmara'],
  ['Sommerzeit','Czasu Lata','Lata'],
  ['Vorgeheim','Przed Tajemnicą','Przed Tajemnicami'],
  ['Nachgeheim','Po Tajemnicy','Po Tajemnicach'],
  ['Erntezeit','Erntzeit','Czasu Zbiorów','Czas Zbiorów','Czasu Żniw','Zbiorów','Żniw'],
  ['Brauzeit','Czasu Warzenia','Czasu Warzenia Piwa','Warzenia'],
  ['Kaldezeit','Czasu Chłodu','Czasu Chłodów','Chłodów'],
  ['Ulriczeit','Czasu Ulryka','Ulryka','Ulryka Wilka'],
  ['Vorhexen','Przed Wiedźmami','Przed Czarami']
]
// WFRP 2, Księga Zbawienia, s. 140–141. Mianownik w nagłówku, dopełniacz w dacie.
export const polishMonths=['Powiedźmie','Zmiana Roku','Czas Orki','Czas Sigmara','Czas Lata','Przed Tajemnicą','Po Tajemnicy','Czas Zbiorów','Czas Warzenia','Czas Mrozów','Czas Ulryka','Przedwiedźmie']
export const datedMonths=['Powiedźmia','Zmiany Roku','Czasu Orki','Czasu Sigmara','Czasu Lata','Przed Tajemnicą','Po Tajemnicy','Czasu Zbiorów','Czasu Warzenia','Czasu Mrozów','Czasu Ulryka','Przedwiedźmia']
export const polishFeasts=['Dzień Wiedźm','Rozkwitanie','Dzień Słońca','Dzień Tajemnicy','Przekwitanie','Uśpienie']
const names=new Map(months.flatMap((list,i)=>[...list,polishMonths[i],datedMonths[i]].map(label=>[fold(label),i+1])))
const pad=n=>String(n).padStart(2,'0')
export const festivals=[
  {name:'Hexentag',before:1},
  {name:'Mitterfrühl',before:3},
  {name:'Sonnstill',before:6},
  {name:'Geheimnistag',before:7},
  {name:'Mittherbst',before:9},
  {name:'Mondstille',before:12}
]
const festivalAliases={
  Hexentag:['Hexennacht','Hexensnacht','Hexenstag','Dzień Wiedźm','Noc Wiedźm','Dzień Czarów','Noc Czarów','Dzień Czarownic','Noc Czarownic','Nowy Rok'],
  Mitterfrühl:['Równonoc Wiosenna','Wiosenna Równonoc'],
  Sonnstill:['Sonnenstill','Sonnstille','Przesilenie Letnie','Letnie Przesilenie'],
  Geheimnistag:['Geheimnisnacht','Dzień Tajemnic','Noc Tajemnic','Dzień Tajemnicy','Noc Tajemnicy'],
  Mittherbst:['Mitterbst','Mitterherbst','Równonoc Jesienna','Jesienna Równonoc'],
  Mondstille:['Monstille','Przesilenie Zimowe','Zimowe Przesilenie']
}
const festivalNames=new Map(festivals.flatMap(({name},i)=>[name,polishFeasts[i],...festivalAliases[name]].map(label=>[fold(label),i])))
// Dzień 34 służy wyłącznie do sortowania świąt po ostatnim dniu miesiąca.
const festivalDays=festivals.map(({before})=>before===1?'00-01':pad(before-1)+'-34')
export function festivalIndex(key){
  return festivalDays.indexOf(key?.slice(6,11))
}
function key(y,m,d,time=''){
  if (y<1||m>12||d>33||m<1||d<1)return ''
  return String(y).padStart(5,'0')+'-'+pad(+m)+'-'+pad(+d)+' '+(time||'00:00')
}
export function normalizedDate(entry){
  let s=fold(entry?.date).trim().replace(/\s+/g,' ').replace(/\s*\([^()]*\)\s*$/,'').replace(/^(?:okolo|ok\.?|~|circa)\s*/,'').replace(/^−/,'-')
  // Zachowaj godzinę podaną po KI, zanim usuniemy komentarz.
  s=s.replace(/ (?:ki|ik)\.?(?=,? \d{2}:\d{2}$)/,'')
  // Komentarze MG przed lub po pełnej dacie nie zmieniają jej kolejności.
  s=s.replace(/\s+(ki|ik)\s*[,·].*$/,' $1').replace(/^.*?,\s*(?=\d{1,2}(?:\s*[-–—]\s*\d{1,2})?\.? [a-z]+.* \d{1,4}(?: ki| ik)?$)/,'')
  return s
}
export function dateKey(entry){
  let s=normalizedDate(entry)
  const ancient=s.match(/^(\d{1,5}) (?:przed|p\.?) (?:ki|ik)\.?$/)
  if(ancient)return yearKey(-Number(ancient[1]))+'-00-00 00:00'
  s=s.replace(/\s+(ki|ik)\.?$/,'')
  const tm=s.match(/(?:[ t]|, )([01]\d|2[0-3]):([0-5]\d)$/)
  const time=tm?.[1]?tm[1]+':'+tm[2]:''
  if(tm)s=s.slice(0,tm.index)
  const iso=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if(iso)return key(+iso[1],+iso[2],+iso[3],time)
  const numeric=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)
  if(numeric)return key(+numeric[3],+numeric[2],+numeric[1],time)
  const written=s.match(/^(\d{1,2})(?:\s*[-–—]\s*\d{1,2})?\.? (.+?) (\d{1,4})$/)
  if(written&&names.has(written[2]))return key(+written[3],names.get(written[2]),+written[1],time)
  const year=s.match(/^(-?\d{1,5})(?:\s*[–—-]\s*-?\d{1,5})?$/)
  if(year)return yearKey(Number(year[1]))+'-00-00 00:00'
  const festival=s.match(/^([a-z ]+) (\d{1,4})$/)
  if(festival&&+festival[2]>0&&festivalNames.has(festival[1]))
    return yearKey(+festival[2])+'-'+festivalDays[festivalNames.get(festival[1])]+' '+(time||'00:00')
  return Number.isInteger(entry?.sortYear)?yearKey(entry.sortYear)+'-00-00 00:00':''
}

// Zdarzenie opisane np. „Po uczcie” ma pozycję w ramach roku, ale nie
// dopisujemy mu dnia. Utrzymuj tę pozycję również po odfiltrowaniu uczty.
export function chronologyKeys(ordered){
  const keys=new Map(), latest=new Map()
  for(const entry of ordered){
    let value=dateKey(entry)
    if(value&&entry.order&&confirmed(entry)&&entry.kind==='wydarzenie'){
      const year=value.split('-')[0]
      if(value.endsWith('-00-00 00:00')&&entry.sortYear!=null&&!dateKey({date:entry.date}))
        value=latest.get(year)||value
      latest.set(year,value)
    }
    keys.set(entry,value)
  }
  return keys
}

export function placementIndex(rows,item){
  const date=dateKey(item), chapter=chapterOf(item)
  if(!confirmed(item)&&chapter){
    const firstLater=rows.findIndex(e=>chapterOf(e)>chapter)
    if(date){
      const i=rows.findIndex(e=>chapterOf(e)===chapter&&dateKey(e)>date)
      if(i>=0)return i
    }
    const last=rows.findLastIndex(e=>chapterOf(e)===chapter)
    return last>=0?last+1:firstLater>=0?firstLater:rows.length
  }
  if(!date)return -1
  const keys=chronologyKeys(rows)
  const at=rows.findIndex(e=>keys.get(e)>date)
  return at<0?rows.length:at
}
