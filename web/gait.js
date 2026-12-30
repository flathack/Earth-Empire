import {Quaternion,Vector3} from 'three'
import {kernel} from './kernel.js'

// Rig dimensions in metres. The ankle is the origin of the boot mesh.
const thigh=.435,calf=.38,sole=.075,heel=-.085,toe=.185
const stride=1.36,stance=.56,tau=2*Math.PI
const xAxis=new Vector3(1,0,0),zAxis=new Vector3(0,0,1)
const rotation=new Quaternion(),soleRotation=new Quaternion()
const motion=new WeakMap()
const smooth=t=>t*t*(3-2*t)

// Integrate rendered distance, not server snapshots. Models animated in
// place for previews can still complete a stride without a moving root.
function cycle(node,e,ms,moving){
  const {x,z}=node.position
  let state=motion.get(node)
  if(!state){
    state={x,z,time:ms,phase:(e.id??0)*.61803398875,walking:false,travelled:false}
    motion.set(node,state)
  }
  if(moving){
    const distance=Math.hypot(x-state.x,z-state.z)
    if(distance>0)state.travelled=true
    const elapsed=state.walking&&!state.travelled?Math.max(0,ms-state.time):0
    state.phase=(state.phase+distance/(stride*node.scale.z)+elapsed/960)%1
  }else state.travelled=false
  state.walking=moving
  state.x=x;state.z=z;state.time=ms
  return state.phase%1
}

function step(point,t){
  let anchor=stride*(stance/2-t),pitch=0,lift=0,pivot=toe
  if(t<.09){
    pitch=-.21*smooth(1-t/.09)
    pivot=heel
  }else if(t>stance){
    const swing=(t-stance)/(1-stance)
    // Keep the ground-relative velocity continuous at lift-off and landing.
    anchor+=stride*smooth(swing)
    lift=.135*Math.sin(Math.PI*swing)**2
    pitch=.43-.64*smooth(swing)
    // Transfer the pivot in the air so the ankle does not hitch at zero pitch.
    pivot=toe+(heel-toe)*smooth(swing)
  }else if(t>.4)pitch=.43*smooth((t-.4)/(stance-.4))
  // Roll around the contacting edge rather than rotating through the floor.
  point.anchor=anchor
  point.pitch=pitch
  point.y=lift+sole*Math.cos(pitch)+pivot*Math.sin(pitch)
  point.z=anchor+pivot*(1-Math.cos(pitch))+sole*Math.sin(pitch)
}

// Read the rendered terrain in the actor's local frame. Keep the node
// origin, selection and simulation coordinates independent of foot IK.
function sample(frame,x,z){
  const y=frame.ground(frame.x+frame.c*x+frame.s*z,frame.z-frame.s*x+frame.c*z)
  return Number.isFinite(y)?(y-frame.y)/frame.scale:0
}

const halfWidth=.05
function align(frame,point,foot){
  const {x,anchor}=point
  if(frame.changed||foot.x!==x||foot.z!==anchor){
    const rear=sample(frame,x,anchor+heel),front=sample(frame,x,anchor+toe)
    const left=sample(frame,x-halfWidth,anchor),right=sample(frame,x+halfWidth,anchor)
    const slope=-kernel.mount_incline(front-rear,toe-heel)
    const bank=kernel.mount_incline((right-left)*Math.cos(slope),2*halfWidth)
    // First tilt the sole along travel, then fit the lateral gradient in
    // that tilted frame. Heel strike and toe-off rotate about the local X.
    foot.tilt.setFromAxisAngle(xAxis,slope).multiply(rotation.setFromAxisAngle(zAxis,bank))
    const rise=Math.tan(slope)
    foot.base=Math.max(rear+heel*rise,front+toe*rise,(left+right)*.5)
    foot.x=x
    foot.z=anchor
  }
  // Rotate around the stationary floor anchor, never the ankle. A fixed
  // world-space stance then stays fixed while the leg rolls over the shoe.
  const offset=ankle.set(0,point.y,point.z-anchor).applyQuaternion(foot.tilt)
  point.x+=offset.x
  point.y=foot.base+offset.y
  point.z=anchor+offset.z
  point.tilt=foot.tilt
}

const ankle=new Vector3()
function terrainFrame(node,ground){
  const state=motion.get(node)
  const frame=state.frame??={feet:[{tilt:new Quaternion()},{tilt:new Quaternion()}]}
  const {x,y,z}=node.position,yaw=node.rotation.y,scale=node.scale.y
  frame.changed=frame.x!==x||frame.y!==y||frame.z!==z||frame.yaw!==yaw||
    frame.scale!==scale||frame.ground!==ground
  if(frame.changed){
    frame.x=x;frame.y=y;frame.z=z
    frame.ground=ground;frame.yaw=yaw;frame.scale=scale
    frame.c=Math.cos(yaw)*scale
    frame.s=Math.sin(yaw)*scale
  }
  return frame
}

