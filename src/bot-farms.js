import {kernel} from '../web/kernel.js'
import {isGenerated,landSegment} from '../web/terrain-rules.js'
import {visionAt} from './visibility.js'
import {availableWorker} from './workforce.js'
import {checkSite,buildPrice} from '../web/construction.js'

// Plan enough room for at least two fields before committing the granary.
// A field must be in the depot's six-metre service area, on visible land.
function* plots(view,center,kind,entities){
  const field=kind==='farm',radius=field?4.5:8
  const count=!field&&isGenerated(view.settings)?12+160:12
  for(let i=0;i<count;i++){
    const angle=i*Math.PI/6
    const x=center.x+(i<12?radius*Math.cos(angle):kernel.granary_offset(i-12,0))
    const z=center.z+(i<12?radius*Math.sin(angle):kernel.granary_offset(i-12,1))
    if(visionAt(view,x,z)!=='2')continue
    if(checkSite(entities,center.owner,kind,{x,z},view.settings).error)continue
    if(i>=12&&!landSegment(view.settings,center,{x,z}))continue
    yield {x,z,i}
  }
}

function layout(view,center,entities){
  const sites=[...plots(view,center,'farm',entities)]
  const slots=kernel.farm_layout(sites.reduce((mask,p)=>mask|(1<<p.i),0))
  return sites.filter(p=>slots&(1<<p.i))
}

export const farmPairWood=p=>buildPrice('granary',p).wood+buildPrice('farm',p).wood

export function farmOrder(view,town,own,workers,resources,visible=[]){
  const granary=own.find(e=>e.type==='granary')
  const fields=granary?own.filter(e=>e.granary===granary.id):[]
  const berries=resources.filter(e=>e.type==='berries'&&Math.hypot(e.x-town.x,e.z-town.z)<=15)
  if(!granary&&berries.some(e=>e.hp>500))return
  const growers=workers.filter(w=>fields.some(f=>w.order?.target===f.id))
  if(growers.length>=Math.min(3,Math.max(1,Math.floor(workers.length/2))))return
  const available=workers.filter(w=>availableWorker(w)&&!growers.includes(w))
  const worker=available.find(w=>!w.order)??available.find(w=>berries.some(e=>w.order.target===e.id))??available[0]
  if(!worker)return
  const ids=[worker.id]
  if(granary){
    const free=fields.find(f=>!growers.some(w=>w.order.target===f.id))
    if(free)return {type:'gather',ids,target:free.id}
    const plot=layout(view,granary,view.entities)[0]
    if(plot)return {type:'build',ids,kind:'farm',x:plot.x,z:plot.z}
  }else if(view.players[town.owner].wood>=farmPairWood(view.players[town.owner])){
    for(const site of plots(view,town,'granary',view.entities)){
      if(site.i>=12&&visible.some(e=>e.type==='soldier'&&Math.hypot(site.x-e.x,site.z-e.z)<12))continue
      const future={...site,type:'granary',owner:town.owner,id:-1,hp:1}
      const space=layout(view,future,[...view.entities,future])
      if(space.length>=2)
        return {type:'build',ids,kind:'granary',x:site.x,z:site.z}
    }
  }
}
