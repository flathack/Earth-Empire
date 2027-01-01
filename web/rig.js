import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {figureGeometry,jointSlots} from './figure-rig.js'

// Bake the joint-local meshes into their shared rest pose. Blend the
// lower tunic across the hips so it follows the supporting and swinging leg.
function pack(parts){
  const neck=parts.findIndex(p=>p.name==='archer-neck')
  const geometry=mergeGeometries(parts.filter(p=>p.isMesh).map(p=>p.geometry.clone().applyMatrix4(p.matrixWorld)))
  const count=geometry.attributes.position.count
  const indices=new Uint16Array(count*4),weights=new Float32Array(count*4)
  const torso=parts[6],armLeft=torso?parts.findIndex((p,i)=>i>6&&p.parent===torso&&p.position.y>.3&&p.position.x<-.1):-1
  const armRight=torso?parts.findIndex((p,i)=>i>6&&p.parent===torso&&p.position.y>.3&&p.position.x>.1):-1
  let offset=0
  for(const [index,part] of parts.entries()){
    if(!part.isMesh)continue
    // Both meshes meet at the elbow. Use the same falloff on either
    // side of the pivot in arm space, independent of shoulder rotation.
    const upper=index===armLeft||index===armRight
    const parent=parts.indexOf(part.parent)
    const forearm=parent>=0&&(parent===armLeft||parent===armRight)
    const other=upper?parts.indexOf(part.children[0]):forearm?parent:-1
    const local=part.geometry.attributes.position
    const start=offset
    const end=offset+part.geometry.attributes.position.count*4
    const positions=geometry.attributes.position
    for(;offset<end;offset+=4){
      indices[offset]=index
      weights[offset]=1
      if(other>=0){
        const y=local.getY((offset-start)/4)-(upper?parts[other].position.y:0)
        const blend=T.MathUtils.smoothstep(upper?-y:y,-.065,.065)
        if(blend>0){
          indices[offset+1]=other
          weights[offset+1]=blend
          weights[offset]=1-blend
        }
      }
      // Free cloak panels hang from the torso instead of splitting across the knees.
      if(index===6&&geometry.attributes.finish.getZ(offset/4)<1.5){
        const y=positions.getY(offset/4),x=positions.getX(offset/4)
        if(neck>=0&&y>1.41){
          const turn=T.MathUtils.smoothstep(y,1.41,1.51)
          indices[offset+1]=neck
          weights[offset+1]=turn
          weights[offset]=1-turn
          continue
        }
        const leg=1-T.MathUtils.smoothstep(y,.79,.976)
        const right=T.MathUtils.smoothstep(x,-.048,.048)
        weights[offset]=1-leg
        indices[offset+1]=0
        weights[offset+1]=leg*(1-right)
        indices[offset+2]=3
        weights[offset+2]=leg*right
        if(leg<.001){
          const arm=x<0?armLeft:armRight
          const shoulder=arm>=0?.38*T.MathUtils.smoothstep(Math.abs(x),.11,.235)*T.MathUtils.smoothstep(y,1.14,1.34)*(1-T.MathUtils.smoothstep(y,1.38,1.46)):0
          if(shoulder>0){
            weights[offset]=1-shoulder
            indices[offset+1]=arm
            weights[offset+1]=shoulder
          }
        }
      }
    }
    // Signed influences on the detailed head only. Both control bones
    // inherit the neck, so equipment and mounted aiming keep their pose.
    if(part.geometry.userData.expression){
      const lids=parts.findIndex(p=>p.name==='eyelids')
      const gaze=parts.findIndex(p=>p.name==='gaze')
      for(const [vertex,w] of part.geometry.userData.expression){
        const i=start+vertex*4
        indices[i]=neck
        indices[i+1]=w>0?lids:gaze
        weights[i]=1-Math.abs(w)
        weights[i+1]=Math.abs(w)
      }
    }
  }
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  return geometry
}

function joints(root){
  const result=[]
  for(const branch of root.children.slice(0,3))branch.traverse(n=>{if(n.isMesh||n.isBone)result.push(n)})
  return result
}

