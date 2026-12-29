// Feed both visibility implementations the same simulation trace. Compare
// complete seat-local fog (including memory) and the serialized game frames.
import {createGame,command,step} from '../src/sim.js'
import {updateVision,playerView} from '../src/visibility.js'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

for(const profile of ['EE','AoC'])for(const map of [{},{mapType:'plains',seed:42}]){
  const game=createGame(3,{profile,...map})
  const scout=game.entities.find(e=>e.type==='villager'&&e.owner===1)
  const origin={x:scout.x,z:scout.z}
  const hash=createHash('sha256')
  let fog
  for(let tick=0;tick<=400;tick++){
    if(tick===0||tick===200){
      const target=tick===0?{x:0,z:6}:origin
      assert.equal(command(game,1,{type:'move',ids:[scout.id],...target}),null)
    }
    game.teams=tick>=100&&tick<300?[0,0,2]:[0,1,2]
    if(tick===250)fog=JSON.parse(JSON.stringify(fog))
    fog=updateVision(game,fog)
    hash.update(JSON.stringify(fog))
    for(const [seat,view] of fog.entries()){
      hash.update(JSON.stringify(playerView(game,seat,view)))
    }
    if(tick<400)step(game)
  }
  console.log(profile,map.mapType??'river',hash.digest('hex'))
}
