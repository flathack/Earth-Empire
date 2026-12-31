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
      const deck=await createWing(profile,timing,[200,200])
      const run=n=>{
        let result
        while(n-->0)result=deck({Step:[]})
        return plane(result)
      }
      deck({OpenDeckV1:[11,[-15,1],1]})
      deck({Open:[11,[-10,5]]})
      deck({Order:[0,11,false]})
      for(let t=0;t<99;t++)deck({Step:[]})
      deck({MoveDeckV1:[0,[-14.125,1]]})
      const trained=run(1).position
      const full=deck({Order:[0,11,false]})===null
      deck({Dispatch:[0,[-10,1]]})
      run(4)
      deck({Recall:0})
      deck({MoveDeckV1:[0,[-16.25,1.125]]})
      const returned=run(20)
      deck({Dispatch:[0,[-10,1]]})
      run(3)
      deck({Destroy:0})
      const alternate=run(30)
      results.push({profile,hits,lost:pair[0].phase,hp:pair[1].hp,diverted,landed,
        trained,full,returned,alternate})
    }
    return results
  })
  for(const {profile,hits,lost,hp,diverted,landed,trained,full,returned,alternate} of results){
    assert.equal(hits,30)
    assert.equal(lost,'Lost')
    assert.equal(hp,187)
    assert.equal(diverted,true)
    assert.equal(landed.phase,'Hangar')
    assert.equal(landed.hp,502)
    assert.equal(landed.fuel,90)
    assert.deepEqual(landed.position,[7.125,1.25])
    assert.deepEqual(trained,[-14.125,1])
    assert.equal(full,true)
    assert.equal(returned.phase,'Hangar')
    assert.deepEqual(returned.position,[-16.25,1.125])
    assert.equal(returned.fuel,90)
    assert.equal(alternate.phase,'Hangar')
    assert.equal(alternate.home,1)
    assert.deepEqual(alternate.position,[-10,5])
    console.log(profile,'carrier recovered at',returned.position,'diversion',alternate.position)
    console.log(profile,hits,'hits, survivor',hp,'HP, landed and repaired at',landed.position)
  }
}finally{await browser.close()}
