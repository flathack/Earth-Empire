import {epochs} from './epochs.js'
import {language,localized,say} from './locale.js'
import {paintRelief} from './globe-relief.js'
import {planetRadii} from './planet-sessions.js'
import {checkGlobe,checkRows,clearance,freshGlobe,loadGlobe,place,problem,saveGlobe,starts,vector} from './globe-scenario.js'

const $=id=>document.getElementById(id)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const add=(a,b,k)=>a.map((v,i)=>v+b[i]*k)
const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n)}

// First tool code of each entry. Owned entries add the seat.
const kinds={start:0,tree:2,berries:3,stone:4,gold:5,iron:6,house:7,barracks:9,granary:11,town:13}
const owned=new Set(['start','house','barracks','granary','town'])
const kindOf=tool=>Object.keys(kinds).findLast(name=>kinds[name]<=tool)
const sideOf=tool=>owned.has(kindOf(tool))?tool-kinds[kindOf(tool)]:-1
const colors=['#7cdeff','#ff9178']
const deposits={tree:'#86bc85',gold:'#ffd034',iron:'#d98452',stone:'#bec5cb',berries:'#ed76a2'}
const title=name=>({
  start:say('Startplatz','Starting position'),tree:say('Baum','Tree'),berries:say('Beeren','Berries'),
  stone:say('Stein','Stone'),gold:'Gold',iron:say('Eisen','Iron'),house:say('Wohnhaus','House'),
  barracks:say('Kaserne','Barracks'),granary:say('Kornspeicher','Granary'),town:say('Stadtzentrum','Town centre')
})[name]
const sides=()=>[say('Eigener Platz','Your seat'),say('Computer','Computer')]

