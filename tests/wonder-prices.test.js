import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {advancement} from '../web/epochs.js'

const metals={babel:'gold',ishtar:'iron',zeus:'iron',alexandria:'gold',pharos:'iron',colosseum:'gold'}
const resources=['food','wood','stone','gold','iron']
const stock=p=>resources.map(key=>p[key])
const build=(kind,x=-23.83720930232552,z=9.883720930232684)=>({type:'build',kind,x,z,ids:[3]})
const abandon=site=>({type:'abandon',ids:[site.id]})
function charge(game,kind,x){
  const player=game.players[0],before=stock(player)
  assert.equal(command(game,0,build(kind,x)),null)
  const after=stock(player)
  assert.deepEqual(before.map((v,i)=>v-after[i]),[0,500,500,metals[kind]==='gold'?500:0,metals[kind]==='iron'?500:0])
  return game.entities.at(-1)
}

for(const [profile,max] of [['EE',14],['AoC',15]]){
  test(profile+' wonder prices across all start, current and final epochs',()=>{
    for(let startEpoch=1;startEpoch<=max;startEpoch++){
      for(let endEpoch=startEpoch;endEpoch<=max;endEpoch++){
        const game=createGame(2,{profile,startEpoch,endEpoch,stock:'deathmatch'})
        const player=game.players[0],before=stock(player)
        for(let epoch=startEpoch;epoch<=endEpoch;epoch++){
          // Isolate the pricing query from the cost of advancing the town.
          player.epoch=epoch
          for(const kind of Object.keys(metals)){
            if(epoch<3||epoch===startEpoch&&epoch<14){
              assert.equal(command(game,0,build(kind)),'epoch')
            }else{
              const first=charge(game,kind)
              const second=charge(game,kind,-3.125)
              for(const site of [second,first])assert.equal(command(game,0,abandon(site)),null)
            }
            assert.deepEqual(stock(player),before)
          }
        }
      }
    }
  })

  test(profile+' a completed wonder does not raise the price of another copy',()=>{
    for(const kind of Object.keys(metals)){
      const game=createGame(2,{profile,startEpoch:max,stock:'deathmatch'})
      const first=charge(game,kind)
      for(let i=0;i<2000&&first.buildLeft;i++)step(game)
      assert.equal(first.buildLeft,0)
      assert.equal(first.hp,3500)
      const second=charge(game,kind,-3.125)
      assert.equal(command(game,0,abandon(second)),null)
      assert.equal(command(game,0,abandon(first)),'site')
    }
  })

  test(profile+' partial wonder refunds across a live Copper to Bronze transition',()=>{
    const base=createGame(2,{profile,startEpoch:2,endEpoch:4,stock:'deathmatch'})
    const run=(game,n)=>{while(n--)step(game)}
    for(const [x,z] of [[-10,9],[-3,9],[4,9]]){
      assert.equal(command(base,0,{...build('barracks',x,z),ids:[4,5,6]}),null)
      run(base,250)
    }
    const advance={type:'advance',ids:[1]}
    assert.equal(command(base,0,advance),null)
    run(base,advancement(base.players[0],base.settings).ticks)
    assert.equal(base.players[0].epoch,3)
    for(const kind of Object.keys(metals)){
      const game=structuredClone(base),player=game.players[0]
      const site=charge(game,kind)
      assert.equal(command(game,0,advance),null)
      run(game,advancement(player,game.settings).ticks)
      assert.equal(player.epoch,4)
      assert.ok(site.buildLeft>0&&site.buildLeft<1800)
      const before=stock(player),unused=Math.floor(500*site.buildLeft/1800)
      assert.equal(command(game,0,abandon(site)),null)
      assert.deepEqual(stock(player).map((v,i)=>v-before[i]),resources.map(key=>
        ['wood','stone',metals[kind]].includes(key)?unused:0))
      assert.ok(command(game,0,abandon(site)))
    }
  })
}
