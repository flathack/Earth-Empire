import {hash} from './planet-biome.js'

// Time of day, season and weather. All values follow from the match seed
// and the simulated seconds, so every player, save and replay agrees.
export const DAY=960,YEAR=6,TILT=.41
const TAU=2*Math.PI
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
export const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

function drift(t,seed,lane){
  const i=Math.floor(t),u=smooth(0,1,t-i)
  return hash(i,lane,seed)*(1-u)+hash(i+1,lane,seed)*u
}

// Matches begin on a spring morning. Nights pass more quickly than days.
export function worldClock(seconds){
  const days=Math.max(0,seconds)/DAY+.36,day=days%1,a=TAU*(day-.5)
  const year=(Math.max(0,seconds)/DAY/YEAR+.16)%1
  return {days,day,hour:a-.45*Math.sin(a),year,
    // Zero at the equinoxes, highest in the northern summer at .25 + .125.
    declination:TILT*Math.sin(TAU*(year-.125)),
    season:Math.floor(year*4)}
}
// The sun in local axes: east, up and north. Latitude in radians.
export function sunAt({hour,declination},latitude){
  const sd=Math.sin(declination),cd=Math.cos(declination),sl=Math.sin(latitude),cl=Math.cos(latitude)
  return [-cd*Math.sin(hour),sl*sd+cl*cd*Math.cos(hour),cl*sd-sl*cd*Math.cos(hour)]
}
// The same sun in the axes of a planet whose poles lie on Y. At noon it
// stands above the meridian that faces +X.
export function planetSun({days,declination,hour}){
  const c=Math.cos(declination)
  return [c*Math.cos(hour),Math.sin(declination),c*Math.sin(hour)]
}

// Shares of snow cover, autumn colour and dry grass. Winter is .75 to 1.
export function seasonAt(year,latitude=.8){
  const local=latitude<0?(year+.5)%1:year,strength=smooth(.35,.75,Math.abs(latitude))
  const cold=(.5+.5*Math.cos(TAU*(local-.9)))
  return {
    snow:smooth(.72,.95,cold)*strength,
    autumn:smooth(.5,.62,local)*(1-smooth(.8,.9,local))*strength,
    dry:smooth(.28,.4,local)*(1-smooth(.52,.62,local)),
    cold
  }
}

// Temperate, winter, desert and jungle differ in how often a front brings
// rain, how strong it gets and whether it falls as snow.
const habits=[{wet:.56,heavy:.8},{wet:.47,heavy:.85},{wet:.86,heavy:.5},{wet:.45,heavy:1}]
export function weatherAt(seconds,seed,climate,cold=0,place=0){
  const t=seconds/190+place*.37,lane=40+climate
  const front=.72*drift(t,seed,lane)+.28*drift(t*3.1,seed,lane+10)
  return falling(front,{seconds,seed,climate,place,...habits[climate],freezing:climate===1||climate===0&&cold>.72})
}
// What a cloud front brings. A match starts with fair weather.
export function falling(front,{seconds,seed,climate,place=0,wet,heavy,freezing}){
  const t=seconds/190+place*.37,lane=40+climate,settled=smooth(70,240,seconds)
  const fall=smooth(wet,wet+.2,front)*heavy*settled
  const cloud=Math.max(fall,smooth(wet-.24,wet+.06,front)*.9*settled)
  const wind=.25+.6*drift(t*1.7,seed,lane+20)+.35*fall
  return {cloud,wind,rain:freezing?0:fall,snow:freezing?fall:0,
    fog:smooth(.68,.9,drift(t*.8,seed,lane+30))*(climate===2?.35:1)*(1-fall)*settled,
    storm:climate===1||climate===2||freezing?0:smooth(.72,.95,fall)}
}
// Snow lying on roofs, crowns and meadows. It builds up with every shower
// while it is cold, and thaws within minutes once the air warms up.
export function snowCover(seconds,seed,climate,latitude=.8){
  if(climate>1)return 0
  const {cold,snow}=seasonAt(worldClock(seconds).year,latitude),hold=70+430*smooth(.45,.9,cold)
  let fresh=0
  for(let k=1;k<=16;k++){
    const age=k*24-12
    if(age<seconds)fresh+=weatherAt(seconds-age,seed,climate,cold).snow*Math.exp(-age/hold)
  }
  return clamp((climate===1?.22+.6*smooth(.25,.8,cold):.9*snow)+fresh*.22)
}

// Two or three flickers within half a second, several seconds apart.
export function lightning(seconds,seed,storm){
  if(storm<=0)return 0
  const slot=Math.floor(seconds/4.3),start=hash(slot,91,seed)*3.6,age=seconds-slot*4.3-start
  if(hash(slot,92,seed)>.72*storm||age<0||age>.5)return 0
  return Math.exp(-age*9)*(.55+.45*Math.sign(Math.sin(age*46)))*storm
}
