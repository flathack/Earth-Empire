import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdir,mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises'
import {checkTexture,publish,texturePaths} from '../tools/assets/preview-buildings.mjs'

// Synthetic triangle and a short texture header for structural checks only.
function triangle(uri='../textures/a.ktx2'){
  const json=JSON.stringify({
    asset:{version:'2.0'},buffers:[{byteLength:44}],
    bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:6}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3},{bufferView:1,componentType:5123,type:'SCALAR',count:3}],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
    images:[{mimeType:'image/ktx2',uri}]
  })
  const n=Math.ceil(json.length/4)*4,b=Buffer.alloc(28+n+44)
  b.write('glTF')
  b.writeUInt32LE(2,4)
  b.writeUInt32LE(b.length,8)
  b.writeUInt32LE(n,12)
  b.write('JSON'+json.padEnd(n),16)
  b.writeUInt32LE(44,20+n)
  b.write('BIN',24+n)
  b.writeFloatLE(1,28+n+12)
  b.writeFloatLE(1,28+n+28)
  b.writeUInt16LE(1,28+n+38)
  b.writeUInt16LE(2,28+n+40)
  return b
}
function texture(){
  const b=Buffer.alloc(120)
  b.write('ab4b5458203230bb0d0a1a0a','hex')
  for(const field of [20,24,40])b.writeUInt32LE(1,field)
  b.writeBigUInt64LE(104n,80)
  b.writeBigUInt64LE(16n,88)
  return b
}

test('preview rejects external URIs, invalid chunks and truncated mipmaps',()=>{
  for(const uri of ['https://example.org/a.ktx2','../textures/../a.ktx2','../textures/%2Fa.ktx2'])
    assert.throws(()=>texturePaths(triangle(uri)))
  assert.throws(()=>texturePaths(triangle().subarray(0,-1)))
  assert.throws(()=>checkTexture(texture().subarray(0,-1)))
})

test('preview publishes complete known sets, versions textures and omits broken sets and symlinks',async t=>{
  const root=await mkdtemp(join(tmpdir(),'earth-preview-')),out=join(root,'web')
  t.after(()=>rm(root,{recursive:true,force:true}))
  const town='town-s0-continental',hall='barracks-s1-continental'
  await mkdir(join(root,'textures'))
  const file=join(root,'textures/a.ktx2')
  await writeFile(file,texture())
  for(const id of [town,hall,'private']){
    await mkdir(join(root,id))
    for(const level of [id,'lod1','lod2','lod3'])await writeFile(join(root,id,level+'.glb'),triangle())
  }
  const first=await publish(root,out)
  assert.deepEqual(first.ids,[town,hall])
  assert.deepEqual(await publish(root,out),first)
  await assert.rejects(readFile(join(out,first.version,'private/private.glb')))
  const next=texture()
  next[119]=1
  await writeFile(file,next)
  const second=await publish(root,out)
  assert.notEqual(first.version,second.version)
  assert.deepEqual(await readFile(join(out,second.version,'textures/a.ktx2')),next)
  const path=join(root,hall,'lod2.glb')
  await writeFile(path,'truncated')
  assert.deepEqual((await publish(root,out)).ids,[town])
  await rm(path)
  await symlink(join(root,town,'lod2.glb'),path)
  assert.deepEqual((await publish(root,out)).ids,[town])
  await rm(file)
  assert.deepEqual((await publish(root,out)).ids,[])
  assert.deepEqual(JSON.parse(await readFile(join(out,'index.json'))).ids,[])
})

test('all 15 ages resolve the matching continental set, including house variants',async()=>{
  const {assetId,styleIds}=await import('../web/building-assets.js')
  const ids=new Set()
  for(let epoch=1;epoch<=15;epoch++){
    const style=epoch<=5?0:epoch<=8?1:epoch<=11?2:3
    const buildings=[
      ...[0,1,2].map(id=>({type:'house',id,housing:1})),
      ...['town','capital','settlement','granary','barracks','temple','hospital','university','archery','stable','siege'].map(type=>({type,housing:2})),
      {type:'farm',housing:1},{type:'colosseum',arena:2}
    ]
    const loaded=buildings.map(row=>assetId(row,epoch))
    assert.deepEqual(loaded,styleIds(style))
    for(const id of loaded)ids.add(id)
    assert.equal(assetId({type:'house'},epoch),`house-s${style}-v1`)
    assert.equal(assetId({type:'town',housing:1},epoch),`town-s${style}`)
  }
  assert.equal(ids.size,64)
})

test('preview covers coastal buildings, compact foundations and workshop concepts',async()=>{
  const {previewIds,conceptIds,assetId,assetIds,compactIds}=await import('../web/building-assets.js')
  const ids=new Set(assetIds)
  for(const epoch of [3,7,10,15]){
    for(const type of ['archery','stable','siege']){
      assert.ok(compactIds.includes(assetId({type},epoch)))
      assert.ok(ids.has(assetId({type,housing:2},epoch)))
    }
    for(const type of ['wall','gate','tower','dock','alexandria','babel','ishtar','zeus','pharos'])
      assert.ok(ids.has(assetId({type},epoch)))
    assert.ok(compactIds.includes(assetId({type:'airfield'},epoch,{aviation:3})))
    for(const type of ['airfield','navalYard']){
      const id=assetId({type},epoch,{aviation:4})
      assert.ok(ids.has(id))
      assert.ok(id.includes(epoch===15?'-s3':'-s2'))
    }
  }
  assert.equal(ids.size,104+compactIds.length)
  assert.equal(conceptIds.length,17)
  for(const type of conceptIds){
    assert.equal(assetId({type},15),null)
    ids.add(type)
  }
  assert.equal(ids.size,121+compactIds.length)
  assert.equal(previewIds.length,ids.size)
  assert.deepEqual(new Set(previewIds),ids)
})

