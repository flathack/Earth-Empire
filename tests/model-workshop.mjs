// Run against the local Compose preview with all concept exports.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {conceptIds} from '../web/building-assets.js'
import {launch} from '../tools/bench/launch.js'
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await mkdir('build/workshop',{recursive:true})
  await page.goto(origin+'/modelle.html?id=market')
  await page.waitForSelector('canvas[data-loaded="market/0"]')
  for(const id of [...conceptIds,'house-s0-v1-continental']){
    await page.selectOption('#model',id)
    for(const n of [0,1,2,3]){
      await page.selectOption('#level',{index:n})
      await page.waitForSelector('canvas[data-loaded="'+id+'/'+n+'"]')
      const text=await page.locator('output').innerText()
      assert.ok(text.startsWith(conceptIds.includes(id)?'Entwurf':'Spielmodell'))
      assert.match(text,/m · [1-9][0-9.]* Dreiecke/)
      if(!n){
        console.log(id,text)
        await page.screenshot({path:'build/workshop/'+id+'.jpg',quality:90})
      }
    }
  }
  await page.setViewportSize({width:390,height:760})
  await page.click('button')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('canvas').clientHeight>250))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
