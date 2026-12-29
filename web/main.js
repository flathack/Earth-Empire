import {t} from './language.js'
import {view} from './view.js'
const $=id=>document.getElementById(id)
const canvas=$('world'),lobby=$('lobby')
const params=new URLSearchParams(location.search)
const solo=params.has('solo')
const room=params.get('room')||(solo?'Allein':'Flusswacht'),count=solo?2:Number(params.get('count')||2)
$('room').textContent=room+' ▾'
lobby.querySelector('[name=room]').value=room
lobby.querySelector('[name=count]').value=count
$('room').onclick=()=>lobby.showModal()
$('solo').onclick=()=>{
  const url=new URL(location.href)
  url.searchParams.set('room','Solo-'+Date.now().toString(36))
  url.searchParams.set('solo','1')
  location.assign(url)
}
$('cancel').onclick=()=>lobby.close()
let timer
function notice(msg,delay=3000){
  clearTimeout(timer)
  $('notice').textContent=t(msg);$('notice').hidden=!msg
  if(delay)timer=setTimeout(()=>notice('',0),delay)
}
let graphicsLost=false
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  graphicsLost=true
  $('lost').hidden=false
  $('actions').inert=true
  $('box').hidden=true
})
canvas.addEventListener('webglcontextrestored',()=>{
  graphicsLost=false
  $('lost').hidden=true
  $('actions').inert=false
})
$('reload').onclick=()=>{
  const url=new URL(location.href)
  url.searchParams.set('lite','1')
  location.assign(url)
}
const scene=await view(canvas,$('map')).catch(error=>{notice('3D-Ansicht konnte nicht starten. WebGL 2 prüfen.',0);throw error})
const names={villager:'Bürger',soldier:'Speerträger',town:'Stadtzentrum',barracks:'Kaserne',tree:'Baum',berries:'Beeren',gold:'Gold',iron:'Eisen',stone:'Stein',food:'Nahrung',wood:'Holz',advance:'Bronzezeit',research:'Handaxt'}
for(const key of Object.keys(names))names[key]=t(names[key])
const errors={target:'Ziel außer Sicht',ownership:'Eigene Einheit wählen',population:'Bevölkerungsgrenze erreicht',queue:'Warteschlange voll',occupied:'Bauplatz belegt',resources:'Rohstoffe fehlen',prerequisite:'Zwei fertige Kasernen erforderlich',position:'Ziel nicht erreichbar',villager:'Bitte nur Bürger auswählen',queued:'Bereits in Auftrag gegeben',unit:'Zuerst eine Einheit wählen'}
let game,player,ws,seq=0,ids=[],building=false,previous='',start,focused=false
function send(type,extra={}){
  if(graphicsLost)return
  if(ws.readyState!==1)return notice('Warte auf Verbindung')
  ws.send(JSON.stringify({type:'command',seq:++seq,cmd:{type,ids,...extra}}))
}
function refresh(){
  const p=game.players[player]
  const units=game.entities.filter(e=>ids.includes(e.id))
  ids=units.map(e=>e.id)
  scene.sync(game,ids)
  const e=units[0],job=e?.queue?.[0]
  $('age').textContent=t(p.epoch===3?'Kupferzeit':'Bronzezeit')
  const stock=['food','wood','stone','gold','iron'].map(k=>'<span><small>'+names[k]+'</small>'+p[k]+'</span>').join('')
  if(stock!==$('stock').innerHTML)$('stock').innerHTML=stock
  $('name').textContent=units.length>1?units.length+' '+t('ausgewählt'):names[e?.type]||t('Flusswacht')
  $('info').textContent=!e?t('Einheiten anklicken oder Auswahlrahmen ziehen'):(e.owner<0?t('Vorrat')+' ':'♥ ')+e.hp+' / '+e.maxHp+
    (e.buildLeft?' · '+t('Bau')+' '+Math.ceil(e.buildLeft/10)+' s':job?' · '+names[job.kind]+' '+Math.ceil(job.left/10)+' s × '+e.queue.length:'')
  const signature=[...ids,!!e?.buildLeft,p.researched,p.epoch].join('/')
  if(signature===previous)return
  previous=signature
  const actions=$('actions');actions.replaceChildren()
  function action(label,fn){
    const button=document.createElement('button')
    button.textContent=label.split(' ').map(t).join(' ');button.onclick=fn;actions.append(button)
  }
  if(e?.owner!==player||e.buildLeft)return
  if(e.type==='villager')action('Kaserne · 225 Holz',()=>{building=true;notice('Bauplatz anklicken · Esc zum Abbrechen',0)})
  if(e.type==='barracks')action('Speerträger · 30 Nahrung + 30 Eisen',()=>send('train',{kind:'soldier'}))
  if(e.type==='town'){
    action('Bürger · 50 Nahrung',()=>send('train',{kind:'villager'}))
    if(!p.researched)action('Handaxt · 100 Nahrung + 100 Holz',()=>send('research'))
    if(p.epoch===3)action('Bronzezeit',()=>send('advance'))
  }
}
function connect(){
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')
  const key='earth:'+room
  let joined=false
  ws.onopen=()=>ws.send(JSON.stringify({type:'join',room,count,solo,token:localStorage.getItem(key)}))
  ws.onmessage=event=>{
    const m=JSON.parse(event.data)
    if(m.type==='error')return notice(errors[m.message]||m.message,joined?3000:0)
    if(m.type==='welcome'){
      joined=true;player=m.player;localStorage.setItem(key,m.token);notice('')
    }
    if(m.type!=='state')return
    game=m.game
    if(!focused){
      const base=game.entities.find(e=>e.owner===player&&e.type==='town')
      if(base){ids=[base.id];scene.center.set(base.x+2,0,base.z*.78)}
      focused=true
    }
    $('status').textContent=solo?t('Einzelspieler · gegen Computer'):t('Spieler')+' '+(player+1)+' · '+m.online.length+'/'+game.players.length+' online'
    refresh()
    if(game.winner!=null)notice(game.winner===player?'Sieg':'Niederlage',0)
  }
  ws.onclose=e=>{
    if(e.code===4001)return notice('Spielplatz in einem anderen Fenster geöffnet',0)
    notice('Verbindung wird wiederhergestellt …',0)
    setTimeout(connect,1500)
  }
}
connect()
const groups=new Map()
const box=$('box')
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
  if(!game||graphicsLost)return
  canvas.setPointerCapture(e.pointerId)
  start=[e.clientX,e.clientY]
}
canvas.onpointermove=e=>{
  if(!start||e.buttons!==1)return
  const [x,y]=start
  box.hidden=false
  Object.assign(box.style,{left:Math.min(x,e.clientX)+'px',top:Math.min(y,e.clientY)+'px',width:Math.abs(e.clientX-x)+'px',height:Math.abs(e.clientY-y)+'px'})
}
canvas.onpointercancel=()=>{start=null;box.hidden=true}
canvas.onpointerup=e=>{
  if(!start||graphicsLost)return
  const [u,v]=start,x=e.clientX,y=e.clientY
  start=null;box.hidden=true
  const hit=scene.pick(x,y),target=game.entities.find(t=>t.id===hit.id)
  if(building){
    building=false;notice('')
    if(e.button===0)send('build',{kind:'barracks',x:hit.x,z:hit.z})
  }else if(e.button===2&&ids.length){
    const type=!target||target.remembered?'move':target.owner<0?'gather':target.owner!==player?'attack':target.buildLeft?'build':'move'
    scene.confirm(hit,type)
    send(type,{target:type==='move'?undefined:hit.id,x:hit.x,z:hit.z})
  }else{
    ids=Math.hypot(u-x,v-y)>5?scene.rectangle(u,v,x,y,player):target?[target.id]:[]
    refresh()
  }
}
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){building=false;notice('')}
  if(lobby.open||!game)return
  if(e.code.startsWith('Digit')){
    const slot=e.code.slice(-1)
    if(e.ctrlKey) {
      e.preventDefault()
      groups.set(slot,game.entities.filter(u=>ids.includes(u.id)&&u.owner===player).map(u=>u.id))
    }else if(groups.has(slot)){
      ids=groups.get(slot);refresh()
    }
  }
  if(e.code==='Space'){
    e.preventDefault()
    const base=game.entities.find(t=>t.owner===player&&t.type==='town')
    if(base){scene.center.set(base.x,0,base.z);ids=[base.id];refresh()}
  }
})
