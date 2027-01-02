import * as T from 'three'
import {field,scatter} from './planet-biome.js'
import {foliage,importedFoliage} from './crown.js'
import {brightened} from './scenery.js'

// Follow the map focus, keeping draw calls and storage independent of map
// size. Low vegetation only. Full-size trees are gatherable Rust entities.
export function valleyCover(scene,terrain,ground,seed,land){
  const {width,climate,region}=terrain
  const pose=new T.Object3D(),color=new T.Color(),groups=[]
  function layer(geometry,material,limit,shadow){
    const mesh=new T.InstancedMesh(geometry,material,limit)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    mesh.count=0
    scene.add(mesh)
    groups.push(mesh)
    return (x,y,z,rx,ry,rz,a,b,tint,light)=>{
      if(mesh.count>=limit)return
      pose.position.set(x,y,z)
      pose.rotation.set(a,b,0)
      pose.scale.set(rx,ry,rz)
      pose.updateMatrix()
      mesh.setMatrixAt(mesh.count,pose.matrix)
      mesh.setColorAt(mesh.count++,color.setHex(tint).multiplyScalar(light))
    }
  }
  const rock=layer(land.rockGeo,land.rockMat,1200,true)
  const grass=layer(land.tuft,land.stalks,9500,false)
  // The leaf atlas is green already, the tints were made for a pale map.
  const bush=brightened('shrub',1,climate===1?[11,6.6,13]:[5.4,3.6,5])
  const shrub=bush?layer(bush,importedFoliage([bush],'shrub').material,4200,true):
    layer(...foliage(undefined,false,climate),4200,true)
  let cx=Infinity,cz=Infinity
  function trail(v,u){
    const d=Math.abs(u),span=region.x
    const gain=T.MathUtils.smoothstep(d,7,34)*(1-T.MathUtils.smoothstep(d/span,.38,.5))
    return Math.abs(v-gain*(7*Math.sin(u*.039)+1.8*Math.sin(u*.107+region.y)))<2.1
  }
  function bare(x,z){
    if(Math.max(Math.abs(x),Math.abs(z))>width/2)return true
    const u=x-region.x*Math.round(x/region.x),v=-z-region.x*Math.round(-z/region.x)
    return Math.hypot(u,v)<16||trail(u,v)||trail(v,u)
  }
  return center=>{
    if(Math.hypot(center.x-cx,center.z-cz)<12)return
    cx=center.x;cz=center.z
    for(const group of groups)group.count=0
    scatter(cx,cz,2.4,124,seed+21,(x,z,a,b)=>{
      if(bare(x,z))return
      const y=ground(x,z)
      if(y<-.32)return
      const bank=y<2.1&&!terrain.dry
      const steep=Math.hypot(ground(x+2,z)-y,ground(x,z+2)-y)>.95
      const patch=field(x*.063,z*.063,seed)
      if((bank||steep)&&a>.59&&field(x*.041,z*.041,seed+7)>.37){
        const r=(.18+.86*b*b)*(steep?1.65:1)
        rock(x,y-r*.25,z,r,r*(.5+a*.48),r*1.35,b*.5,a*6.28,climate===1?0xafaead:0x938676,.58+.64*b)
      }
      if(y<.08||steep||patch+a*.28<(bank?.42:climate===2?1.15:.94))return
      const r=(bank?.8:.48)+.72*b
      for(let j=0;j<5;j++){
        const angle=j*2.4+a*6.28,d=r*.6*(1-j/5)
        shrub(x+d*Math.cos(angle),y+r*(.24+j*.075),z+d*Math.sin(angle),
          r*.83,r*.71,r*.82,b,angle,climate===1?0x607067:bank?0x526132:0x777335,.65+.16*j)
      }
    })
    scatter(cx,cz,.73,54,seed+39,(x,z,a,b)=>{
      if(bare(x,z))return
      const y=ground(x,z)
      if(y<-.07||field(x*.19,z*.19,seed)<.29)return
      const reeds=y<1.6&&!terrain.dry
      if(!reeds&&climate===2&&a<.87)return
      grass(x,y-.025,z,1.25,(reeds?.45:.1)+a*(reeds?.78:.26),1,0,b*6.28,
        climate===1?0xb9baa0:reeds?0x7d803b:0x968a45,.65+.65*b)
    })
    for(const mesh of groups){
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
  }
}
