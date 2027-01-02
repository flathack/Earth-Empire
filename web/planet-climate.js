import {falling,seasonAt,smooth,worldClock} from './world-clock.js'

// Climate, weather and snow of a globe. Everything follows from the seed,
// the direction from the planet's centre and the simulated seconds.
const TAU=2*Math.PI
function corner(x,y,z,seed){
  let h=Math.imul(x,1597334677)^Math.imul(y,3812015801)^Math.imul(z,2798796415)^Math.imul(seed,2246822519)
  h=Math.imul(h^(h>>>16),0x7feb352d)
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return ((h^(h>>>16))>>>0)/4294967296
}
// Smooth value noise in body-local space, 0 to 1. No seam and no pole.
export function noise(x,y,z,seed){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=x-i,b=y-j,c=z-k
  const u=a*a*(3-2*a),v=b*b*(3-2*b),w=c*c*(3-2*c)
  const row=(q,r)=>corner(i,j+q,k+r,seed)*(1-u)+corner(i+1,j+q,k+r,seed)*u
  const layer=r=>row(0,r)*(1-v)+row(1,r)*v
  return layer(0)*(1-w)+layer(1)*w
}
const clamp=v=>Math.max(0,Math.min(1,v))
const contrast=(v,gain)=>clamp(.5+gain*(v-.5))

export function moisture([x,y,z],seed){
  return contrast(.66*noise(x*2.7,y*2.7,z*2.7,seed+301)+.34*noise(x*7.1,y*7.1,z*7.1,seed+302),1.7)
}
export function woodland([x,y,z],seed){
  return contrast(.55*noise(x*9,y*9,z*9,seed+311)+.45*noise(x*23,y*23,z*23,seed+312),1.9)
}
// Shares of desert and rain forest. The shader repeats these two lines.
export const aridity=(lat,moist)=>smooth(.15,.26,lat)*(1-smooth(.42,.56,lat))*(1-smooth(.46,.7,moist))
export const tropics=(lat,moist)=>1-smooth(.16,.3,lat+(.5-moist)*.14)

// Sine of the latitude where lying snow begins. Above it lies eternal ice.
export const ICE=.88
export function snowLine(year,south=false){
  return ICE-.25*smooth(.3,.92,seasonAt(year,south?-.9:.9).cold)
}
// The same climate numbers as on flat maps: temperate, winter, desert, jungle.
export function climateAt(up,seed){
  const lat=Math.abs(up[1]),moist=moisture(up,seed)
  return lat>ICE-.03?1:tropics(lat,moist)>.5?3:aridity(lat,moist)>.5?2:0
}

// Cloud fronts drift east around the axis and slowly change their shape.
const DRIFT=.0019,STAGE=75
function fronts(x,y,z,seed,stage){
  const lane=seed+1000+stage
  return contrast(.5*noise(x*2.3,y*2.6,z*2.3,lane)+.32*noise(x*5.3,y*6,z*5.3,lane+50000)+.18*noise(x*12,y*14,z*12,lane+90000),2.1)
}
export function cloudTurn(seconds){return seconds*DRIFT%TAU}
export function cloudStage(seconds){const t=Math.max(0,seconds)/STAGE;return [Math.floor(t),smooth(0,1,t%1)]}
// Equirectangular chart matching the sphere's texture coordinates.
export function cloudChart(data,width,height,channel,seed,stage){
  for(let j=0;j<height;j++){
    const b=Math.PI*(1-(j+.5)/height),r=Math.sin(b),y=Math.cos(b)
    for(let i=0;i<width;i++){
      const a=TAU*(i+.5)/width
      data[4*(j*width+i)+channel]=255*fronts(-r*Math.cos(a),y,r*Math.sin(a),seed,stage)
    }
  }
}
// Rain forests and coasts of the westerlies gather clouds, deserts rarely.
export const cloudiness=(lat,moist)=>.3*(moist-.5)-.3*aridity(lat,moist)+.08*tropics(lat,moist)
export const settled=seconds=>smooth(60,220,seconds)
export function frontAt(up,seed,seconds,moist=moisture(up,seed)){
  const a=cloudTurn(seconds),c=Math.cos(a),s=Math.sin(a),[x,y,z]=up,[stage,t]=cloudStage(seconds)
  const u=x*c+z*s,w=z*c-x*s
  return clamp(fronts(u,y,w,seed,stage)*(1-t)+fronts(u,y,w,seed,stage+1)*t+cloudiness(Math.abs(y),moist))
}

// The planet's own clock. The first town starts on a spring morning on
// either hemisphere: `dawn` holds its longitude and whether it lies south.
export function planetTime(seconds,{longitude=0,south=false}={}){
  const time=worldClock(seconds),sign=south?-1:1
  return {...time,hour:time.hour+longitude,year:(time.year+(south?.5:0))%1,declination:sign*time.declination}
}

// Local time, season, weather and snow at one point of the planet.
export function planetState(up,seed,seconds,dawn){
  const time=planetTime(seconds,dawn),climate=climateAt(up,seed),moist=moisture(up,seed),latitude=Math.asin(Math.max(-1,Math.min(1,up[1])))
  const season=seasonAt(time.year,latitude),line=snowLine(time.year,up[1]<0),lat=Math.abs(up[1])
  const freezing=climate===1||climate===0&&lat>line-.06
  const sky=at=>falling(frontAt(up,seed,Math.max(0,at),moist),{seconds:at,seed,climate,freezing,wet:.57,heavy:climate===2?.35:.9})
  let fresh=0
  if(freezing)for(let k=1;k<=10;k++){
    const age=k*36-18
    if(age<seconds)fresh+=sky(seconds-age).snow*Math.exp(-age/260)
  }
  const snow=climate>1?0:clamp(smooth(line-.05,line+.05,lat)+fresh*.3)
  let hour=time.hour-Math.atan2(up[2],up[0])
  hour-=TAU*Math.round(hour/TAU)
  return {climate,moist,season,snow,freezing,weather:sky(seconds),
    time:{...time,hour,season:(Math.floor(time.year*4)+(up[1]<0?2:0))%4}}
}
