import {near as withinReach,transferOrigin} from '../web/landing.js'
import {botCommands} from './bot.js'
import {canTarget,playerView} from './visibility.js'
import {recordOrder} from './replay.js'

// Decisions are made once a simulation second, in stable seat order.
// Replay reads the accepted commands, never a new decision from the AI.
export function runComputers(data,command){
  const {game,fog,solo}=data
  if(game.tick%10!==0||(!solo&&!game.roles))return
  for(const seat of game.players.keys()){
    if(solo?seat!==1:game.roles[seat]!=='computer')continue
    // The AI uses unexplored cells to plan patrols even on a known map.
    const view=playerView(game,seat,fog[seat],false)
    for(const cmd of botCommands(view,seat)){
      // An earlier foundation in this same batch can relocate passengers.
      // Recheck only our own units before issuing the whole group order.
      if(cmd.type==='board'){
        const own=id=>game.entities.find(e=>e.id===id&&e.owner===seat)
        const ship=transferOrigin(game,own(cmd.target))
        if(!ship||!cmd.ids.map(own).every(e=>e&&withinReach(game.settings,ship,e)))continue
      }
      if(canTarget(game,fog[seat],cmd,seat)&&!command(game,seat,cmd))
        recordOrder(data,seat,null,cmd)
    }
  }
}
