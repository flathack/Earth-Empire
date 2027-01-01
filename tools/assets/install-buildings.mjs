// Install only files required by the local building trial. Never replace the
// existing directory or expose unrelated source files under the web root.
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {assetIds} from '../../web/building-assets.js'

const source=process.argv[2]??'local/modelle/_spiel',target='web/modelle'
const signature=Buffer.from('ab4b5458203230bb0d0a1a0a','hex')
const models=[],textures=new Set()
await mkdir('build',{recursive:true})
const stage=await mkdtemp('build/buildings-')
try{
  for(const id of assetIds)for(const name of [id,'lod1','lod2','lod3']){
    const file=join(id,name+'.glb')
    const bytes=await readFile(join(source,file))
    if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||
        bytes.readUInt32LE(8)!==bytes.length||bytes.toString('ascii',16,20)!=='JSON')throw Error('Ungültige GLB '+file)
    const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
    if(!gltf.images?.length)throw Error('Keine Texturen in '+file)
    for(const {uri} of gltf.images){
      const texture=/^\.\.\/(textures\/[A-Za-z0-9_.-]+\.ktx2)$/.exec(uri)?.[1]
      if(!texture)throw Error('Unbekannter Texturpfad in '+file)
      textures.add(texture)
    }
    await mkdir(join(stage,id),{recursive:true})
    await writeFile(join(stage,file),bytes)
    models.push(file)
  }
  await mkdir(join(stage,'textures'))
  for(const file of textures){
    const bytes=await readFile(join(source,file))
    if(bytes.length<80||!bytes.subarray(0,12).equals(signature))throw Error('Ungültige KTX2 '+file)
    await writeFile(join(stage,file),bytes)
  }
  // Missing or malformed sources have failed before any live file changes.
  for(const file of [...textures,...models]){
    await mkdir(join(target,dirname(file)),{recursive:true})
    await rename(join(stage,file),join(target,file))
  }
  console.log(assetIds.length+' Gebäude und '+textures.size+' Texturen unter web/modelle. Aufruf mit ?modelle=1')
}finally{
  await rm(stage,{recursive:true,force:true})
}
