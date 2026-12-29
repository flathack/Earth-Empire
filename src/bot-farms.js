import {visionAt} from './visibility.js'
import {availableWorker} from './workforce.js'
import {checkSite,buildingCosts} from '../web/construction.js'

// Plan enough room for at least two fields before committing the granary.
// A field must be in the depot's six-metre service area, on visible land.
function plots(view,center,kind,entities){
  const sites=[]
  const radius=kind==='farm'?4.5:8
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    const x=center.x+radius*Math.cos(angle),z=center.z+radius*Math.sin(angle)
    if(visionAt(view,x,z)!=='2')continue
    if(!checkSite(entities,center.owner,kind,{x,z},view.settings).error)sites.push({x,z})
  }
  return sites
}

export function farmOrder(view,town,own,workers,resources){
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
    const plot=plots(view,granary,'farm',view.entities)[0]
    if(plot)return {type:'build',ids,kind:'farm',...plot}
  }else if(view.players[town.owner].wood>=buildingCosts.granary.wood+buildingCosts.farm.wood){
    for(const site of plots(view,town,'granary',view.entities)){
      const future={...site,type:'granary',owner:town.owner,id:-1,hp:1}
      const space=plots(view,future,'farm',[...view.entities,future])
      if(space.some(p=>space.some(q=>Math.hypot(p.x-q.x,p.z-q.z)>4)))
        return {type:'build',ids,kind:'granary',...site}
    }
  }
}
