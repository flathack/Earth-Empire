import {launch} from '../tools/bench/launch.js'
import {Vector3} from 'three'
import {transport} from '../web/globe-minimap.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
try{
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:process.env.GPU?1:.5})
  const errors=[],orders=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('websocket',ws=>ws.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.FoundBuilding)orders.push(packet.FoundBuilding)
  }))
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(this.url.endsWith('/planet-match'))this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
          if(m.player)window.state=m
          if(m.rejected)window.rejects=(window.rejects||0)+1
        })
      }
    }
  })
  await page.goto(base+'/planet.html?seed=42&startEpoch=1#solo')
  await page.waitForSelector('#contacts .ally.modelled[data-kind=Villager]')
  await mkdir('build/planet-atlas',{recursive:true})
  const worker=Number(await page.inputValue('#unit'))
  const start=await page.evaluate(id=>state.entities.find(e=>e.id===id),worker)
  const capture=async name=>{
    await page.waitForTimeout(process.env.GPU?300:1400)
    const bytes=await page.screenshot({path:'build/planet-atlas/blueprint-'+name+'.png',clip:{x:900,y:325,width:160,height:170}})
    return page.evaluate(async data=>{
      const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob())
      const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d')
      ctx.drawImage(image,0,0)
      const rgba=ctx.getImageData(0,0,image.width,image.height).data
      let pixels=0
      for(let i=0;i<rgba.length;i+=4)if(rgba[i+2]>rgba[i]+25)pixels++
      return pixels/(image.width*image.height)
    },bytes.toString('base64'))
  }
  await page.mouse.move(980,450)
  const baseColor=await capture('before')
  await page.click('[data-build=Barracks]')
  await page.mouse.move(980,450)
  const preview=await capture('preview')
  assert.ok(preview>baseColor+.04,JSON.stringify({baseColor,preview}))
  await page.keyboard.press('Comma')
  await page.keyboard.press('Period')
  await page.keyboard.press('Period')
  assert.equal(Number(await page.inputValue('#unit')),worker)
  assert.equal(await page.inputValue('#action'),'Barracks')
  assert.equal(orders.length,0)
  assert.ok(await capture('rotated')>baseColor+.04)
  for(const [x,y] of [[980,450],[470,450],[900,565],[750,320],[1080,415]]){
    const n=orders.length
    await page.mouse.click(x,y)
    await page.waitForFunction(n=>window.rejects>n||!document.querySelector('#construction').hidden,n)
    if(await page.isVisible('#construction'))break
  }
  await page.waitForSelector('#construction')
  assert.equal(await page.inputValue('#action'),'move')
  const last=orders.at(-1),up=new Vector3(...last.target_up),dir=new Vector3(...last.target_forward)
  const queued=await page.evaluate(id=>state.entities.find(e=>e.id===id).order.FoundBuilding,worker)
  assert.ok(dir.distanceTo(new Vector3(...queued.target_forward))<1e-8)
  assert.ok(Math.abs(dir.dot(up))<1e-8)
  const expected=new Vector3(...start.forward).projectOnPlane(up).normalize().applyAxisAngle(up,-Math.PI/12)
  assert.ok(expected.distanceTo(dir)<1e-5)
  await page.click('#cancelBuild')
  await page.waitForSelector('#construction',{state:'hidden'})
  await page.click('[data-build=TownCentre]')
  await page.mouse.move(980,450)
  await page.keyboard.press('Escape')
  assert.equal(await page.inputValue('#action'),'move')
  assert.ok(await capture('cancelled')<baseColor+.02)
  // The minimap uses a surface heading transported from the chart centre.
  await page.click('[data-build=Barracks]')
  const box=await page.locator('#localMap').boundingBox()
  const x=box.x+box.width*.79,y=box.y+box.height*.5
  await page.mouse.move(x,y)
  await page.keyboard.press('Comma')
  assert.ok(await capture('minimap')>baseColor+.04)
  const count=orders.length
  await page.mouse.click(x,y)
  await page.waitForSelector('#construction')
  assert.equal(orders.length,count+1)
  const mapped=orders.at(-1),axis=new Vector3(...mapped.target_up)
  const heading=transport(new Vector3(...start.up),new Vector3(...start.forward),axis)
  assert.ok(heading.applyAxisAngle(axis,Math.PI/12).distanceTo(new Vector3(...mapped.target_forward))<1e-5)
  assert.deepEqual(errors,[])
  console.log('Building preview visible before placement, rotated on the tangent plane and cancelled cleanly')
}finally{await browser.close()}
