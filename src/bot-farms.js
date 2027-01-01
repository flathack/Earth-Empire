import {kernel} from '../web/kernel.js'
import {isGenerated,hasRiver,worldSize} from '../web/terrain-rules.js'
import {loadVision} from './visibility.js'
import {decide} from './planning.js'
import {footprint,housingVersion,isWalker,hasFieldSpace,buildPrice} from '../web/construction.js'

const point=e=>[e.x,e.z]

// Copy only the player's visible obstacles. Select the room before loading
// its fog because opening a generated terrain can grow the WASM memory.
function fieldSite(view,center,field,visible){
  const {entities,settings}=view,owner=center.owner
  const obstacles=[]
  for(const e of entities){
    if(!e.hp||e.planned&&e.owner!==owner)continue
    const walker=isWalker(e)
    if(walker&&e.owner===owner)continue
    obstacles.push([point(e),footprint(e),walker])
  }
  worldSize(settings)
  loadVision(view.vision)
  return decide(kernel.field_site,{
    center:point(center),tick:view.tick??0,field,generated:isGenerated(settings),river:hasRiver(settings),
    field_radius:footprint({type:'farm',owner,housing:housingVersion('farm',view.housing)}),
    granary_radius:footprint({type:'granary',owner,housing:housingVersion('granary',view.housing)}),
    obstacles,stores:field?entities.filter(e=>hasFieldSpace(entities,e,owner)).map(point):[],
    soldiers:visible.filter(e=>e.type==='soldier').map(point)
  })
}

export const farmPairWood=p=>buildPrice('granary',p).wood+buildPrice('farm',p).wood

export function farmOrder(view,town,own,workers,resources,visible=[]){
  const granary=own.find(e=>e.type==='granary')
  const player=view.players[town.owner]
  const job=decide(kernel.farm_plan,{
    granary:!!granary,wood:player.wood,pair_price:farmPairWood(player),
    fields:granary?own.filter(e=>e.granary===granary.id).map(f=>f.id):[],
    berries:resources.filter(e=>e.type==='berries').map(e=>({
      id:e.id,distance:Math.hypot(e.x-town.x,e.z-town.z),remaining:e.hp
    })),
    workers:workers.map(w=>({
      id:w.id,target:w.order?.target,idle:!w.order,loaded:!!w.load,
      delivered:w.order?.type==='gather'&&w.order.returning===false
    }))
  })
  if(!job)return
  const ids=[job.worker]
  if(job.kind==='gather')return {type:'gather',ids,target:job.target}
  const site=fieldSite(view,granary??town,job.kind==='farm',visible)
  if(site)return {type:'build',ids,kind:job.kind,x:site[0],z:site[1]}
}
