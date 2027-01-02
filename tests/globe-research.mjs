import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[]
async function client(url){
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const msg=JSON.parse(payload)
    if(msg.rejected)errors.push('Order rejected')
    if(msg.player)page.frame=msg
  }))
  await page.goto(url)
  await page.waitForSelector('#contacts .selected')
  return page
}
try{
  await mkdir('build/globe-hud',{recursive:true})
  const a=await client(base+'/planet.html?seed=42&profile=AoC&startEpoch=3&endEpoch=3&stock=deathmatch&speed=2&lang=de#solo')
  await a.click('[data-facility=TownCentre]')
  const axe=a.getByRole('button',{name:/Handaxt/})
  await axe.waitFor()
  const food=a.frame.player.stock.food,wood=a.frame.player.stock.wood
  await axe.click()
  await a.waitForFunction(()=>document.querySelector('#remaining')?.textContent.includes('Handaxt'))
  assert.equal(a.frame.player.stock.food,food-100)
  assert.equal(a.frame.player.stock.wood,wood-100)
  const deadline=Date.now()+60000
  while(!a.frame.player.economy?.includes(4)){
    if(Date.now()>deadline)throw Error('Hand axe did not finish: '+JSON.stringify(a.frame.player.economy))
    await a.waitForTimeout(250)
  }
  // A finished step leaves the panel without selecting the town again.
  await axe.waitFor({state:'detached'})
  await a.screenshot({path:'build/globe-hud/research.jpg'})
  const b=await client(base+'/planet.html?seed=42&profile=AoC&startEpoch=3&endEpoch=3&stock=deathmatch&speed=2&lang=en#solo')
  await b.click('[data-facility=TownCentre]')
  await b.getByRole('button',{name:/Hand axe/}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Globe research shows the hand axe in German and English and completes it in the town centre')
}finally{
  await browser.close()
}
