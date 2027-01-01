import {Vector3,Quaternion} from 'three'

// Transport the viewing direction along the shortest great circle. Unlike a
// unit's heading or world north this remains continuous across both poles.
export function transport(from,north,to){
  const axis=new Vector3().crossVectors(from,to)
  const length=axis.length(),dot=from.dot(to)
  const result=north.clone()
  // At the exact antipode keep north and flip the horizontal axis.
  if(length>1e-12)result.applyQuaternion(new Quaternion().setFromAxisAngle(
    axis.multiplyScalar(1/length),Math.atan2(length,dot)))
  return result.projectOnPlane(to).normalize()
}

// Azimuthal equidistant chart: radial distance in pixels is the surface
// distance in metres times scale. The opposite point lies on the outer rim.
export function globeChart(centre,north,radius,span){
  const right=north.clone().cross(centre).normalize()
  const scale=600/span
  const rim=Math.PI*radius*scale
  function project(up){
    const p=new Vector3(...up)
    const dx=p.dot(right),dy=p.dot(north),z=p.dot(centre)
    const length=Math.hypot(dx,dy)
    if(length<1e-12)return [300,300-(z<0?rim:0)]
    const k=radius*scale*Math.atan2(length,z)/length
    return [300+dx*k,300-dy*k]
  }
  function unproject(x,y){
    const dx=x-300,dy=300-y
    const length=Math.hypot(dx,dy)
    if(length>rim)return null
    if(length===0)return centre.toArray()
    const theta=length/(scale*radius),k=Math.sin(theta)/length
    return centre.clone().multiplyScalar(Math.cos(theta))
      .addScaledVector(right,dx*k).addScaledVector(north,dy*k).normalize().toArray()
  }
  return {scale,rim,project,unproject}
}
