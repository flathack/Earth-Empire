import * as T from 'three'
import {prepareLandscape} from '/landscape.js'
import {models} from '/models.js'
import {wildlife} from '/wildlife.js'
import {deer,deerPose} from '/deer.js'
import {detail,pose} from '/people.js'
import {roofDetail} from '/lodge.js'
import {catalogue} from '/army.js'

// Use the same nine project scans as the WebGL renderer. Build all levels
// locally before timing. The array has one common extent for all layers.
async function upload(renderer){
  let index=0
  for(const name of ['grass_ground','grass_path_3','river_small_rocks']){
    for(const channel of ['diff','nor_gl','arm']){
      const image=new Image()
      image.src='/terrain/'+name+'_'+channel+(index===0?'_2k':'_1k')+'.jpg'
      await image.decode()
      uploadImage(renderer,index,image)
      index++
    }
  }
}

function uploadImage(renderer,index,image){
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(image.data){
    const src=document.createElement('canvas')
    src.width=image.width
    src.height=image.height
    const rgba=new Uint8ClampedArray(image.data)
    src.getContext('2d').putImageData(new ImageData(rgba,src.width,src.height),0,0)
    image=src
  }
  for(let mip=0;mip<11;mip++){
    const side=1024>>mip
    canvas.width=canvas.height=side
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,0,0,side,side)
    renderer.layer(index,mip,ctx.getImageData(0,0,side,side).data)
  }
}

function geometry(node,water,offset){
  const geo=node.geometry
  const {position,normal,color,terrainZone,uv}=geo.attributes
  const vertices=new Float32Array(position.count*12)
  const point=new T.Vector3(),n=new T.Vector3(),end=new T.Vector3(),c=new T.Color()
  if(node.isSkinnedMesh)node.skeleton.update()
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i)
    if(normal&&!water)n.fromBufferAttribute(normal,i)
    if(node.isSkinnedMesh&&offset===undefined){
      end.copy(point).add(n)
      node.applyBoneTransform(i,point)
      node.applyBoneTransform(i,end)
      n.subVectors(end,point).normalize()
    }
    const depth=-.32-point.y
    if(water)point.y=-.32
    point.toArray(vertices,12*i)
    if(n.lengthSq()<1e-10)n.set(0,1,0)
    n.toArray(vertices,12*i+3)
    if(color)c.fromBufferAttribute(color,i)
    c.toArray(vertices,12*i+6)
    if(offset!==undefined){
      // Three joint indices fit exactly into a 24-bit integer. The first
      // weight is implicit. Never truncate a fourth influence silently.
      const {skinIndex:j,skinWeight:w}=geo.attributes
      if(w.getW(i)!==0)throw Error('Unsupported fourth river influence')
      vertices[12*i+9]=(offset+j.getX(i))+256*(offset+j.getY(i))+65536*(offset+j.getZ(i))
      vertices[12*i+10]=w.getY(i)
      vertices[12*i+11]=w.getZ(i)
    }else if(terrainZone){
      vertices[12*i+9]=terrainZone.getX(i)
      vertices[12*i+10]=terrainZone.getY(i)
      vertices[12*i+11]=depth
    }else if(uv){
      vertices[12*i+9]=uv.getX(i)
      vertices[12*i+10]=uv.getY(i)
    }
  }
  let indices=geo.index?new Uint32Array(geo.index.array):Uint32Array.from({length:position.count},(_,i)=>i)
  if(water){
    const channel=[]
    for(let i=0;i<indices.length;i+=3){
      const tri=indices.subarray(i,i+3)
      if(tri.some(k=>vertices[12*k+11]>=0))channel.push(...tri)
    }
    indices=new Uint32Array(channel)
  }
  return {vertices,indices}
}

function transforms(node,kind){
  const count=node.isInstancedMesh?node.count:1
  const poses=new Float32Array(count*20)
  const m=new T.Matrix4(),tint=new T.Color()
  for(let i=0;i<count;i++){
    if(node.isInstancedMesh){
      node.getMatrixAt(i,m)
      m.premultiply(node.matrixWorld)
    }else m.copy(node.matrixWorld)
    if(node.instanceColor)node.getColorAt(i,tint)
    else tint.set(0xffffff)
    if(node.material.color)tint.multiply(node.material.color)
    m.toArray(poses,20*i)
    tint.toArray(poses,20*i+16)
    poses[20*i+19]=kind
  }
  return poses
}

