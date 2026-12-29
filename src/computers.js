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
      if(canTarget(game,fog[seat],cmd,seat)&&!command(game,seat,cmd))
        recordOrder(data,seat,null,cmd)
    }
  }
}
