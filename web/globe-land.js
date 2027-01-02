import * as T from 'three'
import {kernel} from './kernel.js'
import {ambientLife} from './flocks.js'
import {globeKit} from './landscape.js'
import {globeMountains} from './globe-mountains.js'
import {climateAt,ICE} from './planet-climate.js'
import {sightline} from './globe-surface.js'
import {valleyCover} from './valley-cover.js'
import {coastChart} from './globe-sea.js'
import {shoreLife} from './shore-life.js'

// Keep an effect inside the area the player currently sees, or let solid
// things fade into the dark like the ground below them.
export function sighted(material,uniforms,limit=0){
  if(material.userData.sighted)return material
  material.userData.sighted=true
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-sighted'+limit
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    shader.uniforms.vision=uniforms.vision
    shader.uniforms.viewport=uniforms.viewport
    shader.fragmentShader='uniform sampler2D vision; uniform vec2 viewport;\n'+(limit?'':sightline)+shader.fragmentShader
      .replace(limit?'void main() {':'#include <opaque_fragment>',limit?
        `void main() {\n  if(texture2D(vision,gl_FragCoord.xy/viewport).r<${limit})discard;`:
        '#include <opaque_fragment>\n  if(texture2D(vision,gl_FragCoord.xy/viewport).r<.02)discard;\n  gl_FragColor.rgb=throughSight(gl_FragColor.rgb,0.,0.);')
  }
  return material
}

// Six charts in metres, one per face of a cube around the planet.
export function chartOf(up){
  const size=up.map(Math.abs),i=size.indexOf(Math.max(...size)),sign=Math.sign(up[i])
  return {face:2*i+(sign<0),x:Math.atan(up[(i+1)%3]/size[i]),z:Math.atan(-sign*up[(i+2)%3]/size[i])}
}
export function chartPoint(face,x,z){
  const i=face>>1,sign=face&1?-1:1,up=[0,0,0]
  up[i]=sign
  up[(i+1)%3]=Math.tan(x)
  up[(i+2)%3]=-sign*Math.tan(z)
  const length=Math.hypot(...up)
  return up.map(v=>v/length)
}

