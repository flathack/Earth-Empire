import {poseWatch} from './deck-motion.js'
import {kernel} from './kernel.js'
import {deckWatch} from './deck-watch.js'
import {sailFittings} from './sail-fittings.js'
import {steamFittings} from './steam-fittings.js'
import * as T from 'three'
import {finish} from './house.js'
import {person} from './people.js'

const {sin,cos,PI}=Math
const pitch=0x392c25,oak=0x925c37,ash=0xc99c68,brass=0xb9874a,black=0x25282b
const slate=0x64747c,steel=0x9ca8a7,port=0x202c33,rope=0xa39373
const iron=new T.MeshStandardMaterial({roughness:.54,metalness:.46,vertexColors:true,side:T.DoubleSide})
const colours=new T.MeshStandardMaterial({roughness:.76,vertexColors:true,side:T.DoubleSide})
const templates=new Map(),paint=new Map()

// Each surface follows the same waterline section as the details mounted on it.
function surface(cols,rows,point){
  const g=new T.PlaneGeometry(1,1,cols,rows),p=g.attributes.position
  for(let i=0;i<p.count;i++)p.setXYZ(i,...point(p.getX(i)+.5,p.getY(i)+.5))
  g.computeVertexNormals()
  return g
}
function panel(w,material,tint,x,y,z,width,height,depth){
  w.add(new T.BoxGeometry(width,height,depth).translate(x,y,z),tint,material)
}
function hull(w,level,half,beam,deck){
  const steam=level>=8,galley=level<=4
  const sideMaterial=steam?iron:finish('wood')
  const rise=t=>deck+Math.pow(t,6)*(t<0&&galley ? .33 : .12)
  const width=t=>beam*Math.pow(Math.max(.003,1-t*t),t<0&&!galley ? .34 : .78)
  function section(t,u,side){
    const x=width(t)*(.17+.85*sin(u*1.77))
    return [side*x,-.23+u*(rise(t)+.23),t*half*(.91+.09*u)]
  }
  for(const side of [-1,1]){
    for(let i=0;i<8;i++){
      const colour=steam?[0x682f26,0x682f26,black,slate,0x54626b,slate,steel,black]:
        [pitch,0x503225,0x7d492c,oak,pitch,0x975e38,0xc6985e,pitch]
      w.add(surface(24,2,(a,b)=>section(a*2-1,(i+b)/8,side)),colour[i],sideMaterial)
    }
    w.add(surface(24,1,(a,b)=>{
      const [x,y,z]=section(a*2-1,.88+b*.075,side)
      return [x+side*.008,y,z]
    }),0xffffff,colours)
    const points=Array.from({length:25},(_,i)=>new T.Vector3(...section(i/12-1,1,side)))
    w.add(new T.TubeGeometry(new T.CatmullRomCurve3(points),24,.022,5),steam?steel:ash,sideMaterial)
  }
  for(let j=0;j<10;j++)
    w.add(surface(24,1,(a,b)=>{
      const t=2*a-1
      return [width(t)*((j+b)/5-1),rise(t),half*t]
    }),steam?(j%2?slate:0x68777a):(j%2?ash:0xb5804c),sideMaterial)
  return {width,rise}
}

// Billow is greatest at midspan. Narrower head panels leave the yardarms bare.
function mast(w,cloth,z,deck,top,span,tiers,striped){
  w.spar([0,deck,z],[0,top+.14,z],.029,pitch)
  const height=(top-deck-.39)/tiers
  for(let i=0;i<tiers;i++){
    const y=top-height*i,r=span*(1-.19*(tiers-1-i))
    w.spar([-r-.055,y,z],[r+.055,y,z],.019,oak)
    for(let j=0;j<8;j++){
      const dyed=striped?(j===1||j===6):(i===0&&(j===0||j===7))
      const sheet=surface(2,7,(a,t)=>{
        const u=(j+a)/4-1
        return [r*u*(1-.14*t),y-height*(1-t)*(.87+.09*u*u),
          z+.024+sin(t*PI)*r*(.39-.18*u*u)+.009*sin(a*PI)]
      })
      w.add(sheet,dyed?0xffffff:j%2?0xeeddb7:0xd9c699,dyed?colours:cloth)
    }
  }
  for(const side of [-1,1]){
    w.line([0,top,z],[.19*side,top*.62,z-.17],[.4*side,deck,z-.26],.009,rope)
    w.line([span*side,top-height*(tiers-1),z],[.6*side,deck+.48,z+.24],[.42*side,deck,z+.37],.009,rope)
  }
  w.add(surface(5,1,(t,h)=>[.04*sin(6*t),top+.14-.11*h*(1-t*.65),z-.45*t]),0xffffff,colours)
}

