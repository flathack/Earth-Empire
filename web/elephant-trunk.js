import * as T from 'three'
import {kernel} from './kernel.js'
import {variants} from './mount-shapes.js'

// Each section follows its own centreline, including the upturned tip.
// Organic transverse folds affect the silhouette only in close views.
function segment(points,start,end,folds,seed){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  function shape(steps,sides,creases){
    const g=new T.TubeGeometry(path,steps,1,sides)
    const {position,normal}=g.attributes
    const centre=new T.Vector3(),v=new T.Vector3()
    for(let i=0;i<=steps;i++){
      const t=i/steps
      path.getPointAt(t,centre)
      const base=T.MathUtils.lerp(start,end,t)
      for(let j=0;j<=sides;j++){
        const k=i*(sides+1)+j
        v.fromBufferAttribute(normal,k)
        // Project radial normal onto anterior (+Z) direction for dorsal fold weight.
        const angle=Math.atan2(v.x,v.z)
        const radius=base*(creases?kernel.trunk_crease(t,angle,folds,seed):1)
        v.multiplyScalar(radius).add(centre)
        position.setXYZ(k,v.x,v.y,v.z)
      }
    }
    g.computeVertexNormals()
    for(let k=0;k<position.count;k+=sides+1){
      v.fromBufferAttribute(normal,k).add(new T.Vector3().fromBufferAttribute(normal,k+sides)).normalize()
      normal.setXYZ(k,v.x,v.y,v.z)
      normal.setXYZ(k+sides,v.x,v.y,v.z)
    }
    return g
  }
  return variants(shape(folds*4,16,true),shape(9,9,false),shape(5,6,false))
}

export function elephantTrunk(root,skin,{loft,mesh,oval}){
  root.add(loft([[1.27,0,0,1.77],[1.38,.171,.16,1.77],[1.55,.222,.21,1.69],
    [1.78,.245,.21,1.62],[1.97,.2,.16,1.59],[2.12,0,0,1.54]],skin))
  const base=new T.Group(),tip=new T.Group()
  base.name='trunk-base'
  tip.name='trunk-tip'
  base.position.set(0,1.44,1.765)
  base.add(mesh(segment([[0,.12,-.064],[0,0,0],[0,-.22,.066],
    [0,-.47,.062],[0,-.67,.035]],.188,.102,14,1),skin))
  tip.position.set(0,-.62,.04)
  tip.add(mesh(segment([[0,.075,.009],[0,-.08,-.003],[.015,-.26,.012],
    [.047,-.374,.116],[.066,-.378,.247],[.071,-.31,.327]],.11,.066,10,2),skin))
  const pad=oval(.068,.042,.066,skin)
  pad.position.set(.071,-.31,.327)
  pad.rotation.x=.58
  tip.add(pad)
  for(const side of [-1,1]){
    const nostril=oval(.019,.011,.029,0x382e27)
    nostril.position.set(.071+.029*side,-.281,.35)
    nostril.rotation.x=.58
    nostril.userData.fine=true
    tip.add(nostril)
  }
  base.add(tip)
  root.add(base)
}
