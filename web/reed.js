import {BufferGeometry,Float32BufferAttribute} from 'three'

// One square metre of overlapping, weathered reeds. Wrap both axes so
// individual stalks can cross an atlas boundary without a cut in the normal.
export function reedSurface(n,random){
  const heights=new Float32Array(n*n)
  const pigment=new Float32Array(n*n)
  for(let i=0;i<3*n;i++){
    const x=random()*n,y=Math.floor(random()*n)
    const length=Math.floor(n*(.08+random()*.72))
    const lean=(random()-.5)*.09,bend=random()*n*.009
    const radius=n*(.0017+random()*.0032)
    const tint=.45+random()*.6
    for(let j=0;j<length;j++){
      const t=j/length
      const center=x+j*lean+Math.sin(Math.PI*t)*bend
      const row=((y+j)%n)*n
      const end=Math.min(1,j/6,(length-j)/4)
      for(let k=Math.ceil(center-radius);k<=center+radius;k++){
        const round=Math.sqrt(Math.max(0,1-((k-center)/radius)**2))
        const index=row+(k+n)%n
        heights[index]=end*round*.64
        pigment[index]=tint*(.38+.62*round)*(.64+.36*end)
      }
    }
  }
  return {heights,pigment}
}

// tools/village.py emits four corners per bundle face, starting at its lip.
// A darker band below the next course and a bleached tip break up the rows.
export function dressReed({position,uv,color,normal},random){
  const xyz=[],rgb=[],tex=[],normals=[],indices=[]
  for(let i=0;i<uv.count;i+=8){
    const y=position.getY(i)
    const z=position.getZ(i)
    const offset=Math.floor(y*2)*.319
    const bundle=.92+.08*Math.sin(z*12.7+y*5)
    const mix=.26*color.getX(i)+.74*.43
    // Give each small group of stalks a different cut length. The end
    // grain face shares the same edge as the upper face to avoid cracks.
    const cuts=Array.from({length:8},()=>random()*.056)
    for(const face of [i,i+4]){
      const top=face===i
      for(let j=0;j<cuts.length;j++){
        const base=xyz.length/3
        const u=j/(cuts.length-1)
        const tint=bundle*(.78+.38*random())
        for(const k of [face,face+3]){
          const lip=k===face,cut=lip?cuts[j]:0
          const x=position.getX(k),v=uv.getY(k)
          const depth=z+u*(position.getZ(i+1)-z)
          xyz.push(x+Math.sign(x)*cut,position.getY(k)-cut*1.07,depth)
          normals.push(normal.getX(k),normal.getY(k),normal.getZ(k))
          tex.push(depth,v+offset-cut*1.46)
          const shade=tint*mix*(top?(lip?1.12:.45):(lip?.49:.25))
          rgb.push(shade,shade*.68,shade*.38)
        }
        if(j)indices.push(base-2,base,base+1,base-2,base+1,base-1)
      }
    }
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(tex,2))
  geometry.setIndex(indices)
  return geometry
}
