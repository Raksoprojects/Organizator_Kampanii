export const atlasSymbols=['pin','town','fort','danger','secret','camp','portal','clue']

const coordinate=n=>Number.isFinite(n)&&n>=0&&n<=1
export const validMapPoint=p=>coordinate(p?.x)&&coordinate(p?.y)

// Współrzędne są ułamkami dwóch różnych boków planszy. Sprowadzamy oba
// wymiary do szerokości obrazu, niezależnie od powiększenia w przeglądarce.
export function routeDistance(points,aspect,perWidth=1){
  if(!Array.isArray(points)||!Number.isFinite(aspect)||aspect<=0||
    !Number.isFinite(perWidth)||perWidth<=0)return null
  let length=0,previous
  for(const point of points){
    if(!validMapPoint(point))return null
    if(previous)length+=Math.hypot(point.x-previous.x,(point.y-previous.y)*aspect)
    previous=point
  }
  const distance=length*perWidth
  return Number.isFinite(distance)?distance:null
}
