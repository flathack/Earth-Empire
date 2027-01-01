// Run against a private EARTH_PACE=reference server. Measure both clocks in
// parallel, and separate the builder's journey from work at the foundation.
import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...params){
        super(...params)
        if(this.url.endsWith('/planet-match'))this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
          if(m.rejected)window.rejects=(window.rejects||0)+1
          if(m.player)window.state=m
          if(m.training)window.cfg=m
        })
      }
    }
  })
  await page.goto(base+'/planet.html?seed=42&startEpoch=1#solo')
  await page.waitForSelector('#contacts .selected')
  assert.equal(await page.evaluate(()=>cfg.tickMs),500)
  assert.match(await page.getAttribute('[data-build=Barracks]','title'),/45 s/)
  const flat=await page.evaluate(async()=>new Promise((resolve,reject)=>{
    const ws=new WebSocket(new URL('/ws',location.href.replace(/^http/,'ws')))
    ws.onopen=()=>ws.send(JSON.stringify({type:'join',room:'clock-'+Date.now(),solo:true,settings:{profile:'AoC'}}))
    let ms,first,initial
    ws.onmessage=({data})=>{
      const msg=JSON.parse(data)
      if(msg.type==='error')reject(Error(msg.message))
      if(msg.type==='welcome')ms=msg.tickMs
      if(msg.type==='state'){
        if(initial===undefined){initial=msg.game.tick;return}
        if(msg.game.tick===initial)return
        first??={time:performance.now(),tick:msg.game.tick}
        if(msg.game.tick-first.tick>=5){
          resolve([ms,(performance.now()-first.time)/(msg.game.tick-first.tick)])
          ws.close()
        }
      }
    }
    setTimeout(()=>reject(Error('Missing flat clock')),10000)
  }))
  assert.equal(flat[0],500)
  assert.ok(Math.abs(flat[1]-500)<65,flat)
  await page.click('[data-build=Barracks]')
  const box=await page.locator('#localMap').boundingBox()
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    await page.mouse.click(box.x+box.width*(.5+.26*Math.cos(angle)),box.y+box.height*(.5+.26*Math.sin(angle)))
    await page.waitForFunction(n=>window.rejects>n||!document.querySelector('#construction').hidden,i)
    if(await page.isVisible('#construction'))break
  }
  await page.waitForSelector('#construction')
  await page.waitForFunction(()=>document.querySelector('#buildProgress').value>0,null,{timeout:90000})
  const [remaining,tick]=await page.evaluate(()=>[document.querySelector('#buildProgress').max-document.querySelector('#buildProgress').value,state.tick])
  const start=performance.now()
  await page.waitForFunction(()=>state.entities.filter(e=>e.kind==='Barracks'&&e.owner===0).length===2,null,{timeout:60000})
  const elapsed=performance.now()-start
  const ticks=await page.evaluate(()=>state.tick)-tick
  assert.ok(Math.abs(ticks-remaining)<=2,[ticks,remaining])
  assert.ok(Math.abs(elapsed/ticks-500)<25,elapsed/ticks)
  assert.deepEqual(errors,[])
  page.once('dialog',d=>d.accept())
  await page.click('#resign')
  console.log('Rectangular and globe ms/tick',flat[1],elapsed/ticks,'barracks seconds',elapsed/1000+(90-remaining)*.5)
}finally{await browser.close()}
