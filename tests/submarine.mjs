// Exercise the shipped WASM in Chromium. This is a fixed-river kernel duel,
// not a free-match room. Both combatants act on the same tick before damage.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/health')
  const results=await page.evaluate(async()=>{
    const {kernel}=await import('/kernel.js')
    const {hunterStep,hunterOrder}=await import('/submarine.js')
    const {frigates}=await import('/navy.js')
    const results=[]
    for(const profile of ['EE','AoC'])for(const level of [0,1,2]){
      const expansion=profile==='AoC'
      const sub=hunterOrder(profile,expansion?15:14,level)
      const boat={x:10,z:0,level}
      const target={x:18,z:0,family:9}
      const ship=frigates[8]
      const hits=[],returns=[]
      let hp=sub.hp,enemy=ship.hp,cooldown=0
      for(let tick=1;tick<=300&&hp>0&&enemy>0;tick++){
        const dx=target.x-boat.x
        const seen=kernel.sub_detects(ship.object,ship.sight,dx,0)
        cooldown=Math.max(0,cooldown-1)
        if(kernel.frigate_action(8,dx,0,seen,cooldown)===3){
          const percent=kernel.damage_percent(1,7,sub.object,false,expansion)
          hp-=kernel.direct_damage(ship.attack,0,5,5,percent,0,10,0,NaN,false,100)
          cooldown=ship.reload
          returns.push(tick)
        }
        const move=hunterStep(boat,target)
        if(move.action==='fire'){
          hits.push(tick)
          enemy-=move.damage
        }
        Object.assign(boat,move)
      }
      results.push({profile,level,hits,returns,hp,enemy})
    }
    return results
  })
  assert.equal(results.length,6)
  for(const {profile,level,hits,returns,hp,enemy} of results){
    assert.equal(hits[0],level===0?5:1)
    assert.equal(returns[0],1)
    assert.ok(hits.slice(1).every((tick,i)=>tick-hits[i]===12))
    assert.ok(returns.slice(1).every((tick,i)=>tick-returns[i]===4))
    assert.equal(hp,[1000,1350,1900][level]-55*returns.length)
    assert.equal(enemy,1350-[130,200,250][level]*hits.length)
    assert.equal(hp<=0,level===0)
    assert.equal(enemy<=0,level!==0)
    console.log(profile,level,hits.length,'torpedoes',returns.length,'countershots')
  }
}finally{await browser.close()}
