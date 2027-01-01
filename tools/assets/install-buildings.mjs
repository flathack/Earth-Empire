// Copy local building exports next to the web client for a trial in the game.
// node tools/assets/install-buildings.mjs [local/modelle]
import {copyFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {assetIds} from '../../web/building-assets.js'

const source=process.argv[2]??'local/modelle'
let missing=0
for(const id of assetIds){
  const target=join('web/modelle',id)
  await mkdir(target,{recursive:true})
  for(const name of [id,'lod1','lod2','lod3'])try{
    await copyFile(join(source,id,'export',name+'.glb'),join(target,name+'.glb'))
  }catch(error){missing++;console.error(error.message)}
}
console.log(`${assetIds.length*4-missing} GLB unter web/modelle. Aufruf mit ?modelle=1`)
process.exitCode=missing?1:0
