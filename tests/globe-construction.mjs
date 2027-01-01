import {Vector3} from 'three'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[],orders=[]
const selected='#contacts .selected'
async function client(url){
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:process.env.GPU?1:0.375})
  page.setDefaultTimeout(process.env.GPU?15000:45000)
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      const cancel=JSON.parse(payload).CancelBuilding
      if(cancel)orders.push(cancel)
    })
  })
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(!this.url.endsWith('/planet-match'))return
        this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
          if(m.bodies)window.bodies=m.bodies
          if(m.player)window.frameData=m
          if(m.rejected)window.rejects=(window.rejects||0)+1
        })
      }
    }
  })
  await page.goto(url)
  return page
}
try{
  const a=await client(base+'/planet.html?seed=42&atlas=1&startEpoch=14')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const b=await client((await a.getAttribute('#invite','href')).replace('?seed','?lang=en&seed'))
  for(const page of [a,b])await page.locator(selected).first().waitFor()
  await mkdir('build/planet-atlas',{recursive:true})
  for(const [seat,page] of [a,b].entries()){
    const worker=Number(await page.inputValue('#unit'))
    const existing=await page.evaluate(()=>frameData.entities.filter(e=>e.kind==='Barracks').map(e=>e.id))
    const before=await page.evaluate(()=>frameData.player.stock.wood)
    await page.selectOption('#action','Barracks')
    await page.locator('#localMap').scrollIntoViewIfNeeded()
    const box=await page.locator('#localMap').boundingBox()
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6
      await page.mouse.click(box.x+box.width*(.5+.26*Math.cos(angle)),box.y+box.height*(.5+.26*Math.sin(angle)))
      await page.waitForFunction(n=>window.rejects>n||!document.querySelector('#construction').hidden,i)
      if(await page.isVisible('#construction'))break
    }
    await page.waitForSelector('#construction')
    assert.ok(await (seat?a:b).isHidden('#construction'))
    assert.equal(await (seat?a:b).locator('#contacts .site').count(),0)
    const site=page.locator('#contacts .site[data-builder="'+worker+'"]')
    await site.waitFor()
    if(process.env.GPU){
      await page.click('#idle')
      assert.notEqual(await page.inputValue('#unit'),String(worker))
      assert.ok(await page.isHidden('#construction'))
      if(!seat){
        const marker=await site.boundingBox()
        await page.mouse.click(marker.x+marker.width/2,marker.y+marker.height/2)
      }else{
        const {origin,target,radius}=await page.evaluate(id=>({
          origin:frameData.entities.find(e=>e.id===Number(document.querySelector('#unit').value)),
          target:frameData.entities.find(e=>e.id===id).order.FoundBuilding.target_up,
          radius:bodies[0].radius
        }),worker)
        const up=new Vector3(...origin.up)
        const right=new Vector3(...origin.forward).cross(up).normalize()
        const delta=new Vector3(...target).sub(up).multiplyScalar(radius/80)
        const map=await page.locator('#localMap').boundingBox()
        await page.mouse.click(map.x+map.width*(.5+delta.dot(right)),map.y+map.height*(.5-delta.dot(up.clone().cross(right))))
      }
      assert.equal(await page.inputValue('#unit'),String(worker))
      await page.waitForSelector('#construction')
    }
    assert.equal(await page.evaluate(()=>frameData.player.stock.wood),before-225)
    assert.equal(await page.innerText('#cancelBuild'),seat?'Cancel construction':'Bau abbrechen')
    await page.waitForFunction(()=>document.querySelector('#buildProgress').value>0,null,{polling:25})
    const quote=await page.evaluate(software=>{
      const {value,max}=document.querySelector('#buildProgress')
      const label=document.querySelector('#buildRefund').textContent
      // On SwiftShader, the next stable paint can arrive after completion.
      // Activate the same button on the observed tick. GPU also tests pointer input.
      if(software)document.querySelector('#cancelBuild').click()
      return {value,max,label}
    },!process.env.GPU)
    assert.ok(quote.value>0&&quote.value<quote.max)
    assert.equal(quote.max,90)
    const refund=Math.floor(225*(quote.max-quote.value)/quote.max)
    assert.equal(quote.label,seat?'Cancel to recover · '+refund+' wood':'Bei Abbruch · '+refund+' Holz')
    if(process.env.GPU){
      await page.waitForFunction(()=>document.querySelector('#buildProgress').value>=40)
      assert.ok(await site.evaluate(el=>el.classList.contains('modelled')&&parseInt(el.dataset.progress)>0))
      await page.screenshot({path:'build/planet-atlas/construction-'+seat+'.jpg'})
      await page.click('#cancelBuild')
    }
    await page.waitForSelector('#construction',{state:'hidden'})
    assert.equal(await site.count(),0)
    assert.equal(orders[seat].builder_id,worker)
    assert.equal(orders[seat].kind,'Barracks')
    const after=await page.evaluate(()=>frameData.player.stock.wood)
    assert.ok(after>before-225&&after<=before-225+refund)
    assert.ok(await page.evaluate(id=>frameData.entities.find(e=>e.id===id).order==='Idle',worker))
    assert.deepEqual(await page.evaluate(()=>frameData.entities.filter(e=>e.kind==='Barracks').map(e=>e.id)),existing)
  }
  assert.deepEqual(errors,[])
  console.log('Both seats: construction progress, per-material quote, cancellation and stock passed')
}finally{
  await browser.close()
}
