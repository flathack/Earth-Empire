export const groupKeys='1234567890'

// The server supplies only contacts on the viewed body. Never prune another
// body's groups while the player is away.
export function groupSlots(room,seat){
  const key='earth-planet-groups:'+room
  const memory=new Map()
  let saved,last
  try{if(room)saved=JSON.parse(sessionStorage.getItem(key))}catch{}
  function persist(){
    if(!room)return
    try{
      const data=JSON.stringify({seat,bodies:Object.fromEntries(memory)})
      if(data!==last)sessionStorage.setItem(key,data)
      last=data
    }catch{}
  }
  function visit(body,units,limit){
    const live=new Set(units)
    const raw=memory.get(body)
    const slots=Array.from({length:groupKeys.length},(_,i)=>{
      const slot=raw?.[i]
      const ids=Array.isArray(slot?.ids)?[...new Set(slot.ids.filter(id=>live.has(id)))].slice(0,limit):[]
      if(!ids.length)return null
      return {ids,formation:['Line','Wedge','Box'].includes(slot.formation)?slot.formation:'Line'}
    })
    memory.set(body,slots)
    return slots
  }
  // Preserve unvisited bodies when changing another slot after a reload.
  if(saved?.seat===seat&&saved.bodies){
    for(const [id,slots] of Object.entries(saved.bodies))if(/^\d+$/.test(id))memory.set(Number(id),slots)
  }
  return {visit,persist}
}
