import {kernel as k,floatView} from './kernel.js'

const $=id=>document.getElementById(id)

// Sample the same tangent chart as the simulation. The shaded relief is
// informational only, including when a pointer lies between texels.
function relief({id,radius,seed},pose,half){
  const image=document.createElement('canvas'),n=256
  image.width=image.height=n
  const ctx=image.getContext('2d'),prev=new Float64Array(n)
  for(let j=0;j<n;j++){
    let left
    for(let i=0;i<n;i++){
      const x=((i+.5)*2/n-1)*half,z=((j+.5)*2/n-1)*half
      const up=floatView(k.globe_step(id,radius,...pose,Math.atan2(x,z),Math.hypot(x,z)),7)
      const h=k.globe_height(id,radius,seed,...up.slice(0,3))
      const slope=((i?h-left:0)+(j?h-prev[i]:0))*n/(2*half)
      const light=Math.max(12,Math.min(46,27+slope*38))-(h%2<.09?5:0)
      ctx.fillStyle='hsl(146 20% '+light+'%)'
      ctx.fillRect(i,j,1,1)
      prev[i]=left=h
    }
  }
  return image
}

export function openDistrict(config,pose,half,t){
  const {id,radius,seed,seat}=config
  const dialog=$('district'),canvas=$('siteMap'),ctx=canvas.getContext('2d')
  const type=$('structure'),angle=$('angle'),status=$('verdict')
  $('districtTitle').textContent=t('Bauplan · Platz ','Site plan · Seat ')+(seat+1)
  $('districtHelp').textContent=2*half+' × '+2*half+' m · '+t(
    'Klick oder Pfeiltasten und Eingabe zum Bauen. Beim Schließen wird der Plan verworfen.',
    'Click or use arrow keys and Enter to build. Closing discards the plan.')
  $('structureLabel').textContent=t('Gebäude','Building')
  $('angleLabel').textContent=t('Drehung (°)','Rotation (°)')
  $('leave').textContent=t('Schließen','Close')
  type.replaceChildren(new Option(t('Wohnhaus','House'),'0'),new Option(t('Flugplatz','Airfield'),'1'))
  angle.value=0
  canvas.setAttribute('aria-label',$('districtTitle').textContent)
  const codes=t(['Bau möglich','Ungültig','Außerhalb der Fläche','Belegt','Zu steil','Zugang versperrt'],
    ['Clear to build','Invalid','Outside site','Occupied','Too steep','Access blocked'])
  const terrain=relief(config,pose,half),scale=canvas.width/(2*half)
  const objects=[]
  const placed=[]
  let cursor=[0,0],ready=false,pending=null
  function disk(x,z,r,color){
    ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
  }
  function drawPlot({at,yaw,airfield},color){
    ctx.save()
    ctx.translate(...at);ctx.rotate(-yaw)
    const r=airfield?k.airfield_radius():k.housing_radius()
    if(airfield){
      const length=k.runway_dimension(4,0),width=k.runway_dimension(4,1),mid=k.runway_dimension(4,2)
      ctx.fillStyle=color;ctx.fillRect(-length/2,mid-width/2,length,width)
      ctx.setLineDash([3,2]);ctx.strokeStyle='#152a30';ctx.lineWidth=.5
      ctx.beginPath();ctx.moveTo(-length/2,mid);ctx.lineTo(length/2,mid);ctx.stroke()
    }
    disk(0,0,r,color)
    disk(0,-r-1.6,.72,'white')
    ctx.restore()
  }
  function render(){
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
    ctx.drawImage(terrain,-half,-half,2*half,2*half)
    objects.forEach(([x,z,r],i)=>disk(x,z,r,i<2?'#ddd1aa':i<8?'#fbfaf3':i<12?'#edb75c':'#152b24'))
    for(const plot of placed)drawPlot(plot,'#efca82')
    if(!ready||pending)return
    const plot={at:cursor,yaw:angle.valueAsNumber*Math.PI/180,airfield:type.value==='1'}
    const code=k.district_check(...plot.at,plot.yaw,+plot.airfield,0)
    if(Number.isFinite(plot.yaw))drawPlot(plot,code?'#fe806d':'#80ecbe')
    status.textContent=codes[code]+' · '+cursor.map(x=>x.toFixed(2)).join(' / ')+' m · '+t('Gebaut ','Built ')+placed.length
    return code===0?plot:null
  }
  status.textContent=t('Verbinde …','Connecting …')
  dialog.showModal()
  $('leave').onclick=()=>dialog.close()
  if(!k.district_open(id,radius,seed,seat)){status.textContent=codes[1];return}
  for(let i=0;i<24;i++)objects[i]=[0,1,2].map(j=>k.district_object(i,j))
  render()
  const url=new URL('/district',location.href)
  url.protocol=location.protocol==='https:'?'wss:':'ws:'
  const ws=new WebSocket(url)
  const closeSession=()=>ws.close()
  dialog.onclose=closeSession
  ws.onopen=()=>ws.send(JSON.stringify(config))
  ws.onclose=()=>{
    if(dialog.open&&dialog.onclose===closeSession){
      ready=false
      status.textContent=t('Verbindung beendet. Plan neu öffnen.','Disconnected. Reopen the plan.')
    }
  }
  ws.onmessage=({data})=>{
    if(!dialog.open||dialog.onclose!==closeSession)return
    if(!ready&&data==='ready'){ready=true;render();return}
    if(!pending||data!=='0'||k.district_check(...pending.at,pending.yaw,+pending.airfield,1)!==0){
      ready=false;ws.close();return
    }
    placed.push(pending);pending=null;render()
  }
  function submit(){
    const plot=render()
    if(!plot||ws.readyState!==WebSocket.OPEN)return
    pending=plot
    status.textContent=t('Server prüft …','Checking with server …')
    ws.send(JSON.stringify(plot))
  }
  function move(e){
    const rect=canvas.getBoundingClientRect()
    cursor=[(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height].map(v=>(v*2-1)*half)
    render()
  }
  canvas.onpointermove=move
  canvas.onclick=e=>{move(e);submit()}
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(delta){cursor=cursor.map((v,i)=>Math.min(half,Math.max(-half,v+delta[i]*(e.shiftKey ? .1 : 1))));render()}
    else if(e.key==='Enter')submit()
    else return
    e.preventDefault()
  }
  type.onchange=angle.oninput=render
}
