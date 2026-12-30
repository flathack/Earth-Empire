import {sections,variants} from './mount-shapes.js'

// Horizontal slices through a folded pinna. The front rim beds into the
// skull, the trailing edge curls back towards the shoulder. Deform both
// faces together so even the thin lower lobe stays closed when mirrored.
const ear=[
  // height, half thickness, rear edge, front edge, lateral centre
  [1.245,0,1.01,1.01,.595],
  [1.29,.032,.91,1.125,.61],
  [1.38,.043,.844,1.177,.632],
  [1.51,.048,.783,1.24,.648],
  [1.63,.053,.68,1.301,.66],
  [1.81,.061,.604,1.368,.654],
  [1.996,.072,.63,1.398,.637],
  [2.105,.076,.705,1.365,.602],
  [2.17,.063,.804,1.303,.56],
  [2.213,.038,.961,1.229,.51],
  [2.216,0,1.13,1.13,.478]
]
function pinna(side,segments,rows){
  const shape=sections(rows.map(([y,r,back,front,x])=>
    [y,r,(front-back)/2,(front+back)/2,x*side]),segments)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i)
    const t=(z-1.04)+.095*(y-1.75)
    const fold=.026*Math.sin(16*t)+.014*Math.cos(29*t)
    const curl=.27*t+1.01*t*t
    p.setX(i,p.getX(i)+side*(fold-curl))
  }
  shape.computeVertexNormals()
  // Restore smooth shading across the UV seam after bending.
  const normal=shape.attributes.normal
  for(let i=0;i<p.count;i+=segments+1){
    const j=i+segments
    const x=normal.getX(i)+normal.getX(j)
    const y=normal.getY(i)+normal.getY(j)
    const z=normal.getZ(i)+normal.getZ(j)
    const length=Math.hypot(x,y,z)||1
    normal.setXYZ(i,x/length,y/length,z/length)
    normal.setXYZ(j,x/length,y/length,z/length)
  }
  return shape
}

export function elephantFace(root,skin,{mesh,loft,cord,oval}){
  for(const s of [-1,1]){
    const flap=variants(pinna(s,32,ear),pinna(s,14,ear),
      pinna(s,8,[ear[0],ear[2],ear[5],ear[7],ear[10]]))
    root.add(mesh(flap,skin))

    // Two lids follow the tangent of the cheek, with a deeper upper brow.
    const eye=oval(.043,.026,.026,0x211810,.24)
    eye.position.set(s*.36,1.81,1.608)
    eye.rotation.y=s*.82
    eye.userData.fine=true
    root.add(eye)
    for(const upper of [true,false]){
      const lid=cord([[-.055,0,.001],[-.03,.82,.014],[.003,1,.016],
        [.029,.73,.011],[.055,-.13,-.003]].map(([u,h,d])=>[
        s*(.36+.68*u+.73*d),1.81+(upper?.026:-.023)*h,1.608-.73*u+.68*d
      ]),upper?.012:.009,skin)
      lid.userData.fine=true
      root.add(lid)
    }

    // Upper incisors diverge at the root, dipping before the tip turns up.
    // After rotation the section offsets measure drop from the socket.
    const tusk=loft([
      [1.435,.083,.086,-1.519,s*.214],
      [1.626,.075,.076,-1.434,s*.235],
      [1.794,.064,.066,-1.371,s*.256],
      [1.947,.054,.054,-1.342,s*.288],
      [2.083,.042,.041,-1.353,s*.317],
      [2.205,.031,.029,-1.401,s*.338],
      [2.302,.018,.017,-1.463,s*.346],
      [2.367,0,0,-1.535,s*.346]
    ],0xdecda8)
    tusk.rotation.x=Math.PI/2
    root.add(tusk)
  }
}
