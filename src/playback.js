import {Worker} from 'node:worker_threads'
import {checksum} from './replay.js'

// Each viewer gets a private simulation. Bound concurrent workers across
// rooms and collapse pending seeks while the worker is computing a frame.
export function playbackService(){
  const viewers=new Map()
  function stop(socket){
    const session=viewers.get(socket)
    if(!session)return
    viewers.delete(socket)
    session.worker.terminate()
  }
  function request(socket,player,data,msg){
    const {game,replay:log}=data
    const {action,speed,tick}=msg
    function fail(){
      stop(socket)
      if(socket.readyState===1)socket.send(JSON.stringify({type:'playback',error:true}))
    }
    if(game.winner==null||data.lobby||!log)return fail()
    const active=viewers.get(socket)
    if(action==='stop'){stop(socket);return}
    if(action==='start'){
      if(active||viewers.size>=8)return fail()
      let worker
      try{
        worker=new Worker(new URL('./playback-worker.js',import.meta.url),{
          workerData:{log,player,end:game.tick,hash:checksum(game)}
        })
      }catch{return fail()}
      const session={worker,busy:true,pending:null,serial:0}
      viewers.set(socket,session)
      worker.on('message',({serial,packet})=>{
        if(viewers.get(socket)!==session||socket.readyState!==1)return
        // Ignore a timer frame posted just before the latest request.
        if(serial!==session.serial)return
        if(session.pending){
          worker.postMessage({...session.pending,serial:++session.serial})
          session.pending=null
          return
        }
        session.busy=false
        if(socket.bufferedAmount<512*1024||!packet.speed)socket.send(JSON.stringify(packet))
      })
      const failed=()=>{if(viewers.get(socket)===session)fail()}
      worker.on('error',failed)
      worker.on('exit',failed)
      return
    }
    if(!active)return fail()
    if(action==='seek'){
      if(!Number.isSafeInteger(tick)||tick<log.initial.game.tick||tick>game.tick)return fail()
    }else if(action==='play'){
      if(![.5,1,2,4].includes(speed))return fail()
    }else if(action!=='pause')return fail()
    // A speed change must not discard a seek waiting behind an expensive
    // reconstruction. Only a second seek supersedes its target.
    const command={tick:action==='seek'?tick:active.pending?.tick,
      speed:action==='play'?speed:0}
    if(active.busy)active.pending=command
    else{
      active.busy=true
      active.worker.postMessage({...command,serial:++active.serial})
    }
  }
  return {request,stop,active:socket=>viewers.has(socket)}
}
