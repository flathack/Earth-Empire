import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'
const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
try{
  for(const globe of [false,true]){
    const p=await browser.newPage({viewport:{width:1440,height:900}})
    const errors=[]
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await p.goto(base+(globe?'/planet.html?seed=42&lang=en#solo':'/?room=Cheat'+Date.now()+'&solo=1'))
    if(globe)await p.click('#duel')
    else await p.click('#controls-open')
    const box=p.locator('#solo-cheats')
    await box.locator('summary').click({timeout:15000})
    const fast=box.locator('button').first()
    await box.locator('button').last().click()
    await box.locator('summary').filter({hasText:/verwendet|used/}).waitFor({timeout:5000})
    await fast.click()
    await box.locator('[aria-pressed=true]').waitFor({timeout:5000})
    await p.screenshot({path:'build/cheats-'+globe+'.jpg'})
    await fast.click()
    await box.locator('[aria-pressed=false]').waitFor({timeout:5000})
    assert.deepEqual(errors,[])
    console.log('Cheats OK',p.url().split('#')[0])
    await p.close()
  }
}finally{await browser.close()}
