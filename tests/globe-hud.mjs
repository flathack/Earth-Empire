import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/planet.html?seed=42&startEpoch=1#solo')
  await page.waitForSelector('#controls')
  await page.waitForSelector('#contacts .selected')
  await mkdir('build/globe-hud',{recursive:true})
  for(const [width,height] of [[1920,1080],[2560,1440],[1366,768],[390,844],[360,800]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(500)
    await page.screenshot({path:'build/globe-hud/'+width+'.jpg'})
    assert.deepEqual(await page.locator('#world').boundingBox(),{x:0,y:0,width,height})
    assert.equal(await page.locator('#stock span').count(),6)
    assert.match(await page.innerText('#population'),/\d+\/200$/)
    const overflow=await page.evaluate(()=>['#controls header','#selection','#actions','#groups','#economy','#navigation'].filter(selector=>{
      const e=document.querySelector(selector)
      return e.scrollWidth>e.clientWidth||e.scrollHeight>e.clientHeight
    }))
    assert.deepEqual(overflow,[],width+'px')
    const map=await page.locator('#localMap').boundingBox()
    assert.ok(map.x>width*.65&&map.y>height*.65)
    const build=page.locator('button[data-build=Barracks]')
    assert.match(await build.getAttribute('title'),/225 Holz · (9|45) s/)
    assert.match(await page.getAttribute('[data-build=TownCentre]','title'),/100 Holz · (9|45) s/)
    await build.click()
    assert.equal(await page.inputValue('#action'),'Barracks')
    await build.click()
    assert.equal(await page.inputValue('#action'),'move')
  }
  await page.setViewportSize({width:1920,height:1080})
  await page.click('[data-facility=TownCentre]')
  await page.waitForSelector('#recruits button:visible')
  assert.ok(await page.locator('#training button:visible').evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>getComputedStyle(n).backgroundImage.includes('url('))))
  await page.screenshot({path:'build/globe-hud/town.jpg'})
  assert.equal(await page.locator('#buildShortcuts button').count(),0)
  assert.deepEqual(await page.locator('#world').boundingBox(),{x:0,y:0,width:1920,height:1080})
  console.log('Full viewport, HUD layout, minimap, building shortcuts and production passed')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
