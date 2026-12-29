import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// One input geometry per batch. Only direct vertex colours, no external textures.
async function asset(url) {
  const {scene}=await new GLTFLoader().loadAsync(url)
  scene.updateMatrixWorld()
  const pieces=[]
  scene.traverse(m=>{
    if(!m.isMesh)return
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
    g.applyMatrix4(m.matrixWorld)
    const rgb=[]
    for(let i=0;i<g.attributes.position.count;i++){
      const c=g.attributes.color
      rgb.push(...(c?[c.getX(i),c.getY(i),c.getZ(i)]:[.5,.4,.3]))
    }
    for(const k of Object.keys(g.attributes))if(!['position','normal'].includes(k))g.deleteAttribute(k)
    if(!g.attributes.normal)g.computeVertexNormals()
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    pieces.push(g)
  })
  return mergeGeometries(pieces)
}

function terrain(){
  const pieces=[]
  function box(x,y,z,w,h,d,hex) {
    const g=new T.BoxGeometry(w,h,d).toNonIndexed().translate(x,y,z)
    g.deleteAttribute('uv')
    const color=new T.Color(hex),rgb=[]
    for(let i=0;i<g.attributes.position.count;i++)rgb.push(color.r,color.g,color.b)
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    pieces.push(g)
  }
  for(const s of [-1,1])box(0,-.4,s*27,100,.8,46,0x758047)
  box(0,-.39,0,100,.14,8,0x326366)
  for(let i=0;i<32;i++)box(0,-.066,(i-15.5)*.25,10,.132,.243,i%2?0x9d764a:0xaa865d)
  return mergeGeometries(pieces)
}

export async function batches(){
  const [lodge,soldier]=await Promise.all([asset('/lodge.glb'),asset('/soldier.glb')])
  const result=[
    {geo:terrain(),poses:[[0,0,0]]},
    {geo:lodge,poses:[[-10,16,0],[10,-16,0]]},
    {geo:soldier,poses:[],moving:true}
  ]
  for(const s of [-1,1])for(let i=0;i<100;i++)
    result[2].poses.push([s*7+i%10-4.5,-s*10+Math.floor(i/10)-4.5,s<0?Math.PI:0])
  for(const b of result){
    b.matrices=new Float32Array(16*b.poses.length)
    b.poses.forEach(([x,z,yaw],i)=>{
      new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z).toArray(b.matrices,16*i)
    })
  }
  return result
}

export function position(batches,a){
  const units=batches.find(b=>b.moving)
  for(let i=0;i<units.poses.length;i++)units.matrices[16*i+12]=units.poses[i][0]+2*Math.sin(a)
  return [35*Math.sin(a),31,35*Math.cos(a)]
}
