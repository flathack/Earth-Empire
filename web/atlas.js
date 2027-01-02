// Inspection view. The Rust kernel owns heights, shoreline and every spawn.
import {landscapes,mapSizes,defaultMapSize} from './map-labels.js'
import {kernel as k} from './kernel.js'
// Reveal only once dependencies including the WASM kernel are ready.
document.documentElement.hidden=false
const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search)
const en=query.get('lang')==='en'
const t=(de,english)=>en?english:de
document.documentElement.lang=en?'en':'de'
$('language').textContent=t('EN','DE')
$('heading').textContent=t('Kartenatlas','Map atlas')
$('launch').textContent=t('Lobby mit dieser Karte öffnen','Create lobby with this map')
$('back').textContent=t('Zurück zum Spiel','Back to game')
$('roll').textContent=t('Neuer Startwert','New seed')
$('land').textContent=t('Landschaft','Terrain')
$('area').textContent=t('Größe','Size')
$('players').textContent=t('Spieler','Players')
$('number').textContent=t('Startwert','Seed')
const form=document.querySelector('form'),fields=form.elements
const types=landscapes[document.documentElement.lang]
const sizes=mapSizes[document.documentElement.lang]
const climate=t(['Gemäßigt','Winter','Wüste','Dschungel'],['Temperate','Winter','Desert','Jungle'])
const labels=t('Stein|Eisen|Gold|Bäume|Städte|Kasernen|Bürger|Soldaten|Beeren|Wild|Fisch',
  'Stone|Iron|Gold|Trees|Towns|Barracks|Citizens|Soldiers|Berries|Deer|Fish').split('|')
