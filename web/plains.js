// Fixed 100 m board. Keep the stream independent of renderer randomness.
// The saved state is the next draw's input; the seed identifies the layout.
export const plainsVersion=1
const quantize=n=>Math.round(n*1000)/1000

export function plainsLayout(count,seed){
  if(!Number.isInteger(count)||count<1||count>8||
     !Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('plains')
  let state=seed
  function draw(){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return state/4294967296
  }
  const tau=Math.PI*2
  // Mix the high and low bits before picking a starting direction.
  for(let i=0;i<5;i++)draw()
  const turn=draw()*tau
  const radius=32+2*draw()
  const starts=Array.from({length:count},(_,i)=>{
    const a=turn+tau*i/count
    return [quantize(radius*Math.sin(a)),quantize(radius*Math.cos(a))]
  })
  // Each sector gets a mineral outcrop and a small wood beyond the town's
  // initial sight. Generate one cluster, then rotate it for equal access.
  const resources=[]
  const ore=['stone','iron','gold']
  const ring=(r,angle,kind)=>{
    for(let i=0;i<count;i++){
      const a=angle+turn+tau*i/count
      resources.push([kind,quantize(r*Math.sin(a)),quantize(r*Math.cos(a))])
    }
  }
  const shift=Math.floor(draw()*ore.length)
  for(let j=0;j<3;j++){
    const a=(j+.37+.26*draw())*tau/(3*count)
    ring(12+draw()*1.7,a,ore[(j+shift)%3])
  }
  const bend=draw()*.18
  for(let row=0;row<2;row++){
    const width=count>=7?2:3
    for(let j=0;j<width;j++){
      ring(8.7-row*2.35,(j-(width-1)/2)*.34+bend+row*.085,'tree')
    }
  }
  return {starts,resources,generator:{version:plainsVersion,state}}
}

export function radialPosition(x,z,dx,dz){
  const r=Math.hypot(x,z)
  return [quantize(x+(z*dx+x*dz)/r),quantize(z+(z*dz-x*dx)/r)]
}
