import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {assetIds} from '../web/building-assets.js'

test('building installer validates the entire trial before updating local files',async t=>{
  const cwd=await mkdtemp(join(tmpdir(),'earth-buildings-'))
  t.after(()=>rm(cwd,{recursive:true,force:true}))
  const tool=fileURLToPath(new URL('../tools/assets/install-buildings.mjs',import.meta.url))
  const run=()=>spawnSync(process.execPath,[tool,'source'],{cwd,encoding:'utf8'})
  const json=JSON.stringify({images:[{uri:'../textures/stone.ktx2'}]})
  const glb=Buffer.alloc(20+json.length)
  glb.write('glTF')
  glb.writeUInt32LE(2,4)
  glb.writeUInt32LE(glb.length,8)
  glb.writeUInt32LE(json.length,12)
  glb.write('JSON'+json,16)
  for(const id of assetIds){
    const dir=join(cwd,'source',id)
    await mkdir(dir,{recursive:true})
    for(const name of [id,'lod1','lod2','lod3'])await writeFile(join(dir,name+'.glb'),glb)
  }
  const target=join(cwd,'web/modelle'),first=join(target,assetIds[0],'lod1.glb')
  await mkdir(join(target,assetIds[0]),{recursive:true})
  await writeFile(first,'previous')
  await writeFile(join(target,'notes.txt'),'local')
  await writeFile(join(cwd,'source/private.txt'),'private')
  await mkdir(join(cwd,'source/textures'))
  const file=join(cwd,'source/textures/stone.ktx2')
  assert.notEqual(run().status,0)
  await writeFile(file,Buffer.alloc(80))
  assert.notEqual(run().status,0)
  assert.equal(await readFile(first,'utf8'),'previous')
  const texture=Buffer.alloc(80)
  texture.write('ab4b5458203230bb0d0a1a0a',0,'hex')
  await writeFile(file,texture)
  const result=run()
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(await readFile(first),glb)
  assert.deepEqual(await readFile(join(target,'textures/stone.ktx2')),texture)
  assert.equal(await readFile(join(target,'notes.txt'),'utf8'),'local')
  await assert.rejects(readFile(join(target,'private.txt')),{code:'ENOENT'})
})
