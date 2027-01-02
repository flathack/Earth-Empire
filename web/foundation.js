import * as T from 'three'
import {arenaAspect} from './wonders.js'
import {finish} from './house.js'
import {scenery} from './scenery.js'
import {soilApron} from './soil-apron.js'
import {kernel} from './kernel.js'
import {siteYaw,footprint,isShoreBuilding,runwayDimensions} from './construction.js'
import {terrainHeight,worldSize,landing,terrainSegments} from './terrain-rules.js'

// Half-extents include the side racks and the raised porch. Leave room
// for a flight of seven 28 cm steps within the 6 m circular site.
const hallSide=4.32,hallEnd=3.54
// Visual supports only. Keep the simulation's continuous hit and collision
// footprint intact. Local -Z points towards the launch on a generated shore.
export function foundationPlan(settings,type,x,z,extended=false,yaw=0,aviation=3,arena,housing){
  const strip=extended&&runwayDimensions(aviation)
  const dock=isShoreBuilding(type),exit=dock&&landing(settings,x,z)
  const angle=exit?Math.atan2(x-exit.x,z-exit.z):yaw
  const s=Math.sin(angle),c=Math.cos(angle)
  const ground=(u,v)=>terrainHeight(settings,x+c*u+s*v,z-s*u+c*v)
  const radius=footprint({type,owner:0,arena,housing})
  const hall=housing===2
  const side=dock?1.44:hall?hallSide:type==='house'?(housing===1?2.64:1.29):radius
  const back=dock?-2.45:hall?-hallEnd:-side,front=dock?1.8:-back
  // Bound both the continuous surface and the triangles that the camera
  // sees. A triangle cannot rise above its highest vertex. Include the
  // neighbouring grid vertices on each side, even for a diagonal pier.
  const width=worldSize(settings),step=width/terrainSegments(width)
  const pad=step*(Math.abs(s)+Math.abs(c)),extent=extended?Math.hypot(strip.length/2,strip.center+strip.width/2)+2*step:Math.hypot(side,-back)+2*step
  let high=-Infinity,low=Infinity
  function include(y){high=Math.max(high,y);low=Math.min(low,y)}
  for(let i=Math.ceil((x-extent)/step);i*step<=x+extent;i++){
    for(let j=Math.ceil((z-extent)/step);j*step<=z+extent;j++){
      const dx=i*step-x,dz=j*step-z,u=c*dx-s*dz,v=s*dx+c*dz
      if(Math.abs(u)<=side+pad&&v>=back-pad&&v<=front+pad||extended&&Math.abs(u)<=strip.length/2+pad&&Math.abs(v-strip.center)<=strip.width/2+pad)
        include(terrainHeight(settings,i*step,j*step))
    }
  }
  const nx=Math.ceil(side*2/.2),nz=Math.ceil((front-back)/.2)
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++)
    include(ground(side*(2*i/nx-1),back+(front-back)*j/nz))
  if(aviation===4&&extended){
    for(let i=0;i<=strip.length;i++)for(let j=0;j<=strip.width;j++)
      include(ground(i-strip.length/2,strip.center+j-strip.width/2))
  }
  const level=Math.max(dock?.32:0,high+.055)
  return {x,z,side,angle,level,bottom:low-.2,ground}
}

