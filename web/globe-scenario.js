import {kernel,floatView} from './kernel.js'
import {say} from './locale.js'
import {planetRadii} from './planet-sessions.js'

// A solo layout on a spherical home planet. Rows are [tool, longitude,
// latitude] in millionths of a degree, as in crates/earth-sim. Rows 0 and 1 are
// the two starting positions.
const key='earth:globe-scenario:1'
const limit=66
const unit=Math.PI/180e6
const keys=['version','shape','title','profile','epoch','endEpoch','radius','seed','stock','rows']

export const vector=([,lon,lat])=>{
  const c=Math.cos(lat*unit)
  return [c*Math.sin(lon*unit),Math.sin(lat*unit),c*Math.cos(lon*unit)]
}
export const place=(tool,[x,y,z])=>[tool,Math.round(Math.atan2(x,z)/unit),Math.round(Math.atan2(y,Math.hypot(x,z))/unit)]
export const clearance=tool=>kernel.globe_scenario_radius(tool)

// 0 valid, 1 not entirely on land, 2 overlapping, 3 malformed.
export function checkRows(radius,seed,rows){
  if(rows.length>limit)return 3
  rows.forEach(([tool,lon,lat],i)=>kernel.globe_scenario_set(i,tool,lon,lat))
  return kernel.globe_scenario_check(radius,seed,rows.length)
}
export function starts(radius,seed){
  const ptr=kernel.globe_camps(0,radius,seed,2)
  if(!ptr)return null
  // Each camp is a 7 value header and 24 entities with 7 values.
  const data=floatView(ptr,350)
  const rows=[0,1].map(i=>place(i,data.slice(175*i,175*i+3)))
  return checkRows(radius,seed,rows)?null:rows
}
export function freshGlobe(seed=42){
  // Some seeds offer no dry ground for two camps. Take the next that does.
  for(;;seed=(seed+1)>>>0){
    const rows=starts(2048,seed)
    if(rows)return {version:1,shape:'globe',title:say('Mein Planet','My planet'),profile:'AoC',epoch:3,endEpoch:15,
      radius:2048,seed,stock:'river',rows}
  }
}
export function problem(code){
  return code===1?say('Hier ist nicht genug trockenes Land.','There is not enough dry land here.'):
    code===2?say('Hier steht schon etwas oder ein Startplatz ist zu nah.','Something is already here or a starting position is too close.'):
    say('Kugelszenario ungültig','Invalid globe scenario')
}
export function checkGlobe(draft){
  const fail=()=>{throw new RangeError(problem(3))}
  if(!draft||typeof draft!=='object'||Object.keys(draft).length!==keys.length||!keys.every(k=>Object.hasOwn(draft,k)))fail()
  const {version,shape,title,profile,epoch,endEpoch,radius,seed,stock,rows}=draft
  const last=profile==='AoC'?15:profile==='EE'?14:0
  if(version!==1||shape!=='globe'||typeof title!=='string'||title.length>80||!planetRadii.includes(radius)||
     seed!==seed>>>0||!['river','deathmatch'].includes(stock)||
     !Number.isInteger(epoch)||epoch<3||epoch>14||!Number.isInteger(endEpoch)||endEpoch<epoch||endEpoch>last||
     !Array.isArray(rows)||rows.length>limit||
     !rows.every(r=>Array.isArray(r)&&r.length===3&&r.every(n=>n===(n|0))))fail()
  const code=checkRows(radius,seed,rows)
  if(code)throw new RangeError(problem(code))
  return draft
}
export function saveGlobe(draft){
  localStorage.setItem(key,JSON.stringify(checkGlobe(draft)))
}
export function loadGlobe(){
  const raw=localStorage.getItem(key)
  return raw?checkGlobe(JSON.parse(raw)):null
}
// Opening message for the match server. Seat and room come from the server.
export const globeStart=({profile,epoch,endEpoch,radius,seed,stock,rows})=>({seed,radius,profile,epoch,end_epoch:endEpoch,
  setup:{deathmatch:stock==='deathmatch',speed:1},morale_mode:'scenario',solo:true,scenario:rows})
