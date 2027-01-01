import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const origin=process.env.EARTH_URL??'http://127.0.0.1:8080'
const dir='build/planet-atlas'
const browser=await launch(process.env.GPU?'hardware':'software')
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  let held
  // Hold a real server snapshot for both cameras. The server keeps running.
  await page.routeWebSocket('**/*',ws=>{
    const server=ws.connectToServer()
    server.onMessage(data=>{
      if(held)return
      const worker=JSON.parse(data).workers?.[3]
      if(worker?.journey?.travelled>=54.35)held=worker
      ws.send(data)
    })
  })
  await page.goto(url)
  return {page,held:()=>held}
}
try{
  await mkdir(dir,{recursive:true})
  const owner=await open(origin+'/planet.html?seed=2&atlas=1&body=1&radius=384&seats=8')
  const {page}=owner
  for(let i=0;i<8;i++)await page.click('#camp')
  await page.click('#plan')
  await page.waitForSelector('#timber[data-phase=Idle]')
  const watcher=await open(await page.getAttribute('#observe','href'))
  await watcher.page.waitForSelector('#timber[data-phase=Idle]')
  await page.selectOption('#crew','3')
  await page.click('#expedition')
  const globe=page.locator('#destination #world')
  await globe.waitFor()
  const b=await globe.boundingBox(),angle=42/384
  const pixels=b.height*.5*Math.sin(angle)/((1.78-Math.cos(angle))*Math.tan(19*Math.PI/180))
  await globe.click({position:{x:b.width/2,y:b.height/2-pixels}})
  const clients=[owner,watcher]
  await Promise.all(clients.map(async({page:p})=>{
    await p.waitForSelector('#timber[data-phase=Travelling][data-citizen="4"]')
    await p.click('#view3d')
    await p.waitForSelector('#village[data-following=true][data-citizen="4"]')
    const client=p===page?owner:watcher
    for(let i=0;!client.held()&&i<450;i++)await p.waitForTimeout(100)
  }))
  assert.ok(owner.held())
  assert.deepEqual(owner.held(),watcher.held())
  console.log('Held',owner.held().tick,owner.held().journey.travelled)
  for(const [i,{page:p}] of clients.entries()){
    await p.bringToFront()
    await p.click('#followWorker')
    const timing=await p.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame)
      for(let n=0;n<100;n++)await frame()
      const start=await frame(),times=[]
      let last=start
      for(let n=0;n<120;n++){
        const now=await frame()
        times.push(now-last);last=now
      }
      return {fps:120000/(last-start),p95:times.sort((a,b)=>a-b)[113]}
    })
    const png=await p.screenshot({path:dir+(process.env.BASELINE?'/before-canopy-':'/canopy-')+i+'.png'})
    // At this fixed pose the brown tunic has a substantial blue component.
    // The occluding olive leaves previously averaged just 2/255 here.
    const blue=await p.evaluate(async data=>{
      const img=await createImageBitmap(new Blob([Uint8Array.fromBase64(data)],{type:'image/png'}))
      const context=document.createElement('canvas').getContext('2d')
      context.drawImage(img,-930,-470)
      img.close()
      const pixels=context.getImageData(0,0,60,90).data
      let sum=0
      for(let j=2;j<pixels.length;j+=4)sum+=pixels[j]
      return sum/(60*90)
    },png.toString('base64'))
    console.log({profile:i,blue,...timing})
    if(!process.env.BASELINE)assert.ok(blue>15,'Occluded torso in profile '+i+' (blue '+blue+')')
    await p.click('#resetCamera')
    await p.waitForSelector('#village[data-following=false]')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