function galley(w,moving,cloth,level,shape){
  const {half,deck,width,rise}=shape
  const count=[0,0,8,10,12][level]
  mast(w,cloth,-.22,deck,level===4?2.45:2.08,.88,1,true)
  if(level>2)mast(w,cloth,.89,deck,level===4?1.87:1.55,.59,1,false)
  w.spar([0,.13,half*.74],[0,.057,half+.32],.074,brass,iron)
  w.line([0,deck,-half*.86],[0,1.26,-half-.39],[0,1.08,-half+.23],.051,oak)
  for(const side of [-1,1]){
    w.spar([0,deck,-half*.86],[side*.61,-.04,-half-.11],.03,ash)
    for(let i=0;i<count;i++){
      const t=(i/(count-1)-.5)*1.3,z=t*half,x=side*width(t)
      const blade=[side*1.14,-.034,z-.2]
      moving.spar([x*.78,deck+.056,z],blade,.015,ash)
      moving.add(new T.SphereGeometry(1,6,4).scale(.113,.012,.046).rotateZ(-side*.48).translate(...blade),oak)
      if(i%2===0||level===4){
        w.add(new T.CylinderGeometry(.098,.098,.029,12).rotateZ(PI/2).translate(x,rise(t)+.08,z),brass,iron)
        w.add(new T.CircleGeometry(.076,12).rotateY(side*PI/2).translate(x+.016*side,rise(t)+.08,z),0xffffff,colours)
      }
    }
    if(level>2)w.spar([side*.27,deck,-1.34],[side*.27,deck+.38,-1.34],.02,oak)
  }
  if(level>2)panel(w,cloth,0xcf975f,0,deck+.4,-1.34,.73,.065,.63)
  if(level===4){
    for(const z of [-1.34,-.78])for(const x of [-.26,.26])
      w.spar([x,deck,z],[x,deck+.5,z],.025,oak)
    panel(w,finish('wood'),oak,0,deck+.54,-1.1,.71,.12,.87)
    for(let i=-2;i<=2;i++)panel(w,finish('wood'),ash,i*.14,deck+.66,-.69,.105,.15,.062)
  }
}

