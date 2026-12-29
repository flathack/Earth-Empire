import {gunzipSync} from 'node:zlib'
// Like the browser, stamp commands with the latest live state received.
// Tests can override any field to exercise malformed packets.
export function orderSender(ws,receive) {
  let player, rules, tick
  ws.on('message', (raw,binary) => {
    const body=binary?gunzipSync(raw):raw
    const packet=JSON.parse(body)
    receive?.(packet,raw.length,body,binary)
    if(packet.type==='welcome')({player,rules,tick}=packet)
    if(packet.type==='state')tick=packet.game.tick
  })
  return msg => ws.send(JSON.stringify(msg.type==='command' ? {player,rules,tick,...msg} : msg))
}

// Installed by Playwright in the two tests with scripted pilots.
export function installPilot() {
  window.WebSocket=class extends WebSocket {
    constructor(...params){
      super(...params)
      window.pilotReady=false
      let player,rules,tick,seq
      this.addEventListener('message',event=>{
        const packet=JSON.parse(event.data)
        if(packet.type==='welcome')({player,rules,lastSeq:seq}=packet)
        if(packet.type==='state'){tick=packet.game.tick;window.pilotReady=true}
      })
      window.play=orders=>orders.forEach(cmd=>this.send(JSON.stringify({type:'command',player,rules,tick,seq:++seq,cmd})))
    }
  }
}