test('host watcher waits for all levels and retains the last valid model on failure',async t=>{
  const {scan,update}=await import('../tools/assets/watch-buildings.mjs')
  const root=await mkdtemp(join(tmpdir(),'earth-watch-')),target=join(root,'packed')
  t.after(()=>rm(root,{recursive:true,force:true}))
  const id='airfield-s3-continental',dir=join(root,id,'export')
  await mkdir(dir,{recursive:true})
  await mkdir(target)
  const files=[id,'lod1','lod2','lod3'].map(name=>name+'.glb')
  for(const name of files.slice(0,3))await writeFile(join(dir,name),triangle())
  assert.equal((await scan(root)).size,0)
  await writeFile(join(dir,files[3]),triangle())
  const entries=[...await scan(root)]
  assert.equal(entries.length,1)
  const encode=async(input,out)=>{
    await mkdir(join(out,id),{recursive:true})
    await mkdir(join(out,'textures'))
    await writeFile(join(out,'textures/a.ktx2'),texture())
    for(const name of files)await writeFile(join(out,id,name),await readFile(join(input,id,'export',name)))
  }
  await update(root,target,'',entries,encode)
  const live=join(target,id,files[0])
  assert.deepEqual(await readFile(live),triangle())
  await writeFile(join(dir,files[0]),triangle('../textures/b.ktx2'))
  await assert.rejects(update(root,target,'',[...await scan(root)],encode),/ENOENT/)
  assert.deepEqual(await readFile(live),triangle())
  await writeFile(join(dir,files[0]),triangle())
  await assert.rejects(update(root,target,'',entries,encode),/changed during packing/)
  assert.deepEqual(await readFile(live),triangle())
})

test('actor import ignores incomplete, test and linked exports',async t=>{
  const {scan}=await import('../tools/assets/watch-actors.mjs')
  const root=await mkdtemp(join(tmpdir(),'actors-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  for(const id of ['horse','probe-horse','broken']){
    const dir=join(root,id,'export')
    await mkdir(dir,{recursive:true})
    for(const file of [id+'.glb','lod1.glb','einheit.json'])await writeFile(join(dir,file),'x')
    if(id==='broken')await symlink(join(dir,'lod1.glb'),join(dir,'lod2.glb'))
    else await writeFile(join(dir,'lod2.glb'),'x')
  }
  assert.deepEqual([...await scan(root)].map(([key])=>key),['einheiten/horse'])
})

test('actor releases preserve previous models on bad texture and concurrent changes',async t=>{
  const {scan,refresh}=await import('../tools/assets/watch-actors.mjs')
  const root=await mkdtemp(join(tmpdir(),'actors-')),target=join(root,'_actors')
  t.after(()=>rm(root,{recursive:true,force:true}))
  await mkdir(target)
  for(const name of ['pack-units.py','pack-figures.py'])await writeFile(join(root,name),'')
  const dir=join(root,'guard','export')
  await mkdir(dir,{recursive:true})
  const file=join(dir,'guard.glb')
  await writeFile(file,'v1')
  await writeFile(join(dir,'figur.json'),'{}')
  const index=async()=>JSON.parse(await readFile(join(target,'public/index.json'))).version
  const pack=async(_,src,out)=>{
    const dest=join(out,'figuren'),mode=await readFile(join(src,'guard/export/guard.glb'),'utf8')
    await writeFile(join(dest,'figuren.json'),'{"guard":[3,2,1]}')
    const data=triangle('unused'),doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)))
    doc.nodes=[0,1,2].map(n=>({name:'lod'+n}))
    doc.extras={gelenke:{}}
    doc.images=['color','normal','surface'].map(k=>({uri:'guard-'+k+'.ktx2',mimeType:'image/ktx2'}))
    for(const image of doc.images)await writeFile(join(dest,image.uri),mode==='bad'?texture().subarray(0,100):texture())
    const text=JSON.stringify(doc),n=Math.ceil(text.length/4)*4
    const bytes=Buffer.concat([data.subarray(0,20),Buffer.from(text.padEnd(n)),data.subarray(-52)])
    bytes.writeUInt32LE(n,12)
    bytes.writeUInt32LE(bytes.length,8)
    await writeFile(join(dest,'guard.glb'),bytes)
    if(mode==='race')await writeFile(file,'v2')
  }
  const run=async()=>refresh(root,target,root,'',await scan(root),pack)
  assert.equal((await run()).size,1)
  const first=await index()
  for(const mode of ['bad','race']){
    await writeFile(file,mode)
    assert.equal((await run()).size,0)
    assert.equal(await index(),first)
  }
  assert.equal((await run()).size,1)
  assert.notEqual(await index(),first)
  assert.deepEqual(await readFile(join(target,'public',first,'figuren/guard-color.ktx2')),texture())
})

test('actor preview pins one release and respects opt-out and manual installs',async t=>{
  const {actorBase}=await import('../web/actor-preview.js')
  const version='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
  const original=globalThis.location
  t.after(()=>{if(original)globalThis.location=original;else delete globalThis.location})
  globalThis.location={search:'?modelle=0'}
  let data={version}
  const request=t.mock.method(globalThis,'fetch',async()=>Response.json(data))
  assert.equal(await actorBase(),null)
  assert.equal(request.mock.callCount(),0)
  location.search=''
  assert.equal(await actorBase(),'/actor-preview/'+version+'/')
  data={version:'../invalid'}
  assert.equal(await actorBase(),null)
  location.search='?modelle=1'
  assert.equal(await actorBase(),'/modelle/')
})
