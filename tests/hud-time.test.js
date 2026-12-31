import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'
import {matchRate,elapsedSeconds,remainingSeconds} from '../web/hud-time.js'
import {flightSummary} from '../web/flight-hud.js'

for(const relaxed of [false,true])for(const speed of [.5,1,2]){
  test('HUD action seconds follow the Rust clock at '+speed+'×, relaxed='+relaxed,()=>{
    const game={settings:{speed},liveRate:100/kernel.live_interval_ms(relaxed,1)}
    const rate=matchRate(game)
    const perSecond=1000*Math.max(1,speed)/kernel.live_interval_ms(relaxed,speed)
    assert.equal(elapsedSeconds(perSecond,rate),1)
    assert.equal(remainingSeconds(0,rate),0)
    assert.equal(remainingSeconds(perSecond+1,rate),2)
    assert.equal(remainingSeconds(perSecond*3,rate),3)
    const panel={model:{ticks:100},planes:[],capacity:4,rate,job:{remaining:40}}
    const progress={setAttribute(){}}
    assert.equal(flightSummary(panel,'en',progress),' · Fighters 0/4 · Production '+40/perSecond+' s')
    assert.equal(progress.value,60)
  })
}
