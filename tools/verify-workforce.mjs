import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {assignWork} from '../src/workforce.js'
import {advancement} from '../web/epochs.js'
import {barracksOptions,defaultTroop,startUpgrades} from '../web/army.js'

// Order streams captured from d1b50c7. Run this tool manually when
// checking a behavior-preserving port of the allocation rules.
const reference={
  EE:'c9ce9f72e7a46473f188313dee86ca208de8c748065381a9a5492780661cb4e2',
  AoC:'9451fa9108c6214055a4522bc0d06efa1aed10a793737c4c73d3ef9cbc48c977'
}
const kinds=['iron','gold','stone','tree','berries','fish']
const key={iron:'iron',gold:'gold',stone:'stone',berries:'food',farm:'food',tree:'wood'}
const rounds=2048
for(const profile of ['EE','AoC']){
  const stats={scenes:rounds,decisions:0,issued:0,switched:0,protected:0,fullMine:0,hidden:0,depleted:0}
  const hash=createHash('sha256')
  for(let seed=1;seed<=rounds;seed++){
    let state=seed
    function random(n){
      state^=state<<13;state^=state>>>17;state^=state<<5
      return (state>>>0)%n
    }
    const pick=list=>list[random(list.length)]
    const stock=()=>pick([0,5,50,100,150,300,450,1000,2500])+random(4)*.25
    const player=random(2),settings={profile,startEpoch:1,endEpoch:profile==='EE'?14:15,worldLimit:400}
    const p={epoch:1+random(settings.endEpoch),researched:!!random(2),food:stock(),wood:stock(),stone:stock(),gold:stock(),iron:stock()}
    p.upgrades=startUpgrades(profile,Math.max(1,p.epoch-random(3)))
    const troop=defaultTroop(profile,p),offers=barracksOptions(profile,p).upgrade
    const players=[null,null];players[player]=p
    const town={type:'town',id:1,owner:player,hp:500,x:1.75,z:2.5,queue:random(2)?[{kind:'villager'}]:[]}
    const barracks=Array.from({length:random(3)},(_,i)=>({id:3+i,owner:player,type:'barracks',hp:100,queue:random(2)?[{kind:'soldier'}]:[]}))
    const troops=Array.from({length:random(6)},(_,i)=>({id:10+i,type:'soldier',owner:player,hp:100,unit:offers[0]?.previous??troop?.id}))
    const field={type:'farm',owner:player,id:6,hp:500,x:6,z:8}
    const entities=[town,field,...barracks,...troops]
    if(random(2))entities.push({type:'settlement',id:7,owner:player,hp:200,buildLeft:random(2)})
    const mine=pick(['iron','gold','stone'])
    const nodes=Array.from({length:seed%71===0?1024:8+random(25)},(_,i)=>({
      type:i<2?mine:i<7?kinds[i-2]:pick(kinds),id:10000-i,owner:-1,
      hp:i>=2&&random(6)===0?0:100,remembered:i>=2&&random(6)===0,
      x:town.x+(i===0?1:i===1?-1:random(12)),z:town.z+(i<2?0:random(12))
    }))
    entities.push(...nodes)
    const resources=nodes.filter(e=>!e.remembered)
    const eligible=new Set(resources.filter(e=>e.hp>0&&key[e.type]).map(e=>e.id))
    stats.hidden+=nodes.filter(n=>n.remembered).length
    stats.depleted+=nodes.filter(n=>!n.hp).length
    const workers=Array.from({length:seed%71===0?128:seed%3===0?10+random(18):random(26)},(_,i)=>{
      const w={id:100+i,type:'villager',owner:player,hp:100}
      const source=pick(nodes),mode=random(10)
      if(i<6&&seed%3===0)w.order={type:'gather',target:nodes[0].id}
      else if(mode===1)w.order={type:'build',target:town.id}
      else if(mode===2)w.order={type:'gather',target:field.id,returning:false}
      else if(mode===3)w.order={type:'gather',target:50000,returning:false}
      else if(mode>=4&&mode<=8){
        w.order={type:'gather',target:source.id}
        if(mode>=5)w.order.returning=mode===8
        if(mode>=7){w.load=1+random(10);w.resource=key[source.type]??'food'}
      }
      return w
    })
    if(seed%3===0)stats.fullMine++
    entities.push(...workers)
    const view={players,entities,settings}
    const plan={view,player,town,barracks,troops,workers,limit:4+random(14),troop,offers,next:advancement(p,settings)}
    for(let tick=0;tick<3;tick++){
      const orders=[]
      if(random(2))orders.push({type:'train',kind:'villager',ids:[town.id]})
      const reserved=workers.filter(w=>random(10)===0&&(!w.order||w.order.returning===false)&&!w.load).map(w=>w.id)
      if(reserved.length)orders.push({type:'build',kind:'barracks',ids:reserved})
      const original=orders.length
      assignWork({...plan,orders},p,resources)
      hash.update(JSON.stringify(orders)+'\n')
      const blocked=new Set(reserved)
      for(const w of workers)if(w.load||w.order&&(w.order.returning!==false||w.order.target===field.id))blocked.add(w.id)
      stats.protected+=blocked.size
      for(const {ids:[id],target} of orders.slice(original)){
        assert(!blocked.has(id)&&eligible.has(target))
        blocked.add(id)
        const worker=workers.find(w=>w.id===id)
        stats.issued++
        if(worker.order)stats.switched++
        worker.order={type:'gather',target}
      }
      stats.decisions++
      for(const w of workers){
        if(w.order?.type!=='gather'||random(3)===0)continue
        const resource=key[nodes.find(n=>n.id===w.order.target)?.type]
        if(!resource)continue
        p[resource]+=w.load??10
        w.order.returning=false
        w.load=0
      }
    }
  }
  console.log(profile,stats)
  assert.equal(hash.digest('hex'),reference[profile],profile+' allocation changed since d1b50c7')
}
