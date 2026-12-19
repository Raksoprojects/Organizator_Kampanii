import {fold} from './links.js'
const closedStatuses=new Set(['zakończony','zamknięty','zamknięta','zamknięte','zrealizowana','rozwiązana','rozstrzygnięta','odrzucona','rozegrana','rozegrane','zakończona','zakończone','odwołane','odwołana','odwołany','potwierdzone'])
export const isOpen=e=>!closedStatuses.has(e.status?.trim().toLowerCase())
export function timelineGroup(e){
  if(confirmed(e))return 'sesja'
  if(e.kind==='sesja')return isOpen(e)?'plany':null
  return e.kind
}
export function confirmed(e){
  const status=e.status?.trim().toLowerCase()
  return e.kind==='sesja'?status==='rozegrana':e.kind==='wydarzenie'&&['rozegrane','potwierdzone'].includes(status)
}

// Daty świata sortujemy według początku przedziału. Nie szacujemy dat względnych.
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
const names=new Map(months.flatMap((list,i)=>list.map(label=>[fold(label),i+1])))
const pad=n=>String(n).padStart(2,'0')
function key(y,m,d,time=''){
  if (y<1||m>12||d>33||m<1||d<1)return ''
  return String(y).padStart(5,'0')+'-'+pad(+m)+'-'+pad(+d)+' '+(time||'00:00')
}
export function dateKey(entry){
  let s=fold(entry?.date).trim().replace(/\s+/g,' ').replace(/\s*\([^()]*\)\s*$/,'').replace(/\s+(ki|ik)\.?$/,'')
  const tm=s.match(/(?:[ t]|, )([01]\d|2[0-3]):([0-5]\d)$/)
  const time=tm?.[1]?tm[1]+':'+tm[2]:''
  if(tm)s=s.slice(0,tm.index)
  const iso=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if(iso)return key(+iso[1],+iso[2],+iso[3],time)
  const numeric=s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)
  if(numeric)return key(+numeric[3],+numeric[2],+numeric[1],time)
  const written=s.match(/^(\d{1,2})(?:\s*[-–—]\s*\d{1,2})?\.? (.+?) (\d{3,4})$/)
  if(written&&names.has(written[2]))return key(+written[3],names.get(written[2]),+written[1],time)
  if(/^\d{4}$/.test(s))return s.padStart(5,'0')+'-00-00 00:00'
  if(/^hexentag \d{4}$/.test(s))return s.slice(-4).padStart(5,'0')+'-00-01 00:00'
  return ''
}
