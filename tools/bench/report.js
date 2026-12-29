import {readFile} from 'node:fs/promises'
const runs = [
  'hardware-nvidia_icd-three-gl', 'hardware-nvidia_icd-babylon-gl',
  'hardware-radeon_icd-three-gl', 'hardware-radeon_icd-babylon-gl',
  'hardware-radeon_icd-three-gpu', 'hardware-radeon_icd-babylon-gpu',
  'software-three-gl', 'software-babylon-gl'
]
for(const id of runs){
  const row=JSON.parse(await readFile('output/'+id+'.json','utf8'))
  if(row.id!==id || row.ms.length!==60 || !row.ms.every(t=>Number.isFinite(t)&&t>0)
    || row.triangles.join()!=='420,12152,267200')throw Error('Incomplete run: '+id)
  console.log(JSON.stringify(row,(_,v)=>typeof v==='number'?+v.toFixed(3):v))
}