// Keep active variants (including their other LOD tiers) and at most twelve
// unused ones across all teams.
const idle=new Map(),users=new WeakMap()
const groupUsers=new Map(),resident=new Map()
const rigs=new WeakMap()
// Track active variants only. Speculative entries stop counting towards
// the warm-up budget on the first real near draw or the last release.
const nearReady=new Set(),prepared=new Set()
// All copies of one template share the bind pose. Only world transforms
// and animated joints are per figure. Always bind with an explicit matrix
// so Three.js does not recalculate these shared inverses on a live pose.
const bindPoses=new WeakMap()
function retire(source,geometry){
  idle.delete(source)
  idle.set(source,geometry)
  while(idle.size>12){
    const [old,stale]=idle.entries().next().value
    idle.delete(old)
    stale.dispose()
    old.evict?.()
  }
}
function drop(rig){
  const source=rig.source
  const remaining=users.get(source)-1
  users.set(source,remaining)
  if(remaining)return
  const geometry=rig.skin.geometry
  park(rig.key,source,geometry)
}
function park(key,source,geometry){
  if((groupUsers.get(key)||0)>0){
    let parked=resident.get(key)
    if(!parked)resident.set(key,parked=new Map())
    parked.set(source,geometry)
    return
  }
  retire(source,geometry)
}
function releaseGroup(key){
  const remaining=(groupUsers.get(key)||0)-1
  if(remaining>0){
    groupUsers.set(key,remaining)
    return
  }
  groupUsers.delete(key)
  nearReady.delete(key)
  prepared.delete(key)
  const parked=resident.get(key)
  if(parked){
    resident.delete(key)
    for(const [source,geometry] of parked)retire(source,geometry)
  }
}
function binding(source){
  let bind=bindPoses.get(source)
  if(!bind){
    const rest=joints(source)
    bind={geometry:pack(rest),inverses:rest.map(p=>p.matrixWorld.clone().invert())}
    bindPoses.set(source,bind)
  }
  return bind
}
export function preparedCount(){return prepared.size}
export function pendingNear(root){
  const rig=rigs.get(root)
  return rig&&!nearReady.has(rig.key)?rig.key:null
}
// The worker owns these buffers until transfer. No GPU objects or live bone
// transforms cross the boundary. Keep the same typed-array representation.
export function rigData(source){
  const {geometry,inverses}=binding(source)
  const attributes=Object.entries(geometry.attributes).map(([name,a])=>
    [name,a.array,a.itemSize,a.normalized])
  return {attributes,index:geometry.index?.array,inverses:inverses.map(m=>m.elements)}
}
export function prepareRig(root,key,source,data){
  if(!key||pendingNear(root)!==key)return false
  if(data){
    const geometry=new T.BufferGeometry()
    for(const [name,array,size,normalized] of data.attributes)
      geometry.setAttribute(name,new T.BufferAttribute(array,size,normalized))
    if(data.index)geometry.setIndex(new T.BufferAttribute(data.index,1))
    const inverses=data.inverses.map(elements=>new T.Matrix4().fromArray(elements))
    bindPoses.set(source,{geometry,inverses})
  }
  if(source.userData.variantKey!==key)throw Error('Mismatched near variant')
  idle.delete(source)
  park(key,source,binding(source).geometry)
  prepared.add(key)
  nearReady.add(key)
  return true
}
// External figures keep the joints and the animation of the procedural
// template and only replace its skin. Bows and work tools stay procedural and
// follow the same skeleton as a second mesh.
const shells=new WeakMap(),restPoses=new WeakMap()
function rest(source){
  let pose=restPoses.get(source)
  if(!pose){
    const parts=joints(source)
    restPoses.set(source,pose={parts,slots:jointSlots(parts),inverses:parts.map(p=>p.matrixWorld.clone().invert())})
  }
  return pose
}
function carried(pose,pieces){
  const geometry=mergeGeometries(pieces.map(({slot,geometry,matrix})=>{
    const copy=geometry.clone().applyMatrix4(matrix??pose.parts[slot].matrixWorld)
    const count=copy.attributes.position.count,skinIndex=new Uint8Array(count*4),skinWeight=new Uint8Array(count*4)
    for(let i=0;i<count;i++){
      skinIndex[i*4]=slot
      skinWeight[i*4]=255
    }
    copy.setAttribute('skinIndex',new T.BufferAttribute(skinIndex,4))
    copy.setAttribute('skinWeight',new T.BufferAttribute(skinWeight,4,true))
    return copy
  }))
  return geometry
}
export function renderShell(root,source,model,level,{team,tints,pieces,piecesKey,material}){
  releaseProcedural(root)
  const pose=rest(source)
  let shell=shells.get(root)
  if(!shell){
    const bones=joints(root),skeleton=new T.Skeleton(bones,pose.inverses)
    const mesh=(name,geometry,surface)=>{
      const skin=new T.SkinnedMesh(geometry,surface)
      skin.name=name
      skin.castShadow=skin.receiveShadow=true
      skin.layers.enable(1)
      skin.bind(skeleton,new T.Matrix4())
      skin.boundingSphere=new T.Sphere(new T.Vector3(0,1.12,0),2.75)
      root.add(skin)
      return skin
    }
    for(const bone of bones)bone.visible=false
    shell={skeleton,mesh,skin:mesh('figure',figureGeometry(model,level,pose.slots,team,tints),model.material)}
    shells.set(root,shell)
  }
  shell.skin.geometry=figureGeometry(model,level,pose.slots,team,tints)
  shell.skin.material=model.material
  shell.skin.userData.figureId=model.id
  if(!pieces){
    if(shell.extra)shell.extra.visible=false
    shell.skin.userData.extra=null
    return
  }
  const key='teile|'+piecesKey+'|'+level
  let geometry=model.views.get(key)
  if(!geometry)model.views.set(key,geometry=carried(pose,pieces(pose)))
  shell.extra??=shell.mesh('figure-tool',geometry,material)
  shell.extra.geometry=geometry
  shell.extra.visible=true
  // The crowd batches the carried part like a figure of its own.
  shell.skin.userData.extra=shell.extra
}
function releaseProcedural(root){
  const rig=rigs.get(root)
  if(!rig)return
  drop(rig)
  releaseGroup(rig.key)
  rig.skin.skeleton.dispose()
  root.remove(rig.skin)
  rigs.delete(root)
}
export function renderRig(root,source,level,material){
  let rig=rigs.get(root)
  if(rig?.source===source)return
  const bind=binding(source)
  const {geometry}=bind
  const key=source.userData?.variantKey??source
  idle.delete(source)
  resident.get(key)?.delete(source)
  if(level===0){
    prepared.delete(key)
    nearReady.add(key)
  }
  users.set(source,(users.get(source)||0)+1)
  if(rig){
    if(rig.key!==key){
      groupUsers.set(key,(groupUsers.get(key)||0)+1)
      drop(rig)
      releaseGroup(rig.key)
      rig.key=key
    }else drop(rig)
  }else{
    groupUsers.set(key,(groupUsers.get(key)||0)+1)
    const bones=joints(root)
    const skeleton=new T.Skeleton(bones,bind.inverses)
    const skin=new T.SkinnedMesh(geometry,material)
    skin.name='figure'
    skin.castShadow=skin.receiveShadow=true
    skin.layers.enable(1)
    skin.bind(skeleton,new T.Matrix4())
    // Avoid re-skinning every vertex on the CPU for frustum culling.
    skin.boundingSphere=new T.Sphere(new T.Vector3(0,1.12,0),2.75)
    for(const bone of bones)bone.visible=false
    root.add(skin)
    rig={skin,key}
    rigs.set(root,rig)
  }
  rig.source=source
  rig.skin.geometry=geometry
  rig.level=level
}

export function releaseRig(root){
  if(root.userData?.rider){releaseRig(root.userData.rider);return}
  releaseProcedural(root)
  const shell=shells.get(root)
  if(!shell)return
  shell.skeleton.dispose()
  root.remove(shell.skin)
  if(shell.extra)root.remove(shell.extra)
  shells.delete(root)
}
