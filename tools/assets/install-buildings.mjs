// Copy the packed buildings next to the web client for a trial in the game.
// node tools/assets/install-buildings.mjs [local/modelle/_spiel]
import {access,cp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {assetIds} from '../../web/building-assets.js'

const source=process.argv[2]??'local/modelle/_spiel',target='web/modelle'
const missing=[]
for(const id of assetIds)for(const name of [id,'lod1','lod2','lod3']){
  const file=join(source,id,name+'.glb')
  await access(file).catch(()=>missing.push(file))
}
if(missing.length){
  console.error('Es fehlen '+missing.join(', ')+'. Zuerst tools/assets/pack-buildings.py ausführen.')
  process.exitCode=1
}else{
  await rm(target,{recursive:true,force:true})
  await cp(source,target,{recursive:true})
  console.log(assetIds.length+' Gebäude unter web/modelle. Aufruf mit ?modelle=1')
}
