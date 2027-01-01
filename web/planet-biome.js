// The same field drives the district, worker and any rebuilt travel window.
// Integer cells seed decorative plants only. Buildings and paths stay free.
export function hash(x,z,seed){
  let h=Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(seed,2246822519)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/4294967296
}

export function field(x,z,seed){
  const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b)
  return (1-v)*((1-u)*hash(i,j,seed)+u*hash(i+1,j,seed))+
    v*((1-u)*hash(i,j+1,seed)+u*hash(i+1,j+1,seed))
}

export function tint(x,z,h,seed){
  const wet=field(x*.058,z*.058,seed)*.72+field(x*.23,z*.23,seed)*.28
  const t=.76+.39*field(x*1.24,z*1.24,seed)
  const beach=Math.max(0,Math.min(1,1-h*.75))
  return [t*(.13+.21*wet+.16*beach),t*(.18+.13*wet+.07*beach),t*(.052+.051*wet+.09*beach)]
}

export function scatter(cx,cz,step,extent,seed,emit){
  const x0=Math.floor((cx-extent)/step),x1=Math.ceil((cx+extent)/step)
  const z0=Math.floor((cz-extent)/step),z1=Math.ceil((cz+extent)/step)
  for(let i=x0;i<x1;i++)for(let j=z0;j<z1;j++){
    const x=(i+hash(i,j,seed))*step,z=(j+hash(i,j,seed+1))*step
    if((x-cx)**2+(z-cz)**2>extent*extent)continue
    emit(x,z,hash(i,j,seed+2),hash(i,j,seed+3))
  }
}
