// Copy packed figures (tools/assets/pack-figures.py) into the web root for
// ?modelle=1. Every file is checked before the first one is replaced.
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const source=join(process.argv[2]??'local/modelle/_spiel','figuren'),target='web/modelle/figuren'
const signature=Buffer.from('ab4b5458203230bb0d0a1a0a','hex')
const list=JSON.parse(await readFile(join(source,'figuren.json'),'utf8')),ids=Object.keys(list)
await mkdir('build',{recursive:true})
const stage=await mkdtemp('build/figures-'),files=['figuren.json']
try{
  await writeFile(join(stage,'figuren.json'),JSON.stringify(list))
  for(const id of ids){
    if(!/^[a-z0-9-]+$/.test(id))throw Error('Ungültige Kennung '+id)
    const glb=await readFile(join(source,id+'.glb'))
    if(glb.length<20||glb.toString('ascii',0,4)!=='glTF'||glb.readUInt32LE(8)!==glb.length)throw Error('Ungültige GLB '+id)
    await writeFile(join(stage,id+'.glb'),glb)
    files.push(id+'.glb')
    for(const kind of ['color','normal','surface']){
      const name=`${id}-${kind}.ktx2`,bytes=await readFile(join(source,name))
      if(bytes.length<80||!bytes.subarray(0,12).equals(signature))throw Error('Ungültige KTX2 '+name)
      await writeFile(join(stage,name),bytes)
      files.push(name)
    }
  }
  await mkdir(target,{recursive:true})
  // The list goes last, so a running page never sees an id without files.
  for(const file of files.reverse())await rename(join(stage,file),join(target,file))
  console.log(ids.length+' Figuren unter web/modelle/figuren. Aufruf mit ?modelle=1')
}finally{
  await rm(stage,{recursive:true,force:true})
}
