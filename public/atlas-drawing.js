import {esc,icon} from './common.js'
import {routeDistance} from './atlas-model.js'

const glyphs={pin:'map-pin',town:'house',fort:'castle',danger:'skull',secret:'lock-keyhole',camp:'tent',portal:'door-open',clue:'search'}
const distance=new Intl.NumberFormat('pl-PL',{maximumSignificantDigits:4})
export const glyph=f=>f.points?'route':glyphs[f.symbol]||'map-pin'
export const color=f=>/^#[0-9a-f]{6}$/i.test(f.color)?f.color:f.points?'#ad4b2d':'#8b3e30'
export const place=p=>'left:'+p.x*100+'%;top:'+p.y*100+'%'
export function lengthText(points,aspect,scale){
  if(!scale)return ''
  const n=routeDistance(points,aspect,scale.perWidth)
  return n==null?'':distance.format(n)+' '+scale.unit
}

export function line(points,stroke,key='',label='',chosen=false){
  if(points.length<2)return ''
  const xy=points.map(p=>p.x*1000+','+p.y*1000).join(' ')
  const part=(width,c,extra='')=>`<polyline vector-effect="non-scaling-stroke" stroke="${c}" stroke-width="${width}" points="${xy}" ${extra}/>`
  return `<g ${key?'data-feature="'+key+'"':''}><title>${esc(label)}</title>
    ${part(chosen?9:6,chosen?'#fce5a2':'#fff1c5','opacity=".93"')}
    ${part(chosen?5:3.5,stroke,'stroke-dasharray="10 5"')}
    ${key?part(19,'transparent'):''}</g>`
}
export function pin(f,key,selected,labels){
  return `<button type="button" class="atlas-pin" data-pin="${key.slice(1)}" data-feature="${key}"
    title="${esc(f.label)}" aria-label="${esc(f.label)}" aria-pressed="${key===selected}"
    style="${place(f)};--pin:${color(f)}">${icon(glyph(f))}
    ${labels||key===selected?`<span class="atlas-tag${f.y>.87?' above':''}${f.x<.18?' at-left':f.x>.82?' at-right':''}">${esc(f.label)}</span>`:''}</button>`
}
export function legendRow({item,key},active,subtitle){
  const route=!!item.points
  return `<div class="atlas-item${key===active?' selected':''}" style="--pin:${color(item)}">
    <button class="bare" data-find="${key}" aria-pressed="${key===active}"><i>${icon(glyph(item))}</i>
      <span>${esc(item.label)}<small>${esc(subtitle)}</small></span></button>
    ${!route?`<button class="bare" data-relocate="${key.slice(1)}" aria-label="Przenieś ${esc(item.label)}" title="Przenieś">${icon('move')}</button>`:''}
    <button class="bare" data-modify="${key}" aria-label="Edytuj ${esc(item.label)}" title="Edytuj">${icon('pencil')}</button></div>`
}
