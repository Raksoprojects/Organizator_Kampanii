import {months,festivals,festivalIndex,dateKey,approximate,normalizedDate,datedMonths,polishMonths,polishFeasts} from './dates.js'

export const MIN_DAY=400, MAX_DAY=3999999
export const weekdays=['Wellentag','Aubentag','Marktag','Backertag','Bezahltag','Königstag','Angestag','Festag']
export const weekdayNames=['Dzień Pracy','Dzień Poboru','Dzień Targowy','Dzień Wypieków','Dzień Podatków','Dzień Królewski','Początek Tygodnia','Dzień Świąteczny']
export const festivalNames=polishFeasts
export const monthNames=polishMonths
export const oldMonthNames=months.map(row=>row[0])
export const monthLength=m=>m===1||m===7?32:33
export const hasFeast=m=>festivals.some(f=>f.before===m)
export const validDay=n=>Number.isInteger(n)&&n>=MIN_DAY&&n<=MAX_DAY

// Każdy rok ma 394 zwykłe dni i sześć świąt pomiędzy miesiącami.
// Dzień 0 w formularzu oznacza święto poprzedzające dany miesiąc.
const yearDays=[],offsets=[]
let weekday=0
for(let m=1;m<=12;m++){
  const festival=festivals.findIndex(f=>f.before===m)
  if(festival>=0)yearDays.push({month:m,day:0,festival,weekday:null})
  offsets[m]=yearDays.length
  for(let day=1;day<=monthLength(m);day++)yearDays.push({month:m,day,festival:-1,weekday:weekday++%8})
}
export function toDay(year,month,day){
  if(![year,month,day].every(Number.isInteger)||year<1||year>9999||month<1||month>12||
    day<(hasFeast(month)?0:1)||day>monthLength(month))return null
  return year*400+offsets[month]+day-1
}
export function fromDay(n,shift=0){
  if(!validDay(n))return null
  const year=Math.floor(n/400),index=n%400,base=yearDays[index]
  // 1 Nachexen 2512 KI = Wellentag. Korekta MG nie zmienia dat wpisów.
  const weekday=base.weekday==null?null:((base.weekday+(year-2512)*2+shift)%8+8)%8
  return {year,...base,weekday,ordinal:index+1}
}
export function formatDay(n){
  const date=fromDay(n)
  if(!date)return ''
  const {day,month,year,festival}=date
  return (day?day+' '+datedMonths[month-1]:festivalNames[festival])+' '+year+' KI'
}

// Zachowaj godziny, zakresy i dopiski z karty. Tłumacz tylko nazwę w zapisie daty.
const legacyNames=new Map([
  ...months.flatMap((list,i)=>list.map(name=>[name.toLowerCase(),datedMonths[i]])),
  ...festivals.map((f,i)=>[f.name.toLowerCase(),festivalNames[i]])
])
const legacyDate=new RegExp('(?<![\\p{L}\\p{N}])('+[...legacyNames.keys()].sort((a,b)=>b.length-a.length).join('|')+')(?=\\s+\\d{1,4}(?!\\d))','giu')
export function calendarDateLabel(value){
  return value?.replace(legacyDate,(_,name)=>legacyNames.get(name.toLowerCase())??name)
}

export function parseDates(entry){
  // Brak numeru dnia, rok porządkowy i „przed dniem X” nie wyznaczają dnia.
  const value=entry?.date?.trim()
  if(!value||/^(?:przed|po|do|między|pomiędzy|najpóźniej|najwcześniej)\s/i.test(value))return null
  const key=dateKey({date:value})
  const match=key.match(/^(\d{5})-(\d{2})-(\d{2}) /)
  if(!match)return null
  const [year,month,day]=match.slice(1).map(Number)
  const festival=festivalIndex(key)
  const start=festival>=0?toDay(year,festivals[festival].before,0):toDay(year,month,day)
  if(start==null)return null
  const range=normalizedDate(entry).match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2})\.?\s+[a-z]/)
  const end=range&&Number(range[1])===day?toDay(year,month,Number(range[2])):start
  if(end==null||end<start)return null
  return {start,end,estimated:approximate(entry)}
}
export function moon(n){
  // Przybliżone fazy dyskretne w cyklu 25 dni. Nie przewidujemy losowych pełni Morrslieba.
  const cycle=n%25
  const phase=Math.round(cycle*8/25)%8
  return {cycle,phase,full:cycle===0,double:n%400===0||n%400===200,
    label:cycle===0?'Pełnia':cycle<=5?'Ubywa':cycle<=7?'Ostatnia kwadra':cycle<=11?'Sierp malejący':
      cycle<=13?'Nów':cycle<=17?'Sierp rosnący':cycle<=20?'Pierwsza kwadra':'Przybywa'}
}
