import test from 'node:test'
import assert from 'node:assert/strict'
import {DAY,YEAR,lightning,planetSun,snowCover,seasonAt,sunAt,weatherAt,worldClock} from '../web/world-clock.js'

const sweep=(fn,n=4000,span=DAY*YEAR)=>Array.from({length:n},(_,i)=>fn(i*span/n))

test('a match starts on a fair spring morning and then passes through day, night and seasons',()=>{
  const start=worldClock(0)
  assert.equal(start.season,0)
  assert.ok(sunAt(start,.8)[1]>.3&&sunAt(start,.8)[0]>0,'morning sun in the east')
  for(let climate=0;climate<4;climate++)for(const seed of [1,42,99]){
    const w=weatherAt(0,seed,climate)
    assert.ok(w.rain<.01&&w.snow<.01&&w.fog<.01&&w.storm===0)
  }
  assert.deepEqual([...new Set(sweep(t=>worldClock(t).season))].sort(),[0,1,2,3])
  const up=sweep(t=>sunAt(worldClock(t),.8)[1]),dark=up.filter(v=>v<0).length/up.length
  assert.ok(dark>.2&&dark<.45,'nights are shorter than days '+dark)
})

test('the local sun matches the rotating planet at every latitude',()=>{
  for(const t of [0,130,700,2000,4400])for(const latitude of [-1.5,-.7,0,.4,1.2]){
    const clock=worldClock(t),[x,y,z]=planetSun(clock)
    assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-12)
    // Observer on the +X meridian: up, north and east in planet axes.
    const c=Math.cos(latitude),s=Math.sin(latitude),[east,up,north]=sunAt(clock,latitude)
    assert.ok(Math.abs(up-(x*c+y*s))<1e-12)
    assert.ok(Math.abs(north-(y*c-x*s))<1e-12)
    assert.ok(Math.abs(Math.abs(east)-Math.abs(z))<1e-12)
  }
})

test('seasons alternate between the hemispheres and spare the tropics',()=>{
  for(let y=0;y<1;y+=.05){
    assert.ok(Math.abs(seasonAt(y,.8).snow-seasonAt((y+.5)%1,-.8).snow)<1e-9)
    assert.equal(seasonAt(y,.1).snow,0)
  }
  assert.ok(seasonAt(.9).snow>.9&&seasonAt(.4).snow===0&&seasonAt(.7).autumn>.9)
})

test('weather is repeatable, continuous and typical of its climate',()=>{
  const share=(climate,key)=>sweep(t=>weatherAt(t+300,7,climate)[key]>.15,4000,90000).filter(Boolean).length/4000
  assert.ok(share(3,'rain')>share(0,'rain')&&share(0,'rain')>share(2,'rain'))
  assert.equal(share(1,'rain'),0)
  assert.ok(share(1,'snow')>.1)
  assert.ok(share(0,'rain')>.05&&share(0,'rain')<.5)
  for(let t=0;t<3000;t+=7){
    const a=weatherAt(t,42,0),b=weatherAt(t+.1,42,0)
    assert.deepEqual(a,weatherAt(t,42,0))
    for(const key of Object.keys(a)){
      assert.ok(a[key]>=0&&a[key]<=1.3)
      assert.ok(Math.abs(a[key]-b[key])<.02,key)
    }
  }
  const flashes=sweep(t=>lightning(t,5,1),20000,400)
  assert.ok(flashes.some(f=>f>.5)&&flashes.every(f=>f>=0&&f<=1))
  assert.equal(lightning(10,5,0),0)
})

test('snow gathers on the roofs in the cold and thaws again when it gets warmer',()=>{
  const year=DAY*YEAR,at=(share,climate=0)=>snowCover((share-.16+1)*year,42,climate)
  assert.ok(at(.9)>.85)
  assert.equal(at(.4),0)
  for(const climate of [0,1]){
    const thaw=[.9,1.03,1.12,1.2].map(share=>at(share,climate))
    for(let i=1;i<thaw.length;i++)assert.ok(thaw[i]<=thaw[i-1]+.12,thaw.join(' '))
    assert.ok(thaw.at(-1)<thaw[0]-.3)
  }
  assert.ok(at(.4,1)>.1,'the winter climate never thaws completely')
  assert.equal(snowCover(5000,42,2)+snowCover(5000,42,3),0)
  for(let t=0;t<year;t+=40)assert.ok(Math.abs(snowCover(t,7,1)-snowCover(t+1,7,1))<.03)
})
