// The same browser checks run with the manual install and local Compose preview.
import {readFile} from 'node:fs/promises'
export async function actorIndex(origin,kind){
  const response=await fetch(origin+'/actor-preview/index.json',{cache:'no-store'})
  if(response.ok){
    const {version}=await response.json()
    if(/^[a-f0-9-]{36}$/.test(version)){
      const index=await fetch(origin+'/actor-preview/'+version+'/'+kind+'/'+kind+'.json')
      if(!index.ok)throw Error('Missing actor index: '+kind)
      return index.json()
    }
  }
  return JSON.parse(await readFile('web/modelle/'+kind+'/'+kind+'.json','utf8'))
}
