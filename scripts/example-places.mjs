// Fikcyjne miejsca i źródła dostępne wyłącznie w demonstracyjnej kampanii.
export function examplePlaces(){
  const places=[
    {id:'dolina',name:'Dolina Trzech Dzwonów',type:'kraina'},
    {id:'graufeld',name:'Graufeld',type:'miasteczko',parent:'dolina',aliases:['Szare Pole']},
    {id:'wieza',name:'Wieża przy brodzie',type:'wieża',parent:'graufeld'},
    {id:'brama',name:'Zachodnia brama',type:'brama miejska',parent:'graufeld'},
    {id:'cmentarz',name:'Cmentarz za murami',type:'cmentarz',parent:'graufeld'},
    {id:'nadbrzeze',name:'Nadbrzeże',type:'dzielnica',parent:'graufeld'},
    {id:'mlyn',name:'Czarny Młyn',type:'młyn',parent:'dolina'},
    {id:'zakole',name:'Trzcinowe Zakole',type:'zakole rzeki',parent:'dolina'},
    {id:'brod',name:'Kamienny Bród',type:'wieś',parent:'dolina'}
  ]
  const sources=[
    {id:'dolina',title:'Szlaki Doliny Trzech Dzwonów',short:'Szlaki Doliny',label:'Przewodnik MG',rank:1},
    {id:'ksiega',title:'Księga zimowych przepraw',short:'Księga przepraw',label:'Kronika miejska',rank:2},
    {id:'dzwony',title:'Dzwony nad Graufeld',short:'Dzwony',label:'Przygoda',rank:3,scenario:true}
  ]
  function topic(id,title,kind,places,src,page,summary,spoiler=false){
    return {id,title,kind,places,summary,spoiler,refs:[{src,page}]}
  }
  const topics=[
    topic('rynek','Graufeld nad zamarzniętą rzeką','miejsce',['graufeld'],'dolina',8,
      'Wozy z solą wjeżdżają od zachodu. Na rynku furmani sprzedają sól na miarki, a przy studni czekają na wieści z drugiego brzegu. Zimą słychać stąd każde uderzenie młota o lód.'),
    topic('przewoznicy','Bractwo Przewoźników','organizacja',['graufeld','nadbrzeze'],'ksiega',11,
      'Na początku wachty przewoźnicy wywołują załogę po imieniu. Gdy ktoś nie odpowiada, jego ławkę posypują solą. Tylko przy miejscu **Josta Krella** sól nigdy nie wysycha.'),
    topic('sygnaly','Trzy dzwony na wieży','lore',['graufeld','wieza'],'dolina',9,
      'Pierwszy głos zwołuje załogę. Drugi zapowiada odbicie od pomostu. Na trzeci strażnicy zamykają obie bramy. Dzieci liczą uderzenia, trzymając dłonie na zimnej cegle.'),
    topic('dlug','Dług grabarza','lore',['graufeld','cmentarz'],'ksiega',27,
      'Na odwrocie weksla Otto Weiss zapisał numery sześciu grobów. Te same cyfry wyryto na kamiennych trumnach pod lodem.',true),
    topic('znak','Wiadomość spod lodu','przygoda',['graufeld','zakole'],'dzwony',14,
      'Jeżeli bohaterowie zostaną przy studni do zmroku, z wiadra może wypaść zamarznięty skrawek papieru. Elsa rozpozna na nim pismo brata.'),
    topic('dolina','Dolina Trzech Dzwonów i trakt solny','miejsce',['dolina'],'dolina',2,
      'Wzdłuż rzeki biegnie trakt solny. Na północnym skraju doliny woźnice wiążą u sań małe dzwonki, żeby we mgle nie zgubić konwoju.'),
    topic('wieza','Wieża przy brodzie','miejsce',['wieza'],'dolina',10,
      'Ceglane schody schodzą pod pomost. Gdy rzeka opada, od strony wody widać żelazną kratę i wielką kłódkę.'),
    topic('straz','Zachodnia brama i komora celna','miejsce',['brama'],'ksiega',3,
      'Lotte Voss porównuje znaki na workach z pieczęciami na listach przewozowych. Pod jej stołem stoi kosz na zerwane plomby.'),
    topic('groby','Cmentarz za murami','miejsce',['cmentarz'],'dolina',12,
      'Od bramy prowadzi tu ścieżka między wierzbami. Na świeżych mogiłach stawia się miseczki soli.'),
    topic('pomost','Nadbrzeże i składy soli','miejsce',['nadbrzeze'],'dolina',11,
      'Do spichlerzy prowadzą drewniane kładki. Po południu pod namiotem przy przystani można kupić gorący bulion.'),
    topic('mlyn','Czarny Młyn nad strumieniem','miejsce',['mlyn'],'dolina',16,
      'Smoliste belki widać już z brodu. Gospodarz pozwala przenocować na strychu każdemu, kto przyniesie drewno na opał.'),
    topic('trzciny','Trzcinowe Zakole','miejsce',['zakole'],'dolina',18,
      'Prąd podmywa lód przy zachodnim brzegu. Łamacze Kry oznaczają bezpieczne przejście czerwonym sznurem.'),
    topic('brod','Kamienny Bród na szlaku solnym','miejsce',['brod'],'dolina',22,
      'Od Graufeld dzieli wieś 48 mil traktu. Rzeka wije się między wzgórzami, więc barki pokonują 56 mil.')
  ]
  return {places,topics,sources}
}
