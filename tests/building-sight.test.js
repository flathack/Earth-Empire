import test from 'node:test'
import assert from 'node:assert/strict'
import {canTarget,playerView,seesContact,updateVision} from '../src/visibility.js'
import {sightBonus,sightRadius} from '../web/building-stats.js'
import {sightOutline} from '../web/sight.js'
import {terrainSite,terrainHeight,worldSize} from '../web/terrain-rules.js'
import {footprint} from '../web/construction.js'

const lamps=['oilLamp','lantern','gasLamp']
const radii={house:1.65,farm:1.65,granary:1.65,university:2,barracks:2,archery:2,dock:2,settlement:3,town:3,capital:3}
function measure(settings,building,tier){
  const source={id:1,owner:0,hp:1,...building}
  const {type,x,z}=source,width=worldSize(settings)
  const players=[{tech:lamps.slice(0,tier)},{}]
  const game={settings,entities:[source],players}
  const [fog]=updateVision(game)
  const extra=sightBonus(players[0]),r=sightRadius(type,extra)
  assert.equal(extra,tier)
  const outline=sightOutline(x,z,r,width)
  const rows=new Map()
  // Scan the polygon across the centre of each row. Its interior must be
  // exactly the server mask of this one source, even on a clipped edge.
  for(const [i,[col,row]] of outline.entries()){
    const [nextCol,nextRow]=outline[(i+1)%outline.length]
    if(row===nextRow)continue
    assert.equal(col,nextCol)
    const key=Math.min(row,nextRow)
    if(!rows.has(key))rows.set(key,[])
    rows.get(key).push(col)
  }
  let cells=0,inside,outside
  for(let row=0;row<100;row++){
    const [left,right]=rows.get(row)??[]
    for(let col=0;col<100;col++){
      const expected=col>=left&&col<right
      assert.equal(fog.vision[row*100+col]==='2',expected)
      const point={x:(col-49.5)*width/100,z:(row-49.5)*width/100}
      assert.equal(seesContact(source,point,extra,settings),expected)
      if(expected){cells++;inside=point}
      else if(inside&&!outside)outside=point
    }
  }
  game.entities.push({id:2,owner:1,type:'soldier',hp:1,...inside},{id:3,owner:1,type:'soldier',hp:1,...outside})
  assert.equal(canTarget(game,fog,{type:'attack',target:2}),true)
  assert.equal(canTarget(game,fog,{type:'attack',target:3}),false)
  assert.deepEqual(playerView(game,0,fog).entities.map(e=>e.id),[1,2])
  return cells
}
for(const profile of ['EE','AoC']){
  test(profile+' building sight at four research levels, by type and footprint',()=>{
    for(const [type,radius] of Object.entries(radii)){
      const large=type==='town'||type==='capital'
      const expected=large?[901,1009,1129,1257]:[441,529,613,709]
      const site={type,x:.93,z:20.13}
      assert.equal(footprint(site),radius)
      for(let tier=0;tier<=3;tier++){
        assert.equal(measure({profile},site,tier),expected[tier],type)
      }
    }
  })
  test(profile+' slope, construction, removal and clipped map boundaries',()=>{
    const settings={profile,mapType:'generated',terrainKind:2,mapPlayers:2,mapSize:2,seed:42}
    const low={type:'university',x:-61.36,z:30.16}
    const high={type:'university',x:19.76,z:42.64}
    assert.ok(terrainHeight(settings,high.x,high.z)-terrainHeight(settings,low.x,low.z)>15)
    for(const site of [low,high]){
      assert.ok(terrainSite(settings,site.x,site.z,footprint(site)))
      for(let tier=0;tier<=3;tier++){
        const cells=measure(settings,site,tier)
        assert.equal(cells,[101,121,145,169][tier])
        assert.equal(measure(settings,{...site,buildLeft:110,buildTotal:110},tier),cells)
      }
    }
    const edge={type:'university',x:-47.7,z:-47.7}
    for(let tier=0;tier<=3;tier++)assert.equal(measure({profile},edge,tier),[175,202,228,257][tier])
    const site={id:1,...low,planned:true,owner:0,hp:1,buildLeft:110}
    const game={settings,entities:[site],players:[{tech:lamps}]}
    const plans=updateVision(game)
    assert.equal(plans[0].vision,'0'.repeat(10000))
    delete site.planned
    const active=updateVision(game,plans)
    site.hp=0
    const lost=updateVision(game,active)
    assert.equal(lost[0].vision,active[0].vision.replaceAll('2','1'))
  })
}
