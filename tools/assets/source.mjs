import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {Matrix4,Vector3} from 'three'
import {person,detail,pose} from '../../web/people.js'
import {finish,houseModel} from '../../web/house.js'
import {hull} from '../../web/skiff.js'

const out='build/assets'
const team=0x4583cd

// Only these original project sources supply geometry or materials. Fail
// closed when a catalogue row disappears, becomes ambiguous or loses rights.
export function checkSources(csv){
  const rows=csv.trim().split(/\r?\n/).map(row=>row.split(','))
  for(const name of ['people','equipment','anatomy','clothing','house','skiff']){
    const matches=rows.filter(row=>row[0]==='river_'+name)
    const [,path,author,license,changes,rights]=matches[0]??[]
    const file=name==='clothing'?'garment':name
    if(matches.length!==1||path!=='web/'+file+'.js'||author!=='Dawn to Orbit project'||
      license!=='project source'||!changes||rights!=='original')throw Error('Missing clearance for '+name)
  }
}

function part(name,material){
  return {name,material,vertices:[],colors:[],faces:[],frames:[]}
}

// Preserve the local pivot of each joint. The three influences at the
// bottom of the tunic become a rigid torso attachment for this export.
function extract(node){
  const parts=[]
  node.updateMatrixWorld(true)
  node.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes:{position,color,skinIndex}}=mesh.geometry
    const bones=mesh.skeleton?.bones??[mesh]
    const inverse=mesh.skeleton?.boneInverses??[new Matrix4()]
    const batch=bones.map((_,i)=>part(skinIndex?'joint'+i:mesh.name,
      skinIndex?'cloth':mesh.name==='fishing-skiff'?'wood':mesh.name))
    const local=[],v=new Vector3()
    for(let i=0;i<position.count;i++){
      const joint=skinIndex?.getX(i)??0
      const p=batch[joint]
      local.push(p.vertices.length)
      p.vertices.push(v.fromBufferAttribute(position,i).applyMatrix4(inverse[joint]).toArray())
      p.colors.push(v.fromBufferAttribute(color,i).toArray())
    }
    const at=i=>index?index.getX(i):i
    for(let i=0;i<(index?.count??position.count);i+=3){
      const ids=[at(i),at(i+1),at(i+2)]
      const joint=skinIndex?.getX(ids[0])??0
      if(skinIndex&&ids.some(k=>skinIndex.getX(k)!==joint))throw Error('Split joint')
      batch[joint].faces.push(ids.map(k=>local[k]))
    }
    parts.push(...batch)
  })
  return parts
}

function character(action,far){
  const moving=action==='walk'||action==='march',attack=action==='attack'||action==='march'
  const root=person(attack,team,0)
  const entity={id:0,resource:action==='mine'?'stone':'wood',
    order:{type:moving?'move':attack?'attack':action==='idle'?'idle':'gather'}}
  detail(root,far?64:10)
  let parts
  for(let i=0;i<=24;i++){
    root.position.z=moving?1.36*i/24:0
    pose(root,entity,i*40,moving)
    root.updateMatrixWorld(true)
    if(i===0)parts=extract(root)
    const bones=root.getObjectByName('figure').skeleton.bones
    bones.forEach((bone,j)=>parts[j].frames.push(bone.matrixWorld.toArray()))
  }
  return parts
}

export async function prepare(){
  checkSources(await readFile('assets/catalog.csv','utf8'))
  await mkdir(out,{recursive:true})
  for(const name of ['cloth','wood','clay','reed']){
    const {map,normalMap,roughness}=finish(name==='cloth'?'clay':name)
    const albedo=map.image.data.slice(),normal=normalMap.image.data.slice(),orm=albedo.slice()
    if(name==='cloth'){
      // Small periodic relief approximates the procedural thread shader.
      const k=2*Math.PI*92/256
      for(let i=0;i<256*256;i++){
        const x=i%256*k,y=Math.floor(i/256)*k
        albedo.fill(225+12*(Math.sin(x)+Math.sin(y)),4*i,4*i+3)
        normal.set([128+16*Math.cos(x),128+16*Math.cos(y),253,255],4*i)
      }
    }
    for(let i=0;i<albedo.length;i+=4){
      const tone=albedo[i]/255
      orm.set([255,Math.round(255*roughness*(.86+.14*tone)),0,255],i)
      // The project DataTexture stores linear reflectance.
      const value=Math.round(255*(1.055*tone**(1/2.4)-.055))
      albedo.fill(value,i,i+3)
    }
    for(const [suffix,bytes] of Object.entries({albedo,normal,orm}))
      await writeFile(out+'/'+name+'-'+suffix+'.rgba',bytes)
  }
  for(const name of ['idle','walk','march','work','mine','attack','house','skiff']){
    for(const level of [0,1]){
      const parts=name==='house'?extract(houseModel(team)):name==='skiff'?extract(hull()):character(name,level)
      await writeFile(out+'/'+name+level+'.json',JSON.stringify(parts))
    }
  }
}
