// Each large live snapshot is a separate gzip member. Text, chat and replay
// must stay in arrival order while the previous member is being inflated.
export function stateCodec(){
  return typeof DecompressionStream==='function'?'gzip-1':undefined
}

const isStaticResource=e=>e?.owner===-1&&
  (e.type==='tree'||e.type==='stone'||e.type==='gold'||e.type==='iron')

// Reconstruct full entity snapshots when the server streams opt-in static
// resource deltas (`stateDelta: 1`). Unchanged resource objects retain their
// exact JS references and indices in O(changed) so view.js can patch in O(1).
export function createStateReconstructor(){
  let index=null,list=[],version=0
  return function apply(packet){
    if(packet?.type!=='state'||!packet.game||!Array.isArray(packet.game.entities))return packet
    const game=packet.game
    if(game.staticDelta){
      if(!index)throw Error('Missing static resource baseline')
      const {added,updated,removed}=game.staticDelta
      let changed=false
      for(const id of removed){
        const pos=index.get(id)
        if(pos===undefined)continue
        const last=list.pop()
        index.delete(id)
        if(pos<list.length){
          list[pos]=last
          index.set(last.id,pos)
        }
        changed=true
      }
      for(const e of updated){
        const pos=index.get(e.id)
        if(pos!==undefined)list[pos]=e
        else{
          index.set(e.id,list.length)
          list.push(e)
        }
        changed=true
      }
      for(const e of added){
        const pos=index.get(e.id)
        if(pos!==undefined)list[pos]=e
        else{
          index.set(e.id,list.length)
          list.push(e)
        }
        changed=true
      }
      if(changed)version++
      game.staticPatch=game.staticDelta
      delete game.staticDelta
      game.entities=game.entities.concat(list)
      game.staticVersion=version
      game.staticCount=list.length
      return packet
    }
    index=new Map()
    list=[]
    const dynamic=[]
    for(const e of game.entities){
      if(isStaticResource(e)){
        index.set(e.id,list.length)
        list.push(e)
      }else dynamic.push(e)
    }
    version++
    game.entities=dynamic.concat(list)
    game.staticVersion=version
    game.staticCount=list.length
    return packet
  }
}

export function receiveStates(socket,handle){
  let queue=Promise.resolve(),pending=0,failed=false
  const reconstruct=createStateReconstructor()
  function fail(){
    if(failed)return
    failed=true
    socket.close(4003,'State stream')
  }
  return ({data})=>{
    if(failed)return
    if(++pending>64)return fail()
    queue=queue.then(async()=>{
      if(failed||socket.readyState!==1)return
      const binary=typeof data!=='string'
      const text=binary?await new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).text():data
      const packet=reconstruct(JSON.parse(text))
      if(binary&&packet.type!=='state')throw Error('Unexpected binary packet')
      if(failed||socket.readyState!==1)return
      handle(packet)
      // Cumulative receipt after synchronous presentation. Never acknowledge
      // a replacement connection or a frame whose handler failed.
      if(packet.type==='state'&&Number.isSafeInteger(packet.receipt)&&packet.receipt%2===0&&socket.readyState===1)
        socket.send(JSON.stringify({type:'applied',receipt:packet.receipt}))
    }).catch(fail).finally(()=>{pending--})
    return queue
  }
}