// Plants, mountains and animals around the observed part of a planet. All
// of it is decoration. Wood only comes from trees of the simulation.
export function globeLand({sphere,camera,uniforms,wear,software}){
  const clock=uniforms.elapsed,kit=globeKit(clock,wear)
  const peaks=globeMountains(sphere,uniforms,sighted,kit.grain,clock,software)
  const coast=coastChart(uniforms)
  const greens=new T.Group(),sky=new T.Group(),waters=new T.Group(),covers=new Map()
  sphere.add(greens,sky,waters)
  let body,radius=1,seed=0,face=-1,life,trees=[],sites=[],signature='',listed='',active,charted,shores
  const eye=new T.Vector3(),centre=new T.Vector3(),point=new T.Vector3(),spot=new T.Vector3()
  const east=new T.Vector3(),south=new T.Vector3(),frame=new T.Matrix4(),anchor=new T.Vector3()
  const level=(x,z)=>kernel.globe_height(body,radius,seed,...chartPoint(face,x/radius,z/radius))
  function place(x,z){
    const up=point.fromArray(chartPoint(face,x/radius,z/radius)),i=face>>1
    east.set(0,0,0).setComponent((i+1)%3,1).addScaledVector(up,-up.getComponent((i+1)%3)).normalize()
    south.crossVectors(east,up)
    return frame.makeBasis(east,up,south).setPosition(up.clone().multiplyScalar(radius))
  }
  function closed(x,z,wild){
    const at=point.fromArray(chartPoint(face,x/radius,z/radius))
    if(peaks.closed(at,1))return true
    // Plants stay off the sand. Shingle only keeps its outer edge clear.
    const shore=!wild&&coast.read(at)
    if(shore&&shore[1]<(shore[2]>.37?7.5+2.5*shore[3]:2.2))return true
    for(const site of sites)if(site.up.distanceToSquared(at)<site.reach)return true
    return false
  }
  // The same mean edge of the pack ice as in the shader of the sea.
  const frozen=()=>{
    const line=uniforms.snowLines.value
    return Math.abs(centre.y)>.65*((centre.y<0?line.y:line.x)+.05)+.35*ICE+.03
  }
  // Coast data at chart metres, for the plants and animals of the shore.
  const beach=(x,z)=>{
    const at=coast.read(spot.fromArray(chartPoint(face,x/radius,z/radius)))
    return at&&!(at[0]>0&&closed(x,z,true))?at:null
  }
  function clear(){
    for(const mesh of shores?.meshes??[])mesh.dispose()
    shores=null
    waters.clear()
    for(const cover of covers.values())for(const mesh of cover.groups)mesh.dispose()
    covers.clear()
    greens.clear()
    active=null
    signature=listed=''
    for(const mesh of life?.meshes??[])mesh.dispose()
    sky.clear()
    life=null
  }
  function load(id,nextRadius,nextSeed,lively){
    if(body===id&&radius===nextRadius&&seed===nextSeed){peaks.load(id,radius,seed,lively);return}
    clear()
    body=id;radius=nextRadius;seed=nextSeed;face=-1
    greens.scale.setScalar(1/radius)
    waters.scale.setScalar(1/radius)
    peaks.load(id,radius,seed,lively)
  }
  // Buildings, trees and other contacts on the observed body.
  function sync(rows){
    const near=rows.filter(row=>row.kind!=='Villager'&&row.kind!=='Soldier')
    const key=near.map(row=>row.id).join()
    if(key===listed)return
    listed=key
    sites=near.filter(row=>row.kind!=='Tree').map(row=>({up:new T.Vector3(...row.up),reach:((row.owner==null?2.4:row.kind==='Farm'?6:8.5)/radius)**2}))
    trees=near.filter(row=>row.kind==='Tree')
    signature=''
  }
  function cover(climate){
    if(!covers.has(climate)){
      const group=new T.Group()
      const refresh=valleyCover(group,{width:Infinity,climate,region:new T.Vector2(1e6,0),vivid:true,place,closed,level},()=>0,seed, kit)
      for(const mesh of refresh.groups)sighted(mesh.material,uniforms)
      greens.add(group)
      covers.set(climate,Object.assign(refresh,{group}))
    }
    return covers.get(climate)
  }
  // `metres` is the width of the view on the ground.
  function update(metres){
    if(body===undefined)return
    eye.copy(camera.position).applyQuaternion(sphere.quaternion.clone().invert())
    peaks.update(eye,metres)
    if(metres<720&&!software)coast.update(centre.set(0,0,1).applyQuaternion(sphere.quaternion.clone().invert()),body,radius,seed,(x,y,z)=>kernel.globe_height(body,radius,seed,x,y,z))
    const close=metres<260&&body!==1&&!software
    greens.visible=sky.visible=waters.visible=close
    if(!close)return
    // The camera looks at the point in front of it, not straight down.
    centre.set(0,0,1).applyQuaternion(sphere.quaternion.clone().invert())
    const chart=chartOf(centre.toArray()),climate=climateAt(centre.toArray(),seed+body)
    if(charted!==coast.version){charted=coast.version;signature='';shores?.replant()}
    if(chart.face!==face){face=chart.face;signature='';shores?.replant()}
    const next=cover(climate)
    if(active!==next){
      for(const other of covers.values())other.group.visible=other===next
      active=next
      signature=''
    }
    if(signature!==listed+face){
      signature=listed+face
      next.woods(trees.map(row=>{
        const {face:side,x,z}=chartOf(row.up)
        return side===face?{position:{x:x*radius,z:z*radius},userData:{id:row.id}}:null
      }).filter(Boolean))
    }
    next(spot.set(chart.x*radius,0,chart.z*radius))
    if(coast.version){
      if(!shores){
        shores=shoreLife(waters,{place,read:beach,frozen,climate:()=>climateAt(centre.toArray(),seed+body),seed,clock,kit})
        for(const mesh of shores.meshes)sighted(mesh.material,uniforms,.3)
      }
      shores.update(chart.x*radius,chart.z*radius)
    }
    if(!life||anchor.distanceTo(centre)*radius>260){
      anchor.copy(centre)
      sky.position.copy(anchor)
      sky.quaternion.setFromUnitVectors(point.set(0,1,0),anchor)
      sky.scale.setScalar(1/radius)
      if(!life){
        const depth=(x,z)=>{
          point.set(x/radius,0,z/radius).applyQuaternion(sky.quaternion).add(anchor).normalize()
          return Math.min(0,kernel.globe_height(body,radius,seed,point.x,point.y,point.z))
        }
        life=ambientLife(sky,{climate:()=>climateAt(anchor.toArray(),seed+body),seed,height:depth,width:1e6,clock,dry:false,lite:false,drop:(x,z)=>(x*x+z*z)/(2*radius)})
        for(const mesh of life.meshes)sighted(mesh.material,uniforms,.3)
      }
      life.reset()
    }
    point.copy(centre).sub(anchor).multiplyScalar(radius).applyQuaternion(sky.quaternion.clone().invert())
    life(spot.set(point.x,0,point.z))
  }
  return {load,sync,update,climate:up=>climateAt(up,seed+body)}
}
