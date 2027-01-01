export const planetRadii=[2048,4096,12000]
const prefix='earth-planet-match:'
const storageKey=room=>prefix+room

export function readSession(room){
  try{
    const raw=sessionStorage.getItem(storageKey(room))
    if(!raw)return null
    const parsed=JSON.parse(raw)
    if(parsed?.room===room&&typeof parsed.token==='string'&&parsed.token)return parsed
  }catch{}
  return null
}

export function writeSession(room,token,seat,seed,radius,profile){
  try{sessionStorage.setItem(storageKey(room),JSON.stringify({room,token,seat,seed,radius,profile}))}catch{}
}

export function clearSession(room){
  if(!room)return
  try{sessionStorage.removeItem(storageKey(room));sessionStorage.removeItem('earth-planet-groups:'+room)}catch{}
}


// Only expose display metadata to the menu. Seat credentials stay in this tab.
export function availableMatches(){
  const matches=[]
  try{
    for(let i=0;i<sessionStorage.length;i++){
      const key=sessionStorage.key(i)
      if(!key?.startsWith(prefix))continue
      const room=key.slice(prefix.length)
      if(!/^[A-Za-z0-9_-]{1,48}$/.test(room))continue
      const entry=readSession(room)
      if(!entry||![0,1].includes(entry.seat)||entry.seed!==(entry.seed>>>0))continue
      const radius=planetRadii.includes(entry.radius)?entry.radius:2048
      matches.push({room,seed:entry.seed,seat:entry.seat,radius,profile:entry.profile==='EE'?'EE':'AoC'})
    }
  }catch{}
  return matches
}
