// Isolated kernel match using the deployed browser assets, without a free-match room.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8081')+'/health')
  const results=await page.evaluate(async()=>{
    const {createWing}=await import('/aviation.js')
    const results=[]
    for(const profile of ['EE','AoC']){
      const wings=[],timing={endurance:90,repair:20,refuel:10}
      for(let i=0;i<2;i++){
        const send=await createWing(profile,timing,[160,160])
        wings.push(send)
        send({Open:[11,[i?5:-5,0]]})
        if(i){
          send({Open:[11,[7.125,1.25]]})
          send({Order:[0,11,true]})
          for(let t=0;t<120;t++)send({Step:[]})
        }
        send({Order:[0,11,false]})
        for(let t=0;t<100;t++)send({Step:[]})
        send({Dispatch:[0,[0,0]]})
      }
      const plane=result=>result.wing.planes[0]
      let pair=wings.map(send=>plane(send({Step:[]})))
      let hits=0
      for(let t=0;t<60&&pair[0].hp&&pair[1].hp;t++){
        const next=wings.map((send,i)=>send({Step:[{id:0,position:pair[1-i].position,family:5,armor:0}]}))
        pair=next.map(plane)
        for(let i=0;i<2;i++)for(const shot of next[i].shots){
          hits++
          pair[1-i]=plane(wings[1-i]({Damage:[shot.target,shot.damage]}))
        }
      }
      const survivor=wings[1]
      survivor({Destroy:0})
      const diverted=survivor({Dispatch:[0,[1,1]]})===null
      let landed
      for(let t=0;t<35;t++)landed=plane(survivor({Step:[]}))
      results.push({profile,hits,lost:pair[0].phase,hp:pair[1].hp,diverted,landed})
    }
    return results
  })
  for(const {profile,hits,lost,hp,diverted,landed} of results){
    assert.equal(hits,30)
    assert.equal(lost,'Lost')
    assert.equal(hp,187)
    assert.equal(diverted,true)
    assert.equal(landed.phase,'Hangar')
    assert.equal(landed.hp,502)
    assert.equal(landed.fuel,90)
    assert.deepEqual(landed.position,[7.125,1.25])
    console.log(profile,hits,'hits, survivor',hp,'HP, landed and repaired at',landed.position)
  }
}finally{await browser.close()}
