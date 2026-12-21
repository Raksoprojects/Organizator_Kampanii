export const modes={
  family:{label:'Drzewo rodzinne',icon:'tree-deciduous',kind:'parent'},
  org:{label:'Hierarchia',icon:'network',kind:'branch'},
  diplomacy:{label:'Dyplomacja',icon:'handshake',kind:'ally'}
}

function type(mode,title,from,to,color,dash='',symmetric=false){
  return {mode,title,from,to,color,dash,symmetric}
}
export const relationTypes={
  parent:type('family','Rodzic i dziecko','Rodzic','Dziecko','#e1b273'),
  adopt:type('family','Adopcja','Rodzic adopcyjny','Dziecko adoptowane','#87c5d6','6 5'),
  partner:type('family','Partnerstwo','Osoba partnerska','Osoba partnerska','#ef9d9c','',true),
  sibling:type('family','Rodzeństwo','Rodzeństwo','Rodzeństwo','#b5a6e8','4 4',true),
  branch:type('org','Podległość','Frakcja nadrzędna','Frakcja podległa','#dfb87c'),
  leader:type('org','Przywództwo','Frakcja','Przywódca','#df9f9e'),
  member:type('org','Członkostwo','Frakcja','Członek','#82c4d2','6 4'),
  ally:type('diplomacy','Sojusz','Sojusznik','Sojusznik','#74cfac','',true),
  rival:type('diplomacy','Rywalizacja','Rywal','Rywal','#ebc077','7 4',true),
  enemy:type('diplomacy','Wrogość','Wróg','Wróg','#f08884','',true),
  trade:type('diplomacy','Handel','Partner handlowy','Partner handlowy','#81bde0','3 5',true)
}

export const isPerson=entry=>entry?.kind==='bn'||entry?.kind==='bg'
export function validEnd(kind,side,entry){
  if(!Object.hasOwn(relationTypes,kind))return false
  if(relationTypes[kind].mode==='family'||(side==='to'&&['member','leader'].includes(kind)))return isPerson(entry)
  return entry?.kind==='frakcja'
}
export function otherRole(edge,id){
  if(edge.to===id&&['leader','member'].includes(edge.kind))return edge.kind==='leader'?'Przewodzi':'Należy do'
  const type=relationTypes[edge.kind]
  return type.symmetric?type.title:edge.to===id?type.from:type.to
}
