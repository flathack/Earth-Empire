// node tools/bench-harvest.mjs [output.json]
// Compare the same script and starting conditions across engine revisions.
// These scenario measurements are not observations from the original games.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import {dirname} from 'node:path'
import {command,createGame,step} from '../src/sim.js'

const ticksPerSecond=10,seed=42
const plain=process.argv.includes('--plain')
const revised=process.argv.includes('--reference')
const startEpoch=plain?1:3
const goods=plain
  ?{berries:'food',tree:'wood',gold:'gold',iron:'iron',stone:'stone'}
  :{berries:'food',farm:'food',tree:'wood',gold:'gold',iron:'iron',stone:'stone'}
const point=e=>[e.x,e.z]

function measure(profile,mapType,kind){
  const game=createGame(2,{profile,startEpoch,mapType,seed:mapType==='plains'?seed:undefined})
  if(revised)game.footPace=3
  if(process.argv.includes('--legacy'))delete game.harvest
  const worker=game.entities.find(e=>e.owner===0&&e.type==='villager')
  const issue=cmd=>assert.equal(command(game,0,{ids:[worker.id],...cmd}),null)
  function build(kind,x){
    issue({type:'build',kind,x,z:16})
    const site=game.entities.at(-1)
    for(let i=0;i<600&&site.buildLeft;i++)step(game)
    assert.equal(site.buildLeft,0,'setup stalled at '+kind)
    return site
  }
  // No construction costs or travel to the building site in the harvest clock.
  // For natural deposits, keep the actual starting distance and path obstacles.
  const depot=kind==='farm'?build('granary',10):game.entities.find(e=>e.owner===0&&e.type==='town')
  const source=kind==='farm'?build('farm',14):game.entities.find(e=>e.type===kind)
  const resource=goods[kind],player=game.players[0]
  const stockRemaining=()=>game.entities.reduce((sum,e)=>sum+(e.type===kind?e.hp:0),0)
  const startStock=player[resource],startHp=stockRemaining()
  const run={profile,mapType,kind,resource,worker:point(worker),source:point(source),
    depot:point(depot),setupTicks:game.tick,startStock,samples:[]}
  issue({type:'gather',target:source.id})
  const ticks={outbound:0,inbound:0,work:0,delivery:0,idle:0}
  let delivered=0
  for(let t=1;t<=300*ticksPerSecond;t++){
    const {x,z,load=0}=worker,effort=worker.order?.effort,stock=player[resource]
    step(game)
    const cargo=worker.load??0
    if(player[resource]!==stock){
      assert.ok(load>0&&cargo===0)
      delivered+=load
      ticks.delivery++
      run.firstDeliveryTick??=t
    }else if(worker.x!==x||worker.z!==z){
      ticks[load?'inbound':'outbound']++
    }else if(cargo>load||worker.order?.effort!==undefined&&worker.order.effort!==effort){
      ticks.work++
    }else ticks.idle++
    if(t!==60*ticksPerSecond&&t!==300*ticksPerSecond)continue
    assert.ok(ticks.delivery>0,JSON.stringify(run))
    assert.equal(Object.values(ticks).reduce((a,b)=>a+b),t)
    if(kind==='farm')assert.equal(stockRemaining(),startHp)
    else assert.equal(delivered+cargo,startHp-stockRemaining())
    run.samples.push({seconds:t/ticksPerSecond,ticks:{...ticks},delivered,cargo,
      stock:player[resource],credited:player[resource]-startStock})
  }
  return run
}

const runs=[]
for(const profile of ['EE','AoC'])for(const mapType of ['river','plains'])
  for(const kind of Object.keys(goods))runs.push(measure(profile,mapType,kind))
const data={ticksPerSecond,startEpoch,plainsSeed:seed,...(plain||revised?{revised,plain}:{}),runs}
const sha256=createHash('sha256').update(JSON.stringify(data)).digest('hex')
const json=JSON.stringify({...data,sha256})+'\n'
const flags=new Set(['--legacy','--plain','--reference'])
const file=process.argv.slice(2).find(arg=>!flags.has(arg))
if(file){
  await mkdir(dirname(file),{recursive:true})
  await writeFile(file,json)
  console.log(file,sha256)
}else process.stdout.write(json)
