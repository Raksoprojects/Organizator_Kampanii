export const atlasSymbols=['pin','town','fort','danger','secret','camp','portal','clue','party','hero']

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

// Dwukrotność pola trójkąta ze znakiem. Dla punktów na jednej prostej
// zaokrąglenie iloczynów zmiennoprzecinkowych może dać śladową różnicę.
function cross(a,b,c){
  const left=(b.x-a.x)*(c.y-a.y),right=(b.y-a.y)*(c.x-a.x)
  const tolerance=8*Number.EPSILON*(Math.abs(left)+Math.abs(right))
  return Math.abs(left-right)<=tolerance?0:left-right
}

// Liniowe obliczenie także dla wklęsłych obszarów. Pierwszy punkt jest
// domyślnym końcem ostatniego odcinka, więc nie powtarzamy go w danych.
export function regionArea(points,aspect,perWidth=1){
  if(!Array.isArray(points)||points.length<3||points.length>200||
    !Number.isFinite(aspect)||aspect<=0||!Number.isFinite(perWidth)||perWidth<=0)return null
  let twice=0
  const seen=new Set()
  for(let i=0;i<points.length;i++){
    const p=points[i]
    if(!validMapPoint(p))return null
    const key=p.x+','+p.y
    if(seen.has(key))return null
    seen.add(key)
    if(i>=2)twice+=cross(points[0],points[i-1],p)
  }
  const area=Math.abs(twice)/2*aspect*perWidth*perWidth
  return Number.isFinite(area)&&area>0?area:null
}

function intersects(a,b,c,d){
  if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)||
     Math.max(a.y,b.y)<Math.min(c.y,d.y)||Math.max(c.y,d.y)<Math.min(a.y,b.y))return false
  return Math.sign(cross(a,b,c))*Math.sign(cross(a,b,d))<=0&&
    Math.sign(cross(c,d,a))*Math.sign(cross(c,d,b))<=0
}

// Sprawdzamy przecięcia dopiero przy zamykaniu i zapisie obszaru.
// Niedozwolone jest również zetknięcie niesąsiadujących krawędzi.
export function validRegion(points){
  if(regionArea(points,1)===null)return false
  const n=points.length
  for(let i=0;i<n-2;i++){
    for(let j=i+2;j<n;j++){
      if(i===0&&j===n-1)continue
      if(intersects(points[i],points[i+1],points[j],points[(j+1)%n]))return false
    }
  }
  return true
}