function sailFrigate(w,moving,cloth,level,shape){
  const {half,deck,width,rise}=shape
  const tiers=level===5?2:3
  mast(w,cloth,-.14,deck,level===7?3.11:2.83,.93,tiers,false)
  mast(w,cloth,.93,deck,level===5?2.13:2.56,.74,tiers,false)
  mast(w,cloth,-1.19,deck+.24,2.14,.58,level===7?2:1,false)
  w.spar([0,deck,1.32],[0,deck+.54,half+.48],.033,ash)
  w.line([0,2.18,.93],[0,1.59,1.82],[0,deck+.54,half+.48],.012,rope)
  w.add(surface(6,4,(a,b)=>[.11*sin(PI*b)*sin(PI*a),deck+.42+.12*a+(1-a)*b*1.14,1.05+a*(half-.64)]),0xe8d8ba,cloth)
  const height=level===5 ? .55 : level===6 ? .39 : .26
  const timber=finish('wood')
  for(let j=0;j<4;j++){
    const z=-1.24-j*.177
    panel(w,timber,j%2?pitch:oak,0,deck+height*.48,z,width(z/half)*1.83,height,.18)
    panel(w,timber,ash,0,deck+height,z,width(z/half)*1.88,.038,.18)
    for(const side of [-1,1])
      panel(w,iron,port,side*width(z/half)*.93,deck+height*.56,z,.045,.122,.11)
  }
  for(const side of [-1,1]){
    for(let i=0;i<level+1;i++){
      const t=i/level-.48,x=side*width(t),y=rise(t)-.143,z=half*t
      panel(w,timber,black,x,y,z,.041,.107,.115)
      w.spar([x,y,z],[x+side*.126,y+.014,z],.038,black,iron)
    }
    for(let i=0;i<=10;i++){
      const t=i*.125-.625
      w.spar([width(t)*side,deck,t*half],[width(t)*side,deck+.142,t*half],.012,oak)
    }
    w.line([side*width(-.625),deck+.14,-half*.625],[side*width(0)*1.27,deck+.14,0],
      [side*width(.625),deck+.14,half*.625],.015,brass)
  }
  // The aft ensign pivots independently of the pitching hull.
  w.spar([0,deck,-1.76],[0,deck+height+.59,-1.76],.014,ash)
  moving.add(surface(8,3,(a,b)=>[.056*sin(8*a),.23*b-.05*a,-.54*a]),0xffffff,colours)
  return [0,deck+height+.34,-1.76]
}

function destroyer(w,moving,level,shape){
  const {deck,width,half}=shape
  const modern=level===10
  const paint=level===8?0xb7b5a2:modern?0x757f81:steel
  const stacks=level===8?4:modern?1:2
  for(let i=0;i<stacks;i++){
    const z=.23-(i+.55)*1.21/stacks,r=modern ? .19 : level===8 ? .106 : .135
    w.spar([0,deck,z],[0,deck+.71,z-.12],r,slate,iron)
    w.spar([0,deck+.68,z-.11],[0,deck+.91,z-.15],r,black,iron)
    w.spar([0,deck+.59,z-.1],[0,deck+.7,z-.12],r+.01,0xffffff,colours)
  }
  for(const s of [-1,1]){
    for(let i=0;i<13;i++){
      const t=(i-6)*.118,x=s*width(t)
      w.add(new T.CircleGeometry(.033,8).rotateY(s*PI/2).translate(x*1.04,deck-.087,t*half),port,iron)
      w.spar([x,deck,t*half],[x,deck+.089,t*half],.009,paint,iron)
      if(i<12)w.spar([x,deck+.089,t*half],[s*width(t+.118),deck+.089,(t+.118)*half],.006,steel,iron)
    }
    if(!modern)w.add(new T.SphereGeometry(1,10,5).scale(.094,.071,.32).translate(s*.32,deck+.114,-.35),ash)
    else for(let j=0;j<4;j++)w.add(new T.BoxGeometry(.115,.16,.28).rotateX(-.46).translate(s*.2,deck+.18,-1.23+j*.122),slate,iron)
  }
  // Bridge, dark continuous glazing and a rangefinder on a tripod mast.
  const bridge=(y,sx,sy,sz,tint)=>panel(w,iron,tint,0,deck+y,.59,sx,sy,sz)
  bridge(.18,.65,.36,.83,paint)
  bridge(.44,.49,.19,.53,paint)
  bridge(.55,.74,.075,.42,slate)
  bridge(.63,.59,.131,.36,port)
  bridge(.716,.66,.054,.4,paint)
  for(const s of [-1,1]){
    for(let j=0;j<3;j++)bridgeStrut(s,j)
    w.spar([s*.22,deck+.73,.47],[0,deck+1.23,.39],.017,slate,iron)
  }
  function bridgeStrut(side,j){
    panel(w,iron,paint,side*(.04+j*.118),deck+.63,.77,.022,.13,.017)
  }
  w.spar([0,deck+.73,.47],[0,deck+1.52,.38],.022,paint,iron)
  w.spar([-.46,deck+1.03,.41],[.46,deck+1.03,.41],.012,paint,iron)
  if(level>8){
    panel(w,iron,slate,0,deck+1.22,.39,.45,.17,.041)
    for(let i=-2;i<=2;i++)panel(w,iron,steel,i*.09,deck+1.22,.412,.016,.17,.012)
  }
  if(modern)w.add(new T.SphereGeometry(.127,12,8).translate(0,deck+1.51,.38),0xe2e1cd,iron)
  else w.line([0,deck+1.5,.38],[0,deck+1.02,-.59],[0,deck+.15,-1.86],.008,rope)
  function turret(kit,sign,y,z){
    kit.add(new T.CylinderGeometry(.13,.21,.203,10).translate(0,y+.105,z),paint,iron)
    for(const x of level===8?[0]:[-.054,.054])
      kit.spar([x,y+.14,z],[x,y+.188,z+.46*sign],.025,black,iron)
  }
  turret(moving,1,0,0)
  turret(w,-1,deck,-1.53)
  if(level===9)turret(w,-1,deck,-1.03)
  return [0,deck,1.38]
}

