import {esc,icon} from './common.js'
import {routeDistance,regionArea} from './atlas-model.js'

const glyphs={pin:'map-pin',town:'house',fort:'castle',danger:'skull',secret:'lock-keyhole',camp:'tent',portal:'door-open',clue:'search',party:'users',hero:'shield'}
const distance=new Intl.NumberFormat('pl-PL',{maximumSignificantDigits:4})
export const glyph=f=>f.kind==='region'?'pentagon':f.points?'route':glyphs[f.symbol]||'map-pin'
export const color=f=>/^#[0-9a-f]{6}$/i.test(f.color)?f.color:f.kind==='region'?'#296269':f.points?'#ad4b2d':'#8b3e30'
export const place=p=>'left:'+p.x*100+'%;top:'+p.y*100+'%'
export function lengthText(points,aspect,scale){
  if(!scale)return ''
  const n=routeDistance(points,aspect,scale.perWidth)
  return n==null?'':distance.format(n)+' '+scale.unit
}
export function areaText(points,aspect,scale){
  if(!scale)return ''
  const n=regionArea(points,aspect,scale.perWidth)
  return n==null?'':distance.format(n)+' '+scale.unit+'²'
}

export function region(f,key='',chosen=false){
  const xy=f.points.map(p=>p.x*1000+','+p.y*1000).join(' ')
  const attrs=key?'data-feature="'+key+'"':''
  const stroke=color(f)
  const fill=/^#[0-9a-f]{6}$/i.test(f.fill)?f.fill:stroke
  const opacity=Number.isInteger(f.opacity)?Math.max(5,Math.min(f.opacity,80)):25
  return `<g class="atlas-region" ${attrs}><title>${esc(f.label)}</title>
    <polygon vector-effect="non-scaling-stroke" stroke="${chosen?'#ffde87':'#fff4cd'}" stroke-width="${chosen?7:4}" points="${xy}" opacity=".82"/>
    <polygon vector-effect="non-scaling-stroke" stroke="${stroke}" stroke-width="${chosen?3.5:2}" fill="${fill}" fill-opacity="${opacity/100}" points="${xy}"/>
  </g>`
}

export function line(points,stroke,key='',label='',chosen=false,stage){
  if(points.length<2)return ''
  const xy=points.map(p=>p.x*1000+','+p.y*1000).join(' ')
  const part=(width,c,extra='')=>`<polyline vector-effect="non-scaling-stroke" stroke="${c}" stroke-width="${width}" points="${xy}" ${extra}/>`
  return `<g ${key?'data-feature="'+key+'"':''}><title>${esc(label)}</title>
    ${part(chosen?9:6,chosen?'#fce5a2':'#fff1c5','opacity=".93"')}
    ${part(chosen?5:3.5,stroke,stage==='travelled'?'':stage==='planned'?'stroke-dasharray="3 7"':'stroke-dasharray="10 5"')}
    ${key?part(19,'transparent'):''}</g>`
}
export function pin(f,key,selected,labels){
  return `<button type="button" class="atlas-pin${f.symbol==='party'?' atlas-party':''}" data-pin="${key.slice(1)}" data-feature="${key}"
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
