import * as T from 'three'
import {volcanoImpact} from './faith.js'
import {scenery,sceneryMesh} from './scenery.js'

// Irregular radial bands form a broken rim, basalt ribs and hot fissures.
function crater(){
  const positions=[],colors=[],indices=[]
  const n=96,rows=28
  for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,t=j/rows
    const rib=Math.sin(9*a+.6*Math.sin(8*t))+.55*Math.sin(23*a+2*t)
    const noise=Math.sin(37*i+13*j)*Math.cos(5*i+17*j)
    const r=(.43+2.25*t**1.5)*(1+.08*rib+.04*noise)
    const y=2.2-2.7*t+.13*rib+.09*noise
    positions.push(r*Math.cos(a),y,r*Math.sin(a))
    const color=new T.Color(0x48413c).multiplyScalar(.84+.19*rib+.24*noise)
    if(rib< -1.31+t*.12&&t<.84||j===0)color.setHex(0xff4810).multiplyScalar(1.7)
    colors.push(color.r,color.g,color.b)
    if(j){
      const k=j*n+i,l=j*n+(i+1)%n
      indices.push(k-n,l-n,k,k,l-n,l)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide}))
}

export function eruption(){
  const imported=scenery('volcano')
  const root=new T.Group(),rock=imported?sceneryMesh([...imported.values()][0]):crater()
  rock.castShadow=true
  root.add(rock)
  const hot=new T.MeshBasicMaterial({color:0xff9a34})
  const lava=new T.Mesh(new T.SphereGeometry(.48,24,10),hot)
  lava.scale.y=.35
  lava.position.y=2.07
  root.add(lava)
  const stone=new T.IcosahedronGeometry(.23,1)
  for(let i=0;i<10;i++){
    const ember=new T.Mesh(stone,new T.MeshBasicMaterial({color:new T.Color(0xffed9a).lerp(new T.Color(0xff3408),i/9)}))
    root.add(ember)
  }
  const ash=new T.IcosahedronGeometry(1,1)
  for(let i=0;i<16;i++){
    const puff=new T.Mesh(ash,new T.MeshLambertMaterial({color:0x544d46,transparent:true,depthWrite:false}))
    root.add(puff)
  }
  return root
}

// Embers fly from the crater to the impact, relative to the root.
export function erupt(root,tick,time,x,y,z){
  for(let i=0;i<10;i++){
    const ember=root.children[i+2],u=Math.max(0,time-i*.016)
    ember.position.set(x*u,2.2*(1-u)+y*u+15*u*(1-u),z*u)
    ember.scale.setScalar(1-.09*i)
  }
  for(let i=0;i<16;i++){
    const puff=root.children[i+12],t=(tick/23+i/16)%1
    puff.position.set(.32*Math.sin(i*4)+1.4*t*t,2.28+4*t,.3*Math.cos(i*7)+t*.5)
    puff.scale.setScalar(.23+.88*t)
    puff.material.opacity=.29*Math.sin(Math.PI*t)
  }
}

// Position depends only on the visible shot and simulation time. Seeking or
// reconnecting mid-flight never needs previously observed trajectories.
export function volcanoes(scene,mask,height){
  const pool=[]
  return (game,tick)=>{
    let used=0
    for(const f of game.disasters??[]){
      if(f.kind!=='volcano')continue
      if(!pool[used]){
        const root=eruption()
        mask.apply(root)
        pool.push(root)
        scene.add(root)
      }
      const root=pool[used++],origin=height(f.x,f.z)
      root.visible=true
      root.position.set(f.x,origin,f.z)
      const target=volcanoImpact(game.settings,f)
      const time=T.MathUtils.clamp(1-(f.next-tick)/10,0,1)
      erupt(root,tick,time,target.x-f.x,height(target.x,target.z)-origin,target.z-f.z)
    }
    for(;used<pool.length;used++)pool[used].visible=false
  }
}