function build(level,workshop,cloth){
  const w=workshop(),moving=workshop()
  const half=[0,0,1.78,1.88,2,2.02,2.13,2.21,2.23,2.36,2.47][level]
  const beam=level<=4 ? .48 : level<=7 ? .63 : .45
  const deck=level<=4 ? .26 : level<=7 ? .5 : .355
  const shape={half,deck,...hull(w,level,half,beam,deck)}
  const construct=level<=4?galley:level<=7?sailFrigate:destroyer
  const pivot=level>=8?construct(w,moving,level,shape):construct(w,moving,cloth,level,shape)
  const rig=w.finishBatch(),gear=moving.finishBatch()
  rig.name='frigate-'+level
  rig.userData.frigateLevel=level
  gear.name=level<=4?'oars':level<=7?'ensign':'fore-gun'
  if(pivot)gear.position.set(...pivot)
  rig.add(gear)
  if(level>=5){
    const kit=workshop()
    const furnish=level>=8?steamFittings:sailFittings
    furnish(kit,level,shape,iron)
    const fittings=kit.finishBatch()
    fittings.name='deck-fittings'
    fittings.add(deckWatch(workshop,level,shape))
    fittings.visible=false
    rig.add(fittings)
  }
  return rig
}

export function frigate(level,team,workshop,cloth){
  if(!templates.has(level))templates.set(level,build(level,workshop,cloth))
  const rig=templates.get(level).clone(),root=new T.Group()
  if(!paint.has(team)){
    const mat=colours.clone()
    mat.color.set(team)
    paint.set(team,mat)
  }
  rig.traverse(m=>{if(m.material===colours)m.material=paint.get(team)})
  root.add(rig)
  if(level<=4){
    const crew=person(true,team,1,'sling','slinger',level+2)
    crew.scale.setScalar(.52)
    crew.position.set(0,.26,.45)
    rig.add(crew)
    root.userData.rider=crew
  }
  return root
}

export function frigatePose(rig,e,t,distance,lite,visualTick){
  const level=rig.userData.frigateLevel
  if(level>=5){
    const tier=kernel.frigate_detail(distance,lite,rig.userData.deckTier??0)
    if(tier!==rig.userData.deckTier){
      rig.userData.deckTier=tier
      rig.getObjectByName('deck-fittings').visible=tier>0
      rig.getObjectByName('deck-watch').visible=tier===2
    }
    if(tier===2)poseWatch(rig,t,visualTick)
  }
  if(level<=4){
    const oars=rig.getObjectByName('oars')
    const rate=e.order?.type==='move'?4.2:1.55
    oars.position.set(0,.028*cos(t*rate),.099*sin(t*rate))
  }else if(level<=7){
    rig.getObjectByName('ensign').rotation.y=.25*sin(3*t)+.19*sin(4.7*t)
  }else{
    rig.getObjectByName('fore-gun').rotation.y=e.order?.type==='attack'?0:.29*sin(.83*t)
  }
}