export function globeEditor(note){
  const canvas=$('planet'),g=canvas.getContext('2d'),form=$('globe-fields')
  const layers={fine:document.createElement('canvas'),coarse:document.createElement('canvas')}
  layers.fine.width=layers.fine.height=360
  layers.coarse.width=layers.coarse.height=120
  let draft,dirty=false,frame={right:[1,0,0],up:[0,1,0],out:[0,0,1]},zoom=1,moving=null,hover=null
  let surface,painted,settle,queued=false

  function aim(out,up=frame.up){
    out=unit(out)
    let north=add(up,out,-dot(up,out))
    // Looking straight along the old up axis leaves no direction. Use the old
    // viewing direction instead, so the picture stays defined at the poles.
    if(Math.hypot(...north)<1e-6)north=add(frame.out,out,-dot(frame.out,out))
    north=unit(north)
    frame={out,up:north,right:cross(north,out)}
  }
  function project(row){
    const p=vector(row),half=canvas.width/2
    return {x:half+half*dot(p,frame.right)/zoom,y:half-half*dot(p,frame.up)/zoom,front:dot(p,frame.out)>0}
  }
  function pick(x,y){
    const half=canvas.width/2,a=(x-half)/half*zoom,b=(half-y)/half*zoom,d=1-a*a-b*b
    return d<=0?null:unit(add(add(add([0,0,0],frame.right,a),frame.up,b),frame.out,Math.sqrt(d)))
  }
  function cursor(event){
    const box=canvas.getBoundingClientRect()
    return [(event.clientX-box.left)*canvas.width/box.width,(event.clientY-box.top)*canvas.height/box.height]
  }
  // Coarse relief while the view moves, full detail once it rests.
  function paint(level){
    surface=layers[level]
    paintRelief(surface,draft.seed,draft.radius,frame,zoom)
    painted=level
  }
  function draw(){
    queued=false
    if($('globe-map').hidden)return
    g.clearRect(0,0,canvas.width,canvas.height)
    g.drawImage(surface,0,0,canvas.width,canvas.height)
    g.textAlign='center'
    draft.rows.forEach((row,i)=>{
      const {x,y,front}=project(row)
      if(!front||x<-200||y<-200||x>canvas.width+200||y>canvas.height+200)return
      const kind=kindOf(row[0]),side=sideOf(row[0]),color=side<0?deposits[kind]:colors[side]
      const size=clearance(row[0])/draft.radius/zoom*canvas.width/2
      if(size>6){
        g.beginPath();g.arc(x,y,size,0,Math.PI*2)
        g.fillStyle=color+'40';g.fill();g.lineWidth=2;g.strokeStyle=color;g.stroke()
      }
      g.beginPath();g.arc(x,y,i<2?11:8,0,Math.PI*2)
      g.fillStyle=color;g.fill();g.lineWidth=i===moving?4:2;g.strokeStyle=i===moving?'#fff3c9':'#0c271f';g.stroke()
      g.font='bold 12px system-ui';g.fillStyle='#10231c'
      g.fillText(i<2?'★':i-1,x,y+4)
    })
    if(hover){
      const tool=moving===null?chosen():draft.rows[moving][0]
      g.beginPath();g.arc(...hover,Math.max(5,clearance(tool)/draft.radius/zoom*canvas.width/2),0,Math.PI*2)
      g.setLineDash([5,4]);g.lineWidth=2;g.strokeStyle='#ffe5af';g.stroke();g.setLineDash([])
    }
    const width=2*zoom*draft.radius
    canvas.dataset.metres=width
    $('globe-width').textContent=say('Bildbreite ','View width ')+(width<1000?Math.round(width)+' m':(width/1000).toFixed(1)+' km')
  }
  function redraw(){
    if(!queued){queued=true;requestAnimationFrame(draw)}
  }
  function moved(){
    if($('globe-map').hidden)return
    paint('coarse')
    redraw()
    clearTimeout(settle)
    settle=setTimeout(()=>{paint('fine');redraw()},140)
  }
  function scale(factor){
    zoom=Math.max(40/draft.radius,Math.min(1,zoom*factor))
    moved()
  }
  function show(row,metres){
    aim(vector(row),[0,1,0])
    if(metres)zoom=Math.min(1,metres/2/draft.radius)
    moved()
  }
  const chosen=()=>kinds[$('globe-tool').value]+(owned.has($('globe-tool').value)?Number($('globe-side').value):0)
  function edited(text){
    dirty=true
    note(text??say('Ungespeichert','Unsaved'))
    redraw()
  }
  // Every change is checked by the same Rust function that opens the match.
  function apply(rows,text){
    const code=rows.length>66?4:checkRows(draft.radius,draft.seed,rows)
    if(code){
      note(code===4?say('Höchstens 64 Objekte je Planet.','At most 64 objects per planet.'):problem(code),true)
      return false
    }
    draft.rows=rows
    edited(text)
    render()
    return true
  }
  function put(up){
    const rows=draft.rows.slice()
    const tool=moving===null?chosen():rows[moving][0]
    const index=moving??(tool<2?tool:rows.length)
    rows[index]=place(tool,up)
    if(apply(rows,title(kindOf(tool))+say(' gesetzt · Ungespeichert',' placed · Unsaved')))moving=null
    render()
  }

  const node=(tag,parent,text)=>{
    const n=document.createElement(tag)
    if(text!==undefined)n.textContent=text
    parent.append(n)
    return n
  }
  const row=parent=>{const n=node('div',parent);n.className='row';return n}
  const button=(parent,text,action)=>{const n=node('button',parent,text);n.type='button';n.onclick=action;return n}
  function field(parent,text,name,value,change,choices){
    const n=node(choices?'select':'input',node('label',parent,text))
    n.name=name
    if(choices)for(const [id,label] of choices)n.add(new Option(label,id))
    else if(typeof value==='number'){n.type='number';n.step='any'}
    n.value=value
    n.onchange=()=>change(n)
    return n
  }
  // A different body makes old positions meaningless. Keep the draft on refusal.
  function planet(values){
    const objects=draft.rows.length>2
    if(objects&&!confirm(say('Ein anderer Planet entfernt alle gesetzten Objekte. Fortfahren?','A different planet removes all placed objects. Continue?')))return render()
    const next={...draft,...values},rows=starts(next.radius,next.seed)
    if(!rows){
      render()
      return note(say('Dieser Startwert bietet keine zwei trockenen Startplätze.','This seed has no two dry starting positions.'),true)
    }
    draft={...next,rows}
    moving=null
    zoom=1
    edited()
    render()
    show(draft.rows[0])
  }
  function render(){
    if(!draft)return
    const tool=$('globe-tool').value||'house',side=$('globe-side').value||'0'
    $('globe-tool').replaceChildren(...Object.keys(kinds).map(name=>new Option(title(name),name)))
    $('globe-tool').value=tool
    $('globe-side').replaceChildren(...sides().map((name,i)=>new Option(name,i)))
    $('globe-side').value=side
    $('globe-side-label').hidden=!owned.has(tool)
    for(const [id,text] of Object.entries({'globe-whole':say('Ganzer Planet','Whole planet'),'globe-north':say('Norden oben','North up'),
      'globe-own':say('Eigener Platz','Your seat'),'globe-rival':say('Computer','Computer')}))$(id).textContent=text
    $('globe-in').ariaLabel=$('globe-in').title=say('Vergrößern','Zoom in')
    $('globe-out').ariaLabel=$('globe-out').title=say('Verkleinern','Zoom out')
    canvas.setAttribute('aria-label',say('Kugelplanet mit Startplätzen und Objekten','Globe with starting positions and objects'))
    $('globe-help').textContent=say('Ziehen dreht den Planeten, das Mausrad vergrößert. Ein Klick setzt das gewählte Objekt. Mit Tastatur: Pfeiltasten, + und −, Eingabe setzt in der Bildmitte.',
      'Drag to rotate, scroll to zoom. Click to place the selected object. Keyboard: arrow keys, + and −, Enter places at the centre.')
    form.replaceChildren()
    field(form,say('Name','Name'),'globe-title',draft.title,n=>{draft.title=n.value;edited()}).maxLength=80
    const last=draft.profile==='EE'?14:15
    const ages=(from,to)=>Array.from({length:to-from+1},(_,i)=>[from+i,from+i+' · '+epochs[from+i][language]])
    const age=row(form)
    field(age,say('Profil','Profile'),'globe-profile',draft.profile,n=>{
      draft.profile=n.value
      if(n.value==='EE')draft.endEpoch=Math.min(14,draft.endEpoch)
      edited();render()
    },[['AoC',say('Erweiterung · I–XV','Expansion · I–XV')],['EE',say('Grundspiel · I–XIV','Base game · I–XIV')]])
    field(age,say('Startepoche','Starting epoch'),'globe-epoch',draft.epoch,n=>{
      draft.epoch=Number(n.value)
      draft.endEpoch=Math.max(draft.epoch,draft.endEpoch)
      edited();render()
    },ages(3,14))
    field(age,say('Endepoche','Final epoch'),'globe-end',draft.endEpoch,n=>{draft.endEpoch=Number(n.value);edited()},ages(draft.epoch,last))
    const body=row(form)
    field(body,say('Planetenradius','Planet radius'),'globe-radius',draft.radius,n=>planet({radius:Number(n.value)}),planetRadii.map(r=>[r,r.toLocaleString(language)+' m']))
    const seed=field(body,say('Startwert','Seed'),'globe-seed',draft.seed,n=>{
      if(n.value!==''&&n.checkValidity())planet({seed:n.valueAsNumber})
      else n.value=draft.seed
    })
    Object.assign(seed,{min:0,max:4294967295,step:1})
    button(body,say('Neuer Startwert','New seed'),()=>planet({seed:crypto.getRandomValues(new Uint32Array(1))[0]}))
    field(form,say('Vorräte','Supplies'),'globe-stock',draft.stock,n=>{draft.stock=n.value;edited()},
      [['river',say('Standard','Standard')],['deathmatch',say('Hoher Vorrat','High resources')]])
    node('h2',form,say('Startplätze und Objekte','Starting positions and objects'))
    draft.rows.forEach((item,i)=>{
      const [tool,lon,lat]=item,card=node('article',form),head=row(card)
      const owner=sideOf(tool)
      card.dataset.tool=tool
      node('b',head,(i<2?'★ ':i-1+' · ')+title(kindOf(tool))+(owner<0?'':' · '+sides()[owner]))
      button(head,say('Anzeigen','Show'),()=>show(item,180))
      button(head,moving===i?say('Abbrechen','Cancel'):say('Versetzen','Move'),()=>{
        moving=moving===i?null:i
        if(moving!==null)note(say('Neue Position auf dem Planeten anklicken.','Click the new position on the planet.'))
        render();redraw()
      }).ariaPressed=String(moving===i)
      if(i>1)button(head,say('Entfernen','Remove'),()=>{
        moving=null
        apply(draft.rows.filter((_,n)=>n!==i))
      })
      const line=row(card)
      const coordinate=(text,name,n,index,max)=>{
        const input=field(line,text,name,n/1e6,input=>{
          const next=item.slice()
          next[index]=Math.round(input.valueAsNumber*1e6)
          if(input.value===''||!input.checkValidity()||!apply(draft.rows.with(i,next)))input.value=n/1e6
          else show(next)
        })
        Object.assign(input,{min:-max,max})
      }
      coordinate(say('Länge in °','Longitude in °'),'globe-lon',lon,1,180)
      coordinate(say('Breite in °','Latitude in °'),'globe-lat',lat,2,90)
    })
  }

  let drag=null
  canvas.onpointerdown=event=>{
    if(event.button)return
    canvas.setPointerCapture(event.pointerId)
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,far:false}
  }
  canvas.onpointermove=event=>{
    hover=cursor(event)
    if(drag?.id===event.pointerId){
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y
      if(drag.far||Math.hypot(dx,dy)>4){
        const step=2*zoom/canvas.getBoundingClientRect().width
        aim(add(add(frame.out,frame.right,-dx*step),frame.up,dy*step))
        Object.assign(drag,{x:event.clientX,y:event.clientY,far:true})
        return moved()
      }
    }
    const up=pick(...hover)
    if(!up)hover=null
    const at=up&&place(0,up)
    $('globe-coords').textContent=at?(at[2]/1e6).toFixed(4)+'° / '+(at[1]/1e6).toFixed(4)+'°':'–'
    redraw()
  }
  canvas.onpointerup=event=>{
    if(drag?.id!==event.pointerId)return
    const {far}=drag
    drag=null
    const up=!far&&pick(...cursor(event))
    if(up)put(up)
  }
  canvas.onpointercancel=()=>{drag=null}
  canvas.onpointerleave=()=>{hover=null;redraw()}
  canvas.onwheel=event=>{
    event.preventDefault()
    if(event.deltaY)scale(event.deltaY>0?1.35:1/1.35)
  }
  canvas.onkeydown=event=>{
    const pan={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[event.key]
    if(pan){
      aim(add(add(frame.out,frame.right,pan[0]*zoom*.15),frame.up,pan[1]*zoom*.15))
      moved()
    }else if(event.key==='+')scale(1/1.35)
    else if(event.key==='-')scale(1.35)
    else if(event.key==='Enter')put(frame.out)
    else if(event.key==='Escape'&&moving!==null){moving=null;render();redraw()}
    else return
    event.preventDefault()
  }
  $('globe-in').onclick=()=>scale(1/1.6)
  $('globe-out').onclick=()=>scale(1.6)
  $('globe-whole').onclick=()=>{zoom=1;moved()}
  $('globe-north').onclick=()=>{aim(frame.out,[0,1,0]);moved()}
  $('globe-own').onclick=()=>show(draft.rows[0],180)
  $('globe-rival').onclick=()=>show(draft.rows[1],180)
  $('globe-tool').onchange=()=>{moving=null;render();redraw()}
  $('globe-side').onchange=redraw

  function load(next,unsaved=false){
    draft=structuredClone(next)
    dirty=unsaved
    moving=null
    zoom=1
    render()
    aim(vector(draft.rows[0]),[0,1,0])
    moved()
  }
  return {
    load,render,
    get dirty(){return dirty},
    open(){
      if(!draft){
        try{
          const saved=loadGlobe()
          load(saved??freshGlobe())
          note(saved?say('Gespeicherter Kugelplanet geöffnet.','Saved globe opened.'):
            say('Setze Gebäude und Rohstoffe auf den Planeten. Spielen speichert den Entwurf.','Place buildings and resources on the planet. Play saves the draft.'))
        }catch{
          load(freshGlobe())
          note(say('Gespeicherter Kugelplanet ungültig. Neuer Entwurf geöffnet.','Saved globe invalid. Opened a new draft.'),true)
        }
      }else{moved();note(dirty?say('Ungespeichert','Unsaved'):say('Gespeichert','Saved'))}
    },
    fresh(){
      load(freshGlobe(crypto.getRandomValues(new Uint32Array(1))[0]),true)
      note(say('Neuer Planet. Speichern oder Spielen ersetzt den lokalen Entwurf.','New planet. Saving or playing replaces the local draft.'))
      form.querySelector('input').select()
    },
    save(){saveGlobe(draft);dirty=false},
    data:()=>checkGlobe(draft),
    play(){
      saveGlobe(draft)
      dirty=false
      const query=new URLSearchParams({scenario:1,seed:draft.seed,radius:draft.radius,profile:draft.profile,
        startEpoch:draft.epoch,endEpoch:draft.endEpoch,stock:draft.stock})
      location.assign(localized('/planet.html?'+query+'#solo'))
    }
  }
}
