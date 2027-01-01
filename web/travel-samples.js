import {kernel as k} from './kernel.js'

// No scene objects or WebGL context here. Transfer a fixed-size patch and
// release the worker's typed arrays as soon as the renderer receives them.
export function sample({id,radius,seed,n,up,forward,right,shift}){
  const count=(n+1)**2
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3)
  const zones=new Float32Array(count*2),uv=new Float32Array(count*2)
  const axis=i=>Math.sign(i)*(Math.abs(i)*.75+Math.max(0,Math.abs(i)-46)**2*.38)
  const base=k.globe_height(id,radius,seed,...up)
  for(let i=0;i<count;i++){
    const x=axis(i%(n+1)-n/2),z=axis(Math.floor(i/(n+1))-n/2)
    const d=Math.hypot(x,z),a=d/radius,s=d?Math.sin(a)/d:0,c=Math.cos(a)
    const nx=up[0]*c+(right[0]*x+forward[0]*z)*s
    const ny=up[1]*c+(right[1]*x+forward[1]*z)*s
    const nz=up[2]*c+(right[2]*x+forward[2]*z)*s
    const h=k.globe_height(id,radius,seed,nx,ny,nz)
    positions.set([x,(radius+h)*c-radius-base,z],i*3)
    const t=.9+.07*Math.sin(nx*radius*.73)+.08*Math.sin(nz*radius*.29)
    colors.set(h<=0?[.035,.15,.19]:h<1?[.45,.39,.24]:[.27*t,.25*t,.087*t],i*3)
    zones.set([-2,h],i*2)
    uv.set([x+shift[0],z+shift[1]],i*2)
  }
  return {position:positions,color:colors,terrainZone:zones,uv}
}
if(typeof document==='undefined'&&typeof self!=='undefined'){
  self.onmessage=({data})=>{
    const mesh=sample(data)
    self.postMessage({mesh,serial:data.serial},Object.values(mesh).map(a=>a.buffer))
  }
}