function solve(leg,point,hipX,hipY,hipZ){
  const shin=leg.children[0],boot=shin.children[0]
  const dx=point.x-hipX,dy=hipY-point.y,dz=point.z-hipZ
  const roll=Math.atan2(dx,dy)
  const cosine=(dx*dx+dy*dy+dz*dz-thigh*thigh-calf*calf)/(2*thigh*calf)
  const knee=Math.acos(Math.max(-1,Math.min(1,cosine)))
  const hip=Math.atan2(-dz,Math.hypot(dx,dy))-Math.atan2(calf*Math.sin(knee),thigh+calf*cosine)
  leg.position.set(hipX,hipY,hipZ)
  leg.rotation.set(hip,0,roll,'ZXY')
  shin.rotation.x=knee
  // Cancel both joints before applying the world-relative boot pitch.
  if(boot){
    // Object3D synchronizes Euler angles on every quaternion mutation.
    // Compose in the same order and publish just the final orientation.
    soleRotation.setFromAxisAngle(xAxis,-hip-knee)
      .multiply(rotation.setFromAxisAngle(zAxis,-roll))
    if(point.tilt)soleRotation.multiply(point.tilt)
    soleRotation.multiply(rotation.setFromAxisAngle(xAxis,point.pitch))
    boot.quaternion.copy(soleRotation)
  }
}

const feet=[{},{}]
// A brief turn, a hold, then a slower return to the forward gaze.
function glance(seconds){
  if(seconds<0||seconds>2.6)return 0
  if(seconds<.55)return smooth(seconds/.55)
  return seconds<1.7?1:smooth((2.6-seconds)/.9)
}

export function gait(node,e,ms,moving,pose,ground){
  const t=cycle(node,e,ms,moving),phase=t*tau-Math.PI/2
  const frame=ground&&terrainFrame(node,ground)
  const body=node.children[2],order=e.order
  const work=!moving&&!order?.returning&&(order?.type==='gather'||order?.type==='build'||order?.type==='repair')
  const fight=!moving&&(order?.type==='attack'||order?.engage&&order.target)
  const id=e.id??0,seed=(id*.61803398875)%1
  const rest=!moving&&!work&&!fight&&node.userData.shootAngle===undefined
  const breath=rest?Math.sin(ms*(.00143+.00049*seed)+id):Math.sin(ms*.0022+id)
  const sway=moving?Math.sin(tau*(t-.03)):rest?
    Math.sin(ms*(.00068+.00019*seed)+id*2.4):breath
  const time=(ms*.001+seed*17)%(14+4*seed)
  const look=rest?(id%2?1:-1)*(glance(time)-.65*glance(time-7)):0
  if(pose){
    pose.lean=rest?.028-.018*breath:moving?.073+.013*Math.cos(2*phase):0
    pose.relax=rest?.036*breath+.055*sway:0
    pose.look=.33*look
    pose.nod=rest?.024*breath+.096*Math.abs(look):0
  }
  const effort=work?Math.cos(ms*.007):fight?Math.max(0,Math.sin(ms*.00628))**5:0
  const shift=(moving ? .03 : rest ? .038 : .014)*sway
  const forward=(work ? .025 : fight ? .04 : 0)*effort
  let height=.871+.003*breath
  if(rest)height+=.003*breath+.005*sway*sway
  if(moving)height=.842-.027*Math.cos(2*tau*(t-.03))
  else if(work)height=.825-.022*effort
  else if(fight)height=.83-.027*effort
  for(let i=0;i<2;i++){
    const side=i?1:-1,point=feet[i]
    point.x=side*(fight ? .16 : work ? .143 : .098)
    if(moving)step(point,(t+(i?0:.5))%1)
    else{
      point.pitch=0
      point.y=sole
      point.anchor=point.z=-side*(fight ? .174 : work ? .124 : .041)
    }
    if(frame)align(frame,point,frame.feet[i])
    else point.tilt=null
    // Advance the hip on the leading side, opposite the shoulder.
    point.hipZ=moving?-side*.028*Math.sin(phase):forward
  }
  // On coarse meshes the rendered surface can be above the mathematical
  // height used by the root. Let the hips follow that common displacement.
  if(frame)height+=(frame.feet[0].base+frame.feet[1].base)*.5
  for(let i=0;i<2;i++){
    const side=i?1:-1,point=feet[i]
    // Lower the pelvis if a long step would otherwise pull a sole off the floor.
    const span=(point.x-side*.098-shift)**2+(point.z-point.hipZ)**2
    height=Math.min(height,point.y+Math.sqrt(Math.max(0,(thigh+calf-.002)**2-span)))
  }
  for(let i=0;i<2;i++)solve(node.children[i],feet[i],(i?1:-1)*.098+shift,height,feet[i].hipZ)
  body.position.set(shift,height+.07,forward)
  const yaw=moving ? -.09*Math.sin(phase) : fight ? -.13+.12*effort : work ? .066*effort : rest ? .048*sway+.077*look : .018*breath
  const roll=moving?-.033*sway:rest?.029*sway:-.016*sway
  body.rotation.set(body.rotation.x,yaw,roll)
  return phase
}
