import {createHash} from 'node:crypto'
import {command,step} from './sim.js'
import {updateVision,canTarget} from './visibility.js'

export const rules='river-1'
const copy=value=>JSON.parse(JSON.stringify(value))
export const checksum=game=>createHash('sha256').update(JSON.stringify(game)).digest('hex')

export function recordFrom(game,fog){
  return {rules,initial:copy({game,fog}),orders:[],checks:[]}
}

// Persist only accepted simulation inputs. Login keys and socket data are excluded.
export function recordOrder(data,player,seq,cmd){
  const {type,ids,target,kind,x,z,append,heading,engage}=cmd
  data.replay.orders.push({tick:data.game.tick,player,seq,cmd:copy(type==='tribute'?{type,gifts:cmd.gifts}:{type,ids,target,kind,x,z,append,heading,engage})})
}
export function checkpoint(data){
  if(data.game.tick%100===0||data.game.winner!=null)
    data.replay.checks.push({tick:data.game.tick,hash:checksum(data.game)})
}

export function replay(log,endTick,afterStep){
  if(log.rules!==rules)throw Error('Unsupported rules version')
  const {game,fog:initialFog}=copy(log.initial)
  if(!Number.isSafeInteger(endTick)||endTick<game.tick)throw Error('Invalid end tick')
  let fog=initialFog, index=0, check=0
  for(;;){
    if(log.checks[check]?.tick===game.tick){
      if(checksum(game)!==log.checks[check++].hash)throw Error('State mismatch at tick '+game.tick)
    }
    while(log.orders[index]?.tick===game.tick){
      const {player,cmd}=log.orders[index++]
      if(!canTarget(game,fog[player],cmd)||command(game,player,cmd))throw Error('Invalid order at tick '+game.tick)
    }
    if(game.tick===endTick)return game
    if(game.winner!=null)throw Error('Replay continues after victory')
    step(game)
    fog=updateVision(game,fog)
    afterStep?.(game)
  }
}
