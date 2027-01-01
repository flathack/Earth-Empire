import {BoxGeometry} from 'three'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm,writeFile,access} from 'node:fs/promises'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {catalogEntry,compare,inspect} from '../tools/assets/inspect-building.mjs'

const house='house-s0-v1-continental'
assert.deepEqual((await catalogEntry(house)).reference,[6.066,4.48,5.032])
await assert.rejects(catalogEntry('../market'))
await assert.rejects(catalogEntry('absent-building'))
const sample={notes:[],min:[0,0,0],bounds:[0,0,0,6,4,5],size:[6,4,5],triangles:100}
assert.deepEqual(compare(1,sample,sample.size,{...sample,triangles:200}),[])
assert.equal(compare(1,sample,[6,8,5],{...sample,bounds:[1,0,0,7,4,5]}).length,3)

function glb(doc,bin){
  const json=Buffer.from(JSON.stringify(doc))
  const length=Math.ceil(json.length/4)*4
  const result=Buffer.alloc(28+length+bin.length,32)
  ;[0x46546c67,2,result.length,length,0x4e4f534a].forEach((v,i)=>result.writeUInt32LE(v,4*i))
  json.copy(result,20)
  result.writeUInt32LE(bin.length,20+length)
  result.writeUInt32LE(0x004e4942,24+length)
  bin.copy(result,28+length)
  return result
}
// A closed test volume with known dimensions, shared ORM and decreasing tessellation.
function volume(segments){
  const g=new BoxGeometry(6.066,4.48,5.032,segments,segments,segments)
  g.translate(0,2.24,0)
  const bufferViews=[],accessors=[],parts=[]
  let offset=0
  function add(data){
    const view=bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length})-1
    const pad=(4-data.length%4)%4
    parts.push(data,Buffer.alloc(pad))
    offset+=data.length+pad
    return view
  }
  for(const a of [g.attributes.position,g.attributes.normal,g.attributes.uv,g.index]){
    accessors.push({bufferView:add(Buffer.from(a.array.buffer)),count:a.count,
      type:['','SCALAR','VEC2','VEC3'][a.itemSize],componentType:a===g.index?5123:5126})
  }
  Object.assign(accessors[0],{min:[-3.033,0,-2.516],max:[3.033,4.48,2.516]})
  const image=add(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'))
  const map={index:0}
  return glb({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:0}]}],
    materials:[{normalTexture:map,occlusionTexture:map,pbrMetallicRoughness:{baseColorTexture:map,metallicRoughnessTexture:map}}],
    textures:[{source:0}],images:[{bufferView:image,mimeType:'image/png'}],
    accessors,bufferViews,buffers:[{byteLength:offset}]},Buffer.concat(parts))
}
const folder=await mkdtemp(path.join(tmpdir(),'earth-intake-'))
const output=path.join(folder,'out')
try{
  const market=await readFile('assets/models/market/market.glb')
  const end=20+market.readUInt32LE(12)
  const doc=JSON.parse(market.toString('utf8',20,end))
  // Check real quantized geometry with a parent transform and two instances.
  doc.nodes.push({translation:[2,1,0],scale:[2,2,2],children:[0]})
  doc.nodes.push({...doc.nodes[1],translation:[5,1,0],children:[3]})
  doc.nodes.push(structuredClone(doc.nodes[0]))
  doc.scenes[0].nodes=[1,2]
  await writeFile(path.join(folder,house+'.glb'),glb(doc,market.subarray(end+8)))
  await writeFile(path.join(folder,'lod1.glb'),market)
  await writeFile(path.join(folder,'lod2.glb'),Buffer.from('not glb'))
  await writeFile(path.join(folder,'lod3.glb'),glb({images:[{uri:'https://example.invalid/image.png'}]},Buffer.alloc(0)))
  const report=await inspect(house,folder,output)
  const [a,b,c,d]=report.levels
  assert.ok(a.size,a.error)
  assert.ok(b.size,b.error)
  assert.equal(b.triangles,503070)
  assert.equal(a.triangles,2*b.triangles)
  assert.ok(Math.abs(a.size[0]-3-2*b.size[0])<1e-5)
  assert.ok(Math.abs(a.min[1]-1-2*b.min[1])<1e-5)
  assert.equal(b.textures.length,3)
  assert.ok(b.textures.every(t=>t.width===2048&&t.height===2048))
  for(const term of ['aoMap','Unterkante','Bildmodell','Außenkanten'])assert.ok(b.notes.some(n=>n.includes(term)))
  assert.match(c.error,/Header/)
  assert.match(d.error,/eingebettet/)
  assert.deepEqual(JSON.parse(await readFile(path.join(output,'report.json'),'utf8')),report)
  await access(path.join(output,'lod0.png'))
  const missing=await inspect('market',path.join(folder,'empty'),output)
  assert.ok(missing.levels.every(r=>r.error==='Datei fehlt'))
  await assert.rejects(access(path.join(output,'lod0.png')), {code:'ENOENT'})
  for(const [i,r] of report.levels.entries())await writeFile(path.join(folder,r.file),volume(4-i))
  const complete=await inspect(house,folder,output)
  for(const [i,r] of complete.levels.entries()){
    assert.equal(r.error,undefined)
    assert.deepEqual(r.notes,[])
    assert.equal(r.triangles,12*(4-i)**2)
    assert.equal(r.textures.length,1)
  }
  console.log('GLB intake passed · transforms, instancing, dimensions, materials, LODs, malformed and missing files')
}finally{await rm(folder,{recursive:true,force:true})}
