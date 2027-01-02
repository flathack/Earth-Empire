// Pick the first visible surface on the near side of a ridge. Terrain and
// commands use continuous world coordinates independent of mesh resolution.
export function surfaceHit(ray,point,half,height,ceiling=20){
  let near=0,far=Infinity
  for(const axis of ['x','z']){
    const o=ray.origin[axis],d=ray.direction[axis]
    if(Math.abs(d)<1e-10){
      if(Math.abs(o)>half)return null
      continue
    }
    const a=(-half-o)/d,b=(half-o)/d
    near=Math.max(near,Math.min(a,b))
    far=Math.min(far,Math.max(a,b))
  }
  if(ray.direction.y>=0)return null
  far=Math.min(far,-ray.origin.y/ray.direction.y)
  if(near>far)return null
  const gap=t=>{
    ray.at(t,point)
    return point.y-height(point.x,point.z)
  }
  const entering=gap(near)
  if(Math.abs(entering)<1e-8)return point
  if(entering<0)return null
  // Only sample the part of the ray that can intersect the relief.
  near=Math.max(near,(ceiling-ray.origin.y)/ray.direction.y)
  while(near<far){
    // No rock wall rises more than five metres per metre.
    let end=Math.min(far,near+(ceiling>20?Math.max(.4,.17*gap(near)):.4))
    if(gap(end)<=1e-8){
      for(let i=0;i<16;i++){
        const mid=(near+end)/2
        if(gap(mid)>0)near=mid
        else end=mid
      }
      return ray.at(end,point)
    }
    near=end
  }
  return null
}

// Keep highland ridges below the line from the camera to the selected point.
export function hillPitch(center,distance,s,c,base,height){
  let pitch=base
  for(let d=.5;d<=distance*Math.cos(pitch);d+=.5){
    const y=height(center.x+d*s,center.z+d*c)-center.y
    pitch=Math.max(pitch,Math.atan2(y+Math.min(.6,d*.2),d))
  }
  return Math.min(pitch,1.48)
}

export function reliefChart(size,width,height,climate){
  const chart=document.createElement('canvas')
  chart.width=chart.height=size
  const ctx=chart.getContext('2d'),image=ctx.createImageData(size,size)
  const land=[[100,116,69],[186,200,201],[195,160,103],[62,104,48]][climate]
  const sea=[51,105,127]
  const step=width/size
  for(let i=0;i<size*size;i++){
    const x=(i%size+.5)*step-width/2,z=(Math.floor(i/size)+.5)*step-width/2
    const h=height(x,z)
    const light=h<0?.95+h*.07:1+h*.015+.35*Math.tanh((h-height(x-step,z-step))/step)
    const colour=h<0?sea:land
    for(let k=0;k<3;k++)image.data[4*i+k]=colour[k]*light
    image.data[4*i+3]=255
  }
  ctx.putImageData(image,0,0)
  return chart
}
