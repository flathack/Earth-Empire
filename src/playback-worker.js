import {parentPort,workerData} from 'node:worker_threads'
import {checksum,replayCursor} from './replay.js'
import {playerView} from './visibility.js'

const {log,player,end,hash}=workerData
const start=log.initial.game.tick
const seek=replayCursor(log,12)
let tick=start,speed=0,timer,serial=0,deadline=0

function show(){
  const {game,fog,index,check}=seek(tick)
  if(tick===end){
    speed=0
    if(checksum(game)!==hash||index!==log.orders.length||check!==log.checks.length)
      throw Error('Replay final state mismatch')
  }
  const packet={type:'playback',start,end,speed,game:playerView(game,player,fog[player])}
  parentPort.postMessage({serial,packet})
  if(speed){
    const now=performance.now()
    deadline=Math.max(now,deadline+100/speed)
    timer=setTimeout(()=>{tick++;show()},deadline-now)
  }
}

parentPort.on('message',({serial:id,speed:rate,tick:target})=>{
  clearTimeout(timer)
  speed=rate
  serial=id
  deadline=performance.now()
  if(target!==undefined)tick=target
  show()
})
show()