export async function build(renderer,game,people=false){
  const scene=new T.Scene()
  const [landscape,model]=await Promise.all([prepareLandscape(),models(),upload(renderer)])
  const terrain=landscape(scene,game.settings)
  const moving=new T.Group()
  scene.add(moving)
  const wildlifeFrame=wildlife(moving)
  const {byId}=catalogue(game.settings.profile)
  const herd=[],samples=new Map(),actors=new Map()
  let joints=0
  for(const e of game.entities){
    if(['fish','boat'].includes(e.type))continue
    const node=e.type==='deer'?deer(false):model(e,byId.get(e.unit)?.gear)
    if(e.type==='deer'){moving.add(node);herd.push({node,id:e.id})}
    else scene.add(node)
    if(['town','villager'].includes(e.type)&&!samples.has(e.type))samples.set(e.type,node)
    node.position.set(e.x,0,e.z)
    if(e.type==='town'||e.type==='barracks')roofDetail(node,10)
    if(e.type==='soldier'||e.type==='villager'){
      detail(node,5)
      pose(node,e,4000,false)
      if(people){
        const skin=node.getObjectByName('figure')
        actors.set(skin,{node,e,offset:joints})
        joints+=skin.skeleton.bones.length
      }
    }
  }
  scene.updateMatrixWorld(true)
  const update=[]
  const palette=new Float32Array(joints*16)
  const stats={batches:0,triangles:0,instances:0,animated:0,actors:actors.size,joints}
  const dynamic=new Set()
  moving.traverse(n=>dynamic.add(n))
  function add(node,kind,water=false){
    const actor=actors.get(node)
    if(actor)kind=17
    const {vertices,indices}=geometry(node,water,actor?.offset)
    const poses=transforms(node,kind)
    const id=renderer.add(vertices,indices,poses,node.castShadow&&!water,water)
    stats.batches++
    stats.triangles+=indices.length/3*poses.length/20
    stats.instances+=poses.length/20
    if(dynamic.has(node)||node.name==='fishing-skiff'){
      update.push(()=>renderer.animate(id,transforms(node,kind)))
      stats.animated++
    }
  }
  // Match material slots in river.wgsl. All instances of a resource
  // share one DataTexture. Leaves and lodge materials are procedural.
  const minerals=new Map(),loaded=new Set()
  function material(node){
    const {map,alphaTest}=node.material
    if(!map)return node.material.name==='wind-grass'||(node.name.startsWith('river-')&&node.name!=='river-roots')?3:0
    let index
    if(node.name==='trunk')index=16
    else if(alphaTest)index=9
    else if(map.colorSpace===T.SRGBColorSpace){
      if(!minerals.has(map)){
        if(minerals.size>=3)throw Error('Unexpected fourth river mineral')
        minerals.set(map,13+minerals.size)
      }
      index=minerals.get(map)
    }else if(node.isInstancedMesh)index=10
    else index=node.name==='Reed'?11:12
    if(!loaded.has(index)){
      uploadImage(renderer,index,map.image)
      loaded.add(index)
    }
    return index
  }
  scene.traverseVisible(node=>{
    if(!node.isMesh||node.name==='river-surface'||node.material.transparent||node.count===0)return
    if(node.geometry.attributes.terrainZone){
      add(node,1)
      add(node,2,true)
    }else add(node,material(node))
  })
  const skiff=scene.getObjectByName('fishing-skiff')
  samples.set('skiff',skiff)
  stats.metres={}
  for(const [name,node] of samples){
    const size=new T.Box3().setFromObject(node,true).getSize(new T.Vector3())
    stats.metres[name]=size.toArray().map(x=>+x.toFixed(2))
  }
  stats.layers=Array.from(loaded).sort((a,b)=>a-b)
  return {stats,draw(x,z,distance,t,ids=false,{actorTime=t,yaw=-.38,height=0}={}){
    for(const [skin,{node,e,offset}] of actors){
      pose(node,e,actorTime*1000,false)
      node.updateMatrixWorld(true)
      skin.skeleton.update()
      palette.set(skin.skeleton.boneMatrices,offset*16)
    }
    if(joints)renderer.joints(palette)
    wildlifeFrame(t)
    for(const {node,id} of herd)deerPose(node,t,false,id)
    terrain(t)
    moving.updateMatrixWorld(true)
    skiff?.updateMatrixWorld(true)
    for(const animate of update)animate()
    const pitch=.25+Math.min(distance/65,.84)
    const radius=distance*Math.cos(pitch)
    renderer.render([x+radius*Math.sin(yaw),height+distance*Math.sin(pitch),z+radius*Math.cos(yaw)],[x,height,z],t,ids)
  }}
}