const colors=['#dad6c7','#cc8051','#ffcf49','#174129','#fff8de',null,null,null,'#a73742','#68361b','#6ef5ff']
for(const [field,values,offset] of [['kind',types,0],['size',sizes,0],['seats',[1,2,3,4,5,6,7,8],1]]){
  values.forEach((value,i)=>fields[field].add(new Option(value,i+offset)))
}
for(const [key,fallback] of Object.entries({kind:1,size:defaultMapSize,seats:4,seed:42})){
  const input=fields[key]
  input.value=query.get(key)??fallback
  if(!input.value||!input.validity.valid)input.value=fallback
}
const canvas=$('map'),ctx=canvas.getContext('2d'),n=canvas.width
let width=0,objects=[]
// Hillshade from central differences of the actual simulation surface.
function relief(zone){
  const h=new Float32Array(n*n),image=ctx.createImageData(n,n)
  const scale=width/n
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)h[j*n+i]=k.terrain_height((i+.5-n/2)*scale,(j+.5-n/2)*scale)
  const grass=[[98,119,76],[170,186,188],[189,149,94]][zone]
  const rock=[[182,168,132],[247,246,236],[229,200,147]][zone]
  for(let p=0;p<h.length;p++){
    const y=h[p],col=p%n
    const dx=((col<n-1?h[p+1]:y)-(col?h[p-1]:y))/(2*scale)
    const dz=((h[p+n]??y)-(h[p-n]??y))/(2*scale)
    const light=(.65+dx*.42+dz*.58)/Math.sqrt(1+dx*dx+dz*dz)
    const shade=.55+.65*light
    const grain=((Math.imul(p^p>>>8,0x45d9f3b)>>>24)/255-.5)*8
    for(let i=0;i<3;i++){
      let color
      if(y<=0){
        const depth=Math.sqrt(Math.min(1,-y/6))
        color=[96,162,165][i]*(1-depth)+[17,54,76][i]*depth
      }else{
        const level=Math.min(1,y/12)
        const sand=Math.max(0,1-y/.55)
        color=(grass[i]*(1-level)+rock[i]*level)*(1-sand)+[230,211,162][i]*sand
      }
      image.data[p*4+i]=color*(y<=0?.93+.07*light:shade)+grain
    }
    image.data[p*4+3]=255
  }
  ctx.putImageData(image,0,0)
}
const harbor=$('harbor')
$('harbor-label').textContent=t('Hafenvorschlag','Suggested dock')
let reliefMap
function markHarbor(){
  ctx.drawImage(reliefMap,0,0)
  $('proposal').textContent=''
  if(!harbor.value)return
  const ptr=k.terrain_harbor(Number(harbor.value)-1,true)
  if(!ptr){
    $('proposal').textContent=t('Kein Vorschlag gefunden','No suggestion found')
    return
  }
  const [x,z,,,a,b]=new Float64Array(k.memory.buffer,ptr,6)
  const pixel=v=>n*(.5+v/width)
  ctx.save()
  function ring(u,v,r,color){
    ctx.beginPath()
    ctx.arc(pixel(u),pixel(v),r,0,Math.PI*2)
    ctx.lineWidth=7
    ctx.strokeStyle='#102029'
    ctx.stroke()
    ctx.lineWidth=3
    ctx.strokeStyle=color
    ctx.stroke()
  }
  ring(a,b,10,'#6ef5ff')
  ring(x,z,17,'#ffdb8d')
  ctx.restore()
  $('proposal').textContent=t('Hafen','Dock')+' · x '+x.toFixed(2)+'  z '+z.toFixed(2)+' m · '+t('Fisch','Fish')+' '+Math.hypot(a-x,b-z).toFixed(1)+' m '+t('Luftlinie','direct')
}
harbor.onchange=markHarbor
function resetHarbor(seats,water){
  $('harbor-panel').hidden=!water
  $('proposal').textContent=''
  const selected=Number(harbor.value)
  harbor.replaceChildren(new Option(t('Aus','Off'),''))
  reliefMap=null
  if(!water)return
  for(let i=1;i<=seats;i++)harbor.add(new Option(t('Platz ','Seat ')+i,i))
  reliefMap=document.createElement('canvas')
  reliefMap.width=reliefMap.height=n
  reliefMap.getContext('2d').drawImage(canvas,0,0)
  if(selected&&selected<=seats){
    harbor.value=String(selected)
    markHarbor()
  }
}
// Use town coordinates from the match generator, including the offset
// between large foundations. The numbered seats are in generator order.
function showSpacing(rows){
  const towns=[]
  let distance=Infinity,pair
  for(let i=0;i<rows.length;i+=3){
    if(rows[i]!==4)continue
    const x=rows[i+1],z=rows[i+2]
    for(const [j,town] of towns.entries()){
      const d=Math.hypot(x-town.x,z-town.z)
      if(d<distance){
        distance=d
        pair=[j+1,towns.length+1]
      }
    }
    towns.push({x,z})
  }
  const output=$('spacing')
  output.hidden=!pair
  output.textContent=pair?t('Kürzester Startabstand','Closest starts')+' · '+pair.join(' ↔ ')+
    ' · '+Math.round(distance)+t(' m Luftlinie',' m straight line'):''
}
function render(){
  if(!form.checkValidity()){$('launch').hidden=true;$('spacing').hidden=true;return}
  const [kind,size,seats,seed]=['kind','size','seats','seed'].map(key=>Number(fields[key].value))
  width=k.terrain_open_revision(kind,size,seats,seed,k.terrain_version_for(size))
  if(!width)throw Error('Invalid terrain')
  $('note').textContent=seats<2?t('Ein Startplatz dient der Vorschau. Für eine Partie mindestens zwei Spieler wählen.','One starting location is for previews. Select at least two players to launch a match.'):
    t('Die Lobby übernimmt Landschaft, Größe, Spielerzahl und Startwert.','The lobby uses this terrain, map size, player count and seed.')
  $('launch').hidden=seats<2
  $('launch').href='/?'+new URLSearchParams({
    room:'Atlas-'+crypto.getRandomValues(new Uint32Array(2)).join('-'),count:seats,lobby:1,
    mapType:'generated',mapShape:'rectangle',terrainKind:kind,mapSize:size,seed,lang:document.documentElement.lang
  })
  const zone=k.terrain_climate()
  relief(zone)
  const length=k.terrain_rows(true)
  const rows=new Float64Array(k.memory.buffer,k.terrain_ptr(),length)
  showSpacing(rows)
  const counts=labels.map(()=>0)
  objects=[]
  for(let i=0;i<rows.length;i+=3){
    const id=rows[i],x=n*(.5+rows[i+1]/width),y=n*(.5+rows[i+2]/width)
    counts[id]++
    if(colors[id])objects.push({id,x,y,seat:counts[id]})
  }
  // Paint towns last and pick them first. Keep relief visible even with
  // tens of thousands of resource markers in a 900-pixel preview.
  objects.sort((a,b)=>Number(a.id===4)-Number(b.id===4))
  const dense=width>=2048
  for(const {id,x,y,seat} of objects){
    const town=id===4
    ctx.beginPath()
    const radius=town?15:dense?(id===3?1.1:id<=2?1.6:3):Math.max(3,Math.min(6,n*.8/width))
    ctx.arc(x,y,radius,0,2*Math.PI)
    ctx.fillStyle=colors[id]
    ctx.fill()
    if(!dense||town||id>3){
      ctx.lineWidth=town?3:1
      ctx.strokeStyle='#101b1ec9'
      ctx.stroke()
    }
    if(town){
      ctx.font='bold 20px system-ui'
      ctx.fillStyle='#101b1e'
      ctx.textAlign='center'
      ctx.fillText(seat,x,y+7)
    }
  }
  resetHarbor(seats,counts[10]>0)
  $('legend').replaceChildren()
  colors.forEach((color,id)=>{
    if(!color)return
    const li=document.createElement('li'),text=document.createElement('span'),count=document.createElement('b'),dot=document.createElement('i')
    dot.style.background=color
    text.append(dot,labels[id])
    count.textContent=counts[id]
    li.append(text,count)
    $('legend').append(li)
  })
  $('summary').textContent=types[kind]+' · '+width+' × '+width+' m · '+climate[zone]
  canvas.setAttribute('aria-label',$('summary').textContent)
  $('position').textContent=''
  const params=new URLSearchParams(new FormData(form))
  params.set('atlas','1')
  if(en)params.set('lang','en')
  history.replaceState(null,'','?'+params)
  $('globe').textContent=t('Planeten erkunden →','Explore planets →')
  $('globe').href='/planet.html?'+params
  params.set('lang',en?'de':'en')
  $('language').href='?'+params
}
form.onchange=render
form.onsubmit=e=>{e.preventDefault();render()}
$("roll").onclick=e=>{
  e.preventDefault()
  fields.seed.value=crypto.getRandomValues(new Uint32Array(1))[0]
  render()
}
canvas.onpointermove=e=>{
  const box=canvas.getBoundingClientRect()
  const u=(e.clientX-box.left)/box.width,v=(e.clientY-box.top)/box.height
  const x=(u-.5)*width,z=(v-.5)*width
  const hit=objects.findLast(o=>Math.hypot(o.x-u*n,o.y-v*n)<(o.id===4?15:width>=2048?3:7))
  $('position').textContent=(hit?labels[hit.id]+' · ':'')+'x '+x.toFixed(1)+'  z '+z.toFixed(1)+'  h '+k.terrain_height(x,z).toFixed(1)+' m'
}
canvas.onpointerleave=()=>{$('position').textContent=''}
render()