const block=new T.BoxGeometry()
block.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(block.attributes.position.count*3).fill(1),3))
const plinth=new T.CylinderGeometry(1,1,1,32)
plinth.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(plinth.attributes.position.count*3).fill(1),3))
const transform=new T.Object3D(),tint=new T.Color()
export function supports(type,preview,aviation,arena,housing){
  const extended=type==='airfield'&&aviation>=2
  const dock=isShoreBuilding(type)
  const hall=housing===2
  const aspect=type==='colosseum'?arenaAspect:1
  const round=type==='colosseum'||type==='granary'||type==='farm'||type==='university'||type==='temple'||type==='hospital'
  const stone=!preview&&!round&&scenery(dock?'support-dock':type==='house'?'support-house':'support-town')?.values().next().value.levels[1]
  const mesh=stone?new T.InstancedMesh(stone.geometry,stone.material,dock?36:96):
    new T.InstancedMesh(round?plinth:block,preview??finish(dock?'wood':'clay'),dock?36:96)
  mesh.name='ground-support'
  mesh.count=0
  mesh.castShadow=mesh.receiveShadow=!preview
  if(preview)mesh.renderOrder=2
  let apron
  if(!preview&&!dock&&typeof document!=='undefined'){
    apron=soilApron(kernel.terrain_climate())
    mesh.add(apron)
    const dispose=mesh.dispose
    mesh.dispose=()=>{apron.geometry.dispose();return dispose.call(mesh)}
  }
  function beam(x,y,z,w,h,d,color,rx=0,rz=0){
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.set(rx,0,rz)
    transform.updateMatrix()
    if(!preview)mesh.setColorAt(mesh.count,tint.setHex(color))
    mesh.setMatrixAt(mesh.count++,transform.matrix)
  }
  function masonry({side:r,level,bottom,ground}){
    const depth=level-bottom
    if(round){
      // Cylinder scales are radii. Keep every course inside the build circle.
      const rows=Math.min(8,Math.ceil(depth/.33)),h=depth/rows
      for(let i=0;i<rows;i++){
        const radius=r-(i%2?.055:.035)
        beam(0,-(i+.5)*h,0,radius,h,radius*aspect,i%2?0x827766:0x998770)
      }
      beam(0,-.04,0,r,.082,r*aspect,type==='farm'?0x67452e:0x6f5c42)
      return
    }
    const end=hall?hallEnd:r
    beam(0,-depth/2,0,2*r-.07,depth,2*end-.07,0x645949)
    // Offset the joints between courses. One instanced draw per building.
    const rows=Math.min(3,Math.ceil(depth/.33)),h=depth/rows
    const n=Math.min(7,Math.ceil(2*r/.58))
    for(let row=0;row<rows;row++){
      const y=-(row+.5)*h,count=n-row%2
      for(const sign of [-1,1])for(let i=0;i<count;i++){
        const w=2*r/count,a=-r+(i+.5)*w
        const shade=[0x998770,0x827766,0x8c806f,0xa09279][(i+row*3)%4]
        beam(a,y,sign*(end-.04),w-.012,h-.012,.1,shade)
        const d=2*end/count
        beam(sign*(r-.04),y,-end+(i+.5)*d,.1,h-.012,d-.012,shade)
      }
    }
    beam(0,-.04,0,2*r+.04,.082,2*end+.04,0x6f5c42)
    if(hall){
      // A 14 cm threshold steps down onto the slab. Continue from its
      // edge to the terrain, leaving the full double doorway unobstructed.
      const tread=.28,half=1.2
      let steps=0,rise
      do{
        const z=end+steps*tread
        rise=level-Math.min(ground(-half,z),ground(half,z),ground(0,z))
        if(rise<=(steps+1)*.19||steps===7)break
        steps++
      }while(true)
      for(let i=0;i<steps;i++){
        const z=end+tread*(i+.5)
        const base=Math.min(ground(-half,z),ground(half,z),ground(0,z))-.22
        const top=level-rise*(i+1)/(steps+1)
        if(top>base)beam(0,(top+base)/2-level,z,2*half,top-base,tread+.005,0x998770)
      }
    }
    if(type==='house'){
      // A shared stair covers both mirrored doorway variants.
      const large=housing===1,half=large?1.5:.7,tread=large?.26:.18
      const landing=level+(large?.14:0),rise=landing-ground(0,r+(large?1.04:.82))
      const steps=large?Math.min(4,Math.ceil((rise-.03)/.19)-1):Math.min(5,Math.ceil(rise/.19))
      for(let i=0;i<steps;i++){
        const z=r+tread/2+i*tread
        const base=Math.min(ground(-half,z),ground(half,z),ground(0,z))-.22
        const top=Math.max(landing-rise*(i+1)/(steps+1),ground(0,z)+.04)
        if(top<landing&&top>base)beam(0,(top+base)/2-level,z,2*half,top-base,tread+.005,0x998770)
      }
    }
  }
  function timber({level,bottom,ground}){
    const depth=level-bottom
    // Match the existing pier posts, including the stretched outer apron.
    for(const [x,z] of [[1.24,1.21],[1.24,-.58],[1.07,-2.145]]){
      for(const sign of [-1,1])beam(sign*x,-depth/2,z,.165,depth,.165,0x5b412e)
      beam(0,-.12,z,2*x+.23,.18,.17,0x795336)
      const drop=level-Math.max(ground(-x,z),ground(x,z),0)-.36
      if(drop>.6)for(const sign of [-1,1])
        beam(0,-.23-drop/2,z+sign*.085,.12,Math.hypot(2*x,drop),.11,0x805939,0,sign*Math.atan2(2*x,drop))
    }
    // Step down to the dry bank opposite the launch, leaving -Z unobstructed.
    const end=ground(.38,3.35)
    for(let i=0;i<7;i++){
      const z=1.89+.23*i
      const top=Math.max(level+.07+(end-level)*((i+1)/7),ground(-.14,z)+.04,ground(.9,z)+.04)
      beam(.38,top-level-.055,z,1.08,.11,.235,i%2?0xa4764b:0x95623c)
      for(const x of [-.04,.8]){
        const base=Math.min(top-.18,ground(x,z)-.22)
        beam(x,(base+top)/2-level,z,.12,top-base-.02,.13,0x58402e)
      }
    }
  }
  let plan
  mesh.place=(settings,node,point,localPlan)=>{
    const yaw=point.runway?.yaw??siteYaw(point.siteTurn)
    if(!plan||point.x!==plan.x||point.z!==plan.z||!dock&&plan.angle!==yaw){
      plan=localPlan??foundationPlan(settings,type,point.x,point.z,extended,yaw,aviation,arena,housing)
      mesh.count=0
      if(dock)timber(plan)
      else masonry(plan)
      if(extended){
        const depth=plan.level-plan.bottom
        const strip=runwayDimensions(aviation)
        beam(0,-depth/2,strip.center,strip.length-.01,depth,strip.width-.01,0x645e4f)
      }
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
      apron?.fit(plan,hall&&!round?hallEnd:plan.side*aspect,round)
    }
    node.position.y=plan.level
    if(dock)node.rotation.y=plan.angle
  }
  return mesh
}
