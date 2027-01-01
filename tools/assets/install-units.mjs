// Copy packed units (tools/assets/pack-units.py) into the web root for
// ?modelle=1. Only units that the game can show are installed, and every file
// is checked before the first one is replaced.
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {unitIds} from '../../web/unit-assets.js'

const source=join(process.argv[2]??'local/modelle/_spiel','einheiten'),target='web/modelle/einheiten'
const list=JSON.parse(await readFile(join(source,'einheiten.json'),'utf8')),ids=unitIds.filter(id=>id in list)
const missing=unitIds.filter(id=>!(id in list))
if(missing.length)console.warn('Ohne externes Modell: '+missing.join(', '))
await mkdir('build',{recursive:true})
const stage=await mkdtemp('build/units-'),files=['einheiten.json']
try{
  await writeFile(join(stage,'einheiten.json'),JSON.stringify(Object.fromEntries(ids.map(id=>[id,list[id]]))))
  for(const id of ids){
    const glb=await readFile(join(source,id+'.glb'))
    if(glb.length<20||glb.toString('ascii',0,4)!=='glTF'||glb.readUInt32LE(8)!==glb.length)throw Error('Ungültige GLB '+id)
    await writeFile(join(stage,id+'.glb'),glb)
    files.unshift(id+'.glb')
  }
  await mkdir(target,{recursive:true})
  // The index comes last, so it never names a file that is not there yet.
  for(const file of files)await rename(join(stage,file),join(target,file))
  console.log(ids.length+' Einheiten unter '+target+'. Aufruf mit ?modelle=1')
}finally{
  await rm(stage,{recursive:true,force:true})
}
