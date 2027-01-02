import test from 'node:test'
import assert from 'node:assert/strict'
import {ICE,climateAt,cloudChart,cloudStage,cloudTurn,frontAt,planetState,planetTime,snowLine} from '../web/planet-climate.js'
import {DAY,YEAR,planetSun} from '../web/world-clock.js'

const at=(latitude,longitude)=>{
  const c=Math.cos(latitude)
  return [c*Math.cos(longitude),Math.sin(latitude),c*Math.sin(longitude)]
}
const points=[]
for(let i=0;i<900;i++)points.push(at(Math.asin(2*((i+.5)/900)-1),i*2.39996))

test('both poles stay frozen all year, the tropics never see snow',()=>{
  for(let i=0;i<24;i++)for(const sign of [1,-1]){
    const seconds=DAY*YEAR*i/24
    assert.ok(planetState(at(sign*1.35,i),7,seconds).snow>.9)
    assert.equal(planetState(at(sign*.08,i),7,seconds).snow,0)
  }
  for(const up of points)if(Math.abs(up[1])>ICE)assert.equal(climateAt(up,42),1)
})
test('every climate covers a fair share of the planet and lies in its belt',()=>{
  const count=[0,0,0,0]
  for(const up of points){
    const climate=climateAt(up,42),lat=Math.abs(up[1])
    count[climate]++
    if(climate===3)assert.ok(lat<.36)
    if(climate===2)assert.ok(lat>.15&&lat<.56)
  }
  for(const n of count)assert.ok(n>60,count.join())
})
test('the snow line wanders between the hemispheres',()=>{
  let low=1,high=0
  for(let year=0;year<1;year+=.05){
    const north=snowLine(year),south=snowLine(year,true)
    assert.ok(Math.abs(snowLine((year+.5)%1)-south)<1e-9)
    assert.ok(Math.max(north,south)>ICE-.13,'never winter on both sides')
    low=Math.min(low,north);high=Math.max(high,north)
  }
  assert.ok(low<.68&&high>.86)
})
test('the first town starts on a spring morning on either hemisphere',()=>{
  for(const [latitude,longitude] of [[.5,2],[-.6,-1.2],[.1,3]]){
    const up=at(latitude,longitude),dawn={longitude,south:latitude<0}
    const {time}=planetState(up,42,0,dawn)
    assert.equal(time.season,0)
    assert.ok(time.hour<-.3&&time.hour>-1.3)
    const sun=planetSun(planetTime(0,dawn))
    assert.ok(sun[0]*up[0]+sun[1]*up[1]+sun[2]*up[2]>.3)
  }
})
test('the drawn clouds and the local weather share one front',()=>{
  const w=256,h=128,chart=new Uint8Array(4*w*h),seconds=500,[stage,mix]=cloudStage(seconds),a=cloudTurn(seconds)
  cloudChart(chart,w,h,0,42,stage)
  cloudChart(chart,w,h,1,42,stage+1)
  for(const up of points.slice(200,700)){
    const x=up[0]*Math.cos(a)+up[2]*Math.sin(a),z=up[2]*Math.cos(a)-up[0]*Math.sin(a)
    const u=((Math.atan2(z,-x)/(2*Math.PI))%1+1)%1,v=Math.acos(-up[1])/Math.PI
    const k=4*(Math.min(h-1,Math.floor(v*h))*w+Math.min(w-1,Math.floor(u*w)))
    const drawn=(chart[k]*(1-mix)+chart[k+1]*mix)/255
    // A moisture of .5 outside the desert belt adds no local share.
    if(Math.abs(up[1])<.6)continue
    assert.ok(Math.abs(drawn-frontAt(up,42,seconds,.5))<.12)
  }
})
test('weather starts fair, repeats exactly and falls as snow only in the cold',()=>{
  let rain=0,snow=0
  for(const [i,up] of points.entries()){
    const seconds=i*17,state=planetState(up,42,seconds),{weather}=state
    assert.deepEqual(planetState(up,42,seconds),state)
    if(seconds<60)assert.equal(weather.rain+weather.snow+weather.cloud,0)
    assert.ok(!(weather.rain&&weather.snow))
    if(Math.abs(up[1])>ICE)assert.equal(weather.rain,0)
    rain+=weather.rain>.2;snow+=weather.snow>.2
  }
  assert.ok(rain>30&&snow>20,rain+' '+snow)
})
