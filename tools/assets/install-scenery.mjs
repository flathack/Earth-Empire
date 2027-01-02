// Copy packed plants, resources, animals, ruins and wrecks
// (tools/assets/pack-units.py and pack-plants.py) into the web root for
// ?modelle=1. Every file is checked before the first one is replaced.
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {plantIds,sceneryIds} from '../../web/scenery.js'

const source=join(process.argv[2]??'local/modelle/_spiel','landschaft'),target='web/modelle/landschaft'
const read=async name=>JSON.parse(await readFile(join(source,name),'utf8'))
const parts=await read('teile.json'),plants=await read('pflanzen.json')
const missing=[...sceneryIds.filter(id=>!(id in parts)),...plantIds.filter(id=>!(id in plants))]
if(missing.length)console.warn('Ohne externes Modell: '+missing.join(', '))
const ids=sceneryIds.filter(id=>id in parts)
const files=[...ids.map(id=>id+'.glb'),'pflanzen.glb','laub.ktx2','rinde-farbe.ktx2','rinde-normal.ktx2']
await mkdir('build',{recursive:true})
const stage=await mkdtemp('build/scenery-')
try{
  for(const file of files){
    const data=await readFile(join(source,file))
    const valid=file.endsWith('.glb')?data.length>=20&&data.toString('ascii',0,4)==='glTF'&&data.readUInt32LE(8)===data.length
      :data.subarray(1,7).toString('latin1')==='KTX 20'
    if(!valid)throw Error('Ungültige Datei '+file)
    await writeFile(join(stage,file),data)
  }
  await writeFile(join(stage,'pflanzen.json'),JSON.stringify(plants))
  await writeFile(join(stage,'teile.json'),JSON.stringify(Object.fromEntries(ids.map(id=>[id,parts[id]]))))
  await mkdir(target,{recursive:true})
  // The indices come last, so they never name a file that is not there yet.
  for(const file of [...files,'pflanzen.json','teile.json'])await rename(join(stage,file),join(target,file))
  console.log(`${ids.length} Landschaftsteile und ${Object.keys(plants).length} Pflanzen unter ${target}. Aufruf mit ?modelle=1`)
}finally{
  await rm(stage,{recursive:true,force:true})
}
