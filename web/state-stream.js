// Each large live snapshot is a separate gzip member. Text, chat and replay
// must stay in arrival order while the previous member is being inflated.
export function stateCodec(){
  return typeof DecompressionStream==='function'?'gzip-1':undefined
}

export function receiveStates(socket,handle){
  let queue=Promise.resolve(),pending=0,failed=false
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
      const packet=JSON.parse(text)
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
