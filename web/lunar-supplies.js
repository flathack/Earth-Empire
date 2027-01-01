import * as T from 'three'
import {structureBatch} from './structure-batch.js'
import {finish} from './house.js'

// Resources keep their server IDs, yield and 1 m collection footprint.
export function lunarSupply(body,kind){
  if(body.kind!=='Moon')return null
  return kind==='Tree'?'lumber':kind==='Berries'?'rations':null
}

const templates=new Map()
const alloy=new T.MeshStandardMaterial({vertexColors:true,metalness:.43,roughness:.48})
const black=0x323839,silver=0xc3c5bf,amber=0xf5a239
export function supplyModel(type,id){
  const key=type+':'+id%3
  if(!templates.has(key)){
    const b=structureBatch(alloy)
    const {box}=b
    // Skids and fork pockets beneath an aluminium pallet.
    for(const x of [-.61,0,.61])box(x,.066,0,.15,.15,1.02,black)
    box(0,.162,0,1.54,.065,1.06,silver)
    if(type==='lumber'){
      const wood=finish('wood')
      const tones=[0x9f653a,0xc58b50,0xe3b378,0xb88556,0xcc965c]
      const rows=6+id%3
      for(let y=0;y<rows;y++)for(let z=0;z<5;z++){
        const i=(y*3+z+id)%5
        box((i-2)*.012,.259+y*.136,(z-2)*.191,1.45,.129,.182,tones[i],wood)
      }
      const top=.196+rows*.136
      for(const x of [-.51,.51]){
        for(const z of [-.489,.489])box(x,top/2+.065,z,.078,top-.11,.023,amber)
        box(x,top,0,.078,.024,1,amber)
        for(const z of [-.512,.512])box(x,.38,z,.106,.12,.038,black)
      }
    }else{
      // Insulated ration cases with recessed handles and green inventory bands.
      for(let i=0;i<2;i++)for(let j=0;j<2;j++){
        const x=i*.75-.375,y=.46+.56*j
        box(x,y,0,.72,.515,1,0xdddcca)
        box(x,y+.194,0,.735,.044,1.012,black)
        box(x,y+.24,0,.74,.06,1.02,silver)
        box(x,y-.11,0,.73,.11,1.01,0x427b60)
        for(const z of [-.51,.51]){
          box(x,y+.055,z,.24,.082,.022,black)
          for(const s of [-1,1])box(x+s*.27,y+.16,z,.048,.155,.03,amber)
        }
      }
      for(const x of [-.375,.375])box(x,1.3,0,.15,.022,1,0x427b60)
    }
    const model=b.build(type)
    model.rotation.y=id%3*2.13
    templates.set(key,model)
  }
  return templates.get(key).clone()
}
