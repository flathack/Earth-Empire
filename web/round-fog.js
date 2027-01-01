// Display only. The wire mask, saved exploration and targeting stay at 100².
// A radial falloff replaces the four straight sides of a bilinear texel.
const step=8
export const side=100*step
function disc(data,x,y,r,fade,level){
  const outer=r+fade,inner=r-fade
  const right=Math.min(side,Math.ceil(x+outer)),bottom=Math.min(side,Math.ceil(y+outer))
  for(let j=Math.max(0,Math.floor(y-outer));j<bottom;j++){
    const dy=(j+.5-y)**2
    for(let i=Math.max(0,Math.floor(x-outer));i<right;i++){
      const index=j*side+i
      if(data[index]>=level)continue
      const d2=dy+(i+.5-x)**2
      if(d2>=outer*outer)continue
      if(d2<=inner*inner){data[index]=level;continue}
      const t=(outer-Math.sqrt(d2))/(2*fade)
      data[index]=Math.max(data[index],Math.round(level*t*t*(3-2*t)))
    }
  }
}

export function paintFog(data,mask,circles,width){
  if(!mask.includes('1')&&!mask.includes('0')){data.fill(255);return}
  const full=!mask.includes('0')
  // Only replace the visible coarse cells that have a finer source.
  // Shared allied vision and remote aircraft keep their server brightness.
  const detailed=new Set()
  for(let i=0;i<circles.length;i+=3){
    const x=50+circles[i]*100/width,z=50+circles[i+1]*100/width,r=circles[i+2]*100/width
    for(let j=Math.max(0,Math.floor(z-r));j<=Math.min(99,Math.floor(z+r));j++)
      for(let k=Math.max(0,Math.floor(x-r));k<=Math.min(99,Math.floor(x+r));k++)
        detailed.add(j*100+k)
  }
  data.fill(full?105:0)
  for(let i=0;i<10000;i++){
    const value=mask[i]
    if(value==='0'||full&&value==='1')continue
    const x=(i%100+.5)*step,y=(Math.floor(i/100)+.5)*step
    const bright=value==='2'&&!detailed.has(i)
    disc(data,x,y,.75*step,.25*step,bright?255:105)
  }
  // Sub-cell positions matter when a single terrain cell exceeds a unit's range.
  const scale=side/width
  for(let i=0;i<circles.length;i+=3){
    const x=circles[i],z=circles[i+1],r=circles[i+2]
    const cell=Math.floor(50+x*100/width)+100*Math.floor(50+z*100/width)
    if(mask[cell]!=='2')continue
    disc(data,side/2+x*scale,side/2+z*scale,r*scale,.36*r*scale,255)
  }
}
