import * as T from 'three'
import {kernel} from './kernel.js'

// Sample the actual grid sent to the GPU, including the stretched outer
// cells. The x and z axes use the same increasing sequence of coordinates.
export function gridHeight(position,n){
  const axis=Float32Array.from({length:n+1},(_,i)=>position.getX(i))
  const step=axis[n/2+1]-axis[n/2]
  function cell(x){
    let i=Math.max(0,Math.min(n-1,Math.floor(x/step)+n/2))
    while(i>0&&x<axis[i])i--
    while(i<n-1&&x>axis[i+1])i++
    return i
  }
  return (x,z)=>{
    const i=cell(x),j=cell(z),k=i+j*(n+1)
    const u=T.MathUtils.clamp((x-axis[i])/(axis[i+1]-axis[i]),0,1)
    const v=T.MathUtils.clamp((z-axis[j])/(axis[j+1]-axis[j]),0,1)
    return kernel.ground_triangle(u,v,position.getY(k),position.getY(k+1),
      position.getY(k+n+1),position.getY(k+n+2))
  }
}

// Work in the actor's yaw frame. The root, selection ring and server
// position stay untouched. Wheel contacts establish the chariot axle.
export function mountSupport(mount){
  const {legs,wheels}=mount.userData
  const animal=legs[0].group.parent,cart=wheels.length>0
  const scale=animal.scale.y
  const lateral=cart?Math.abs(wheels[0].position.x):Math.abs(legs[0].group.position.x)*scale
  const extent=Math.abs(legs[0].group.position.z)*scale
  const rear=cart?wheels[0].position.z:-extent
  const front=cart?animal.position.z+extent:extent
  const point=new T.Vector3(),up=new T.Vector3()
  let x,y,z,c,s,ground,base=0
  function at(u,v){
    return ground(x+c*u+s*v,z-s*u+c*v)-y
  }
  function residual(u,v){
    point.set(u,0,v).applyQuaternion(mount.quaternion)
    return at(point.x,point.z)-point.y
  }
  function align(node,height){
    ground=height
    if(!ground){
      mount.quaternion.identity()
      base=0
      return
    }
    x=node.position.x
    y=node.position.y
    z=node.position.z
    c=Math.cos(node.rotation.y)
    s=Math.sin(node.rotation.y)
    const left=at(-lateral,rear),right=at(lateral,rear)
    const a=at(-lateral,front),b=at(lateral,front)
    const pitch=-kernel.mount_incline((a+b-left-right)/2,front-rear)
    const across=cart?right-left:(right-left+b-a)/2
    const bank=kernel.mount_incline(across*Math.cos(pitch),2*lateral)
    mount.rotation.set(pitch,0,bank)
    up.set(0,1,0).applyQuaternion(mount.quaternion)
    base=(residual(-lateral,rear)+residual(lateral,rear))/2
    if(!cart)base=base/2+(residual(-lateral,front)+residual(lateral,front))/4
  }
  function support(leg,travel){
    if(!ground)return 0
    const hip=leg.group.position
    const gap=residual(hip.x*scale,animal.position.z+(hip.z+travel+.03)*scale)-base
    // A correction along the tilted local axis moves the sole sideways.
    // Re-sample at that point before finalising the knee extension.
    const delta=kernel.hoof_adjustment(gap,scale*up.y,leg.len*2)
    const surface=at(point.x+up.x*delta*scale,point.z+up.z*delta*scale)
    return kernel.hoof_adjustment(surface-point.y-base,scale*up.y,leg.len*2)
  }
  function seatRider(rider,seat,bob){
    mount.position.set(0,bob,0).applyQuaternion(mount.quaternion)
    mount.position.y+=base
    rider.position.set(0,seat.y,seat.z).applyQuaternion(mount.quaternion).add(mount.position)
    rider.quaternion.copy(mount.quaternion)
  }
  return {align,support,seatRider}
}
