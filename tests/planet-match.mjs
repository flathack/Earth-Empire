import assert from 'node:assert/strict'
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
const errors=[]
async function client(url){
  const page=await browser.newPage({viewport:{width:1440,height:940}})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(!this.url.endsWith('/planet-match'))return
        window.connection??=this
        this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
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
  const a=await client(base+'/planet.html?seed=42')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const invite=await a.locator('#invite').getAttribute('href')
  const b=await client(invite.replace('?seed=42','?lang=en&seed=7'))
  for(const [seat,page] of [a,b].entries()){
    await page.waitForSelector('#controls')
    const state=await page.evaluate(()=>window.frameData)
    assert.equal(state.player.seat,seat)
    assert.ok(state.entities.every(e=>e.owner===null||e.owner===seat))
    assert.ok(!state.players&&!state.transfers)
  }
  assert.equal(await b.inputValue('#seed'),'42')
  assert.equal(await a.evaluate(key=>new Promise(resolve=>{
    const ws=new WebSocket('/planet-match')
    ws.onopen=()=>ws.send(JSON.stringify({v:1,join:key}))
    ws.onmessage=()=>resolve(false)
    ws.onclose=()=>resolve(true)
  }),invite.split('#join=')[1]),true)
  const other=await b.evaluate(()=>frameData.entities.find(e=>e.kind==='Villager').id)
  await a.evaluate(id=>{
    const mine=frameData.entities.find(e=>e.kind==='Villager')
    connection.send(JSON.stringify({Move:{unit_id:id,body_id:0,target_up:mine.up}}))
    connection.send(JSON.stringify({Attack:{unit_id:mine.id,target_id:id}}))
  },other)
  await a.waitForFunction(()=>window.rejects===2)
  await b.selectOption('#orbit','2')
  await b.waitForFunction(()=>frameData.player.viewed_body===2&&!frameData.entities.length)
  assert.equal(await a.inputValue('#orbit'),'0')
  const villager=await a.evaluate(()=>frameData.entities.find(e=>e.kind==='Villager').id)
  await a.selectOption('#unit',String(villager))
  await a.selectOption('#action','Launchpad')
  const box=await a.locator('#localMap').boundingBox()
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6
    await a.mouse.click(box.x+box.width*(.5+.125*Math.cos(angle)),box.y+box.height*(.5+.125*Math.sin(angle)))
    await a.waitForFunction(n=>rejects>n||frameData.entities.some(e=>e.order?.FoundBuilding),2+i)
    if(await a.evaluate(()=>frameData.entities.some(e=>e.order?.FoundBuilding)))break
  }
  await a.waitForFunction(()=>frameData.entities.some(e=>e.kind==='Launchpad'))
  await a.selectOption('#action','fly1')
  await a.click('#execute')
  await a.waitForFunction(()=>frameData.flights.length===1)
  await a.selectOption('#orbit','1')
  await a.waitForFunction(id=>frameData.player.viewed_body===1&&frameData.entities.some(e=>e.id===id),villager)
  assert.equal(await b.inputValue('#orbit'),'2')
  assert.deepEqual(await b.evaluate(()=>frameData.flights),[])
  await mkdir('build/planet-atlas',{recursive:true})
  await a.screenshot({path:'build/planet-atlas/landing.jpg'})
  b.once('dialog',dialog=>dialog.accept())
  await b.click('#resign')
  await a.getByText('Sieg',{exact:true}).waitFor()
  await b.getByText('Defeat',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Planet match passed: two seats, one-use invitation, visibility, commands, launch, independent cameras and victory')
}finally{await browser.close()}
