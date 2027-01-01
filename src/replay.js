import {createHash} from 'node:crypto'
import {command,legacyDockCommand,step} from './sim.js'
import {updateVision,canTarget} from './visibility.js'

import {rules} from '../web/protocol.js'
export {rules}
const copy=value=>JSON.parse(JSON.stringify(value))
export const checksum=game=>createHash('sha256').update(JSON.stringify(game)).digest('hex')

export function recordFrom(game,fog){
  return {rules,initial:copy({game,fog}),orders:[],checks:[]}
}

// Persist only accepted simulation inputs. Login keys and socket data are excluded.
export function recordOrder(data,player,seq,cmd){
  const {type,ids,target,kind,x,z,append,heading,engage}=cmd
  const order=type==='build'&&cmd.runway?{type,ids,kind,x,z,append,runway:cmd.runway}:
    type==='palisades'||type==='recon'?{type,ids,version:cmd.version}:
    type==='cancelFlight'?{type,ids,version:cmd.version,upgrade:cmd.upgrade,finish:cmd.finish}:
    type==='dispatch'?{type,ids,x,z,plane:cmd.plane}:
    type==='recall'?{type,ids,plane:cmd.plane}:
    type==='trainFive'||type==='dequeue'?cmd:
    type==='wallLine'?{type,ids,x,z,append,version:cmd.version,endX:cmd.endX,endZ:cmd.endZ}:
    type==='diplomacy'?{type,version:cmd.version,mask:cmd.mask,gifts:cmd.gifts}:
    type==='tribute'?{type,gifts:cmd.gifts}:{type,ids,target,kind,x,z,append,heading,engage}
  if(type==='build'&&cmd.siteTurn)order.siteTurn=cmd.siteTurn
  data.replay.orders.push({tick:data.game.tick,player,seq,cmd:copy(order)})
}
export function checkpoint(data){
  if(data.game.tick%100===0||data.game.winner!=null)
    data.replay.checks.push({tick:data.game.tick,hash:checksum(data.game)})
}

// Two AoC builds used the same replay revision but different hospital
// prices. Probe only the next checkpoint interval on a private copy. Never
// change the log, call the observer or relax the real cursor's hash checks.
function dockCommand(log,index,check,game,fog){
  const next=log.checks[check]
  if(game.settings?.profile!=='AoC'||game.faith!==2||game.transport!==2||
    game.heroes!==undefined||!next||next.tick<=game.tick||next.tick-game.tick>100)return command
  function matches(issue){
    const trial=copy({game,fog})
    let i=index
    while(trial.game.tick<next.tick){
      if(trial.game.winner!=null)return false
      while(log.orders[i]?.tick===trial.game.tick){
        const {player,cmd}=log.orders[i++]
        const apply=cmd.kind==='spaceDockRepair'?issue:command
        if(!canTarget(trial.game,trial.fog[player],cmd,player)||apply(trial.game,player,cmd))return false
      }
      step(trial.game)
      trial.fog=updateVision(trial.game,trial.fog)
    }
    return checksum(trial.game)===next.hash
  }
  return !matches(command)&&matches(legacyDockCommand)?legacyDockCommand:command
}

// A cursor owns its simulation. A checkpoint is tested before commands
// issued at that tick, exactly as on the server. Cache only resolved ticks.
export function replayCursor(log,cacheSize=0){
  if(log.rules!==rules)throw Error('Unsupported rules version')
  const start=log.initial.game.tick
  const snapshots=new Map(),dockPrices=new Map()
  let game,fog,index,check
  function restore(snapshot){
    ;({game,fog,index,check}=copy(snapshot))
  }
  function apply(){
    if(log.checks[check]?.tick===game.tick){
      if(checksum(game)!==log.checks[check++].hash)throw Error('State mismatch at tick '+game.tick)
    }
    while(log.orders[index]?.tick===game.tick){
      const {player,cmd}=log.orders[index++]
      let issue=command
      if(cmd.kind==='spaceDockRepair'){
        if(!dockPrices.has(check))dockPrices.set(check,dockCommand(log,index-1,check,game,fog))
        issue=dockPrices.get(check)
      }
      if(!canTarget(game,fog[player],cmd,player)||issue(game,player,cmd))throw Error('Invalid order at tick '+game.tick)
    }
  }
  return function seek(endTick,afterStep){
    if(!Number.isSafeInteger(endTick)||endTick<start)throw Error('Invalid end tick')
    let best=game&&game.tick<=endTick?game.tick:-1
    for(const tick of snapshots.keys())if(tick<=endTick&&tick>best)best=tick
    if(best===-1){
      restore({...log.initial,index:0,check:0})
      apply()
    }else if(best!==game.tick)restore(snapshots.get(best))
    while(game.tick<endTick){
      if(game.winner!=null)throw Error('Replay continues after victory')
      step(game)
      fog=updateVision(game,fog)
      afterStep?.(game)
      apply()
      if(cacheSize&&game.tick%200===0){
        snapshots.set(game.tick,copy({game,fog,index,check}))
        if(snapshots.size>cacheSize)snapshots.delete(snapshots.keys().next().value)
      }
    }
    return {game,fog,index,check}
  }
}

export function replay(log,endTick,afterStep){
  return replayCursor(log)(endTick,afterStep).game
}
