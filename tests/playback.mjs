import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'

const dir='build/playback'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const replayOnly=process.env.PLAYBACK_ROOM
const url=origin+'/?room='+encodeURIComponent(replayOnly||'review-'+Date.now())
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const errors=[],orders=[]
async function join(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='command')orders.push(packet.cmd.type)
  }))
  await page.goto(url)
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}
const tick=page=>page.locator('#replay-range').evaluate(el=>el.valueAsNumber)
const waitTick=(page,n)=>page.waitForFunction(n=>{
  const bar=document.querySelector('#replay-range')
  return !bar.disabled&&bar.valueAsNumber===n
},n)
const seek=async(page,n)=>{
  await page.locator('#replay-range').evaluate((bar,n)=>{
    bar.value=n
    bar.dispatchEvent(new Event('input'))
    bar.dispatchEvent(new Event('change'))
  },n)
  await page.waitForFunction(n=>document.querySelector('#replay-next').disabled===(n===Number(document.querySelector('#replay-range').max)),n)
}
try{
  const a=await join('de'),b=await join('en')
  if(!replayOnly){
    assert.ok(!await a.isVisible('#watch-replay'))
    await a.getByRole('button',{name:/^Bürger/}).click()
    await a.locator('#population').getByText('7/200').waitFor()
    await b.click('#room')
    await b.click('#resign')
    await b.click('#resign-yes')
  }
  await a.getByRole('button',{name:'Wiederholung ansehen'}).waitFor()
  await b.getByRole('button',{name:'Watch replay'}).waitFor()
  const count=orders.length
  await a.screenshot({path:dir+'/result.png'})
  for(const page of [a,b]){
    await page.click('#watch-replay')
    await waitTick(page,0)
    assert.equal(await page.locator('#actions button').count(),0)
  }
  const end=Number(await a.getAttribute('#replay-range','max'))
  assert.ok(end>10)
  await b.click('#replay-next')
  await waitTick(b,1)
  await b.click('#replay-back')
  await waitTick(b,0)
  await a.selectOption('#replay-speed','4')
  await a.click('#replay-play')
  await a.waitForFunction(()=>document.querySelector('#replay-range').valueAsNumber>=5)
  await a.click('#replay-play')
  await a.getByRole('button',{name:'Abspielen',exact:true}).waitFor()
  const paused=await tick(a)
  assert.ok(paused>0&&paused<end)
  await a.mouse.click(550,340,{button:'right'})
  await a.keyboard.press('p')
  await a.waitForTimeout(300)
  assert.equal(await tick(a),paused)
  assert.equal(await tick(b),0)
  const region={clip:{x:200,y:200,width:800,height:360}}
  const still=await a.screenshot(region)
  await a.waitForTimeout(300)
  assert.ok(still.equals(await a.screenshot(region)),'3D world moved during pause')
  await a.keyboard.down('e')
  await a.waitForTimeout(300)
  await a.keyboard.up('e')
  assert.ok(!still.equals(await a.screenshot(region)),'camera did not move during pause')
  assert.equal(await tick(a),paused)
  await seek(a,end)
  await a.getByRole('button',{name:'Erneut abspielen'}).waitFor()
  await a.click('#replay-start')
  await waitTick(a,0)
  await a.click('#replay-next')
  await waitTick(a,1)
  await a.click('#replay-back')
  await waitTick(a,0)
  if(replayOnly&&end>700){
    await seek(a,650)
    await a.locator('#age').getByText('Bronzezeit').waitFor()
  }
  await a.screenshot({path:dir+'/de.png'})
  await b.screenshot({path:dir+'/en.png'})
  if(process.env.DUEL_CAPTURE){
    assert.equal(await tick(a),650)
    await a.keyboard.press('Space')
    await a.mouse.move(640,400)
    const views=[]
    let previous=38
    for(const distance of [68,32,12]){
      await a.mouse.wheel(0,1000*Math.log(distance/previous))
      previous=distance
      const timing=await a.evaluate(async()=>{
        const times=[]
        for(let i=0;i<131;i++)times.push(await new Promise(requestAnimationFrame))
        const ms=times.slice(11).map((value,i)=>value-times[i+10]).sort((a,b)=>a-b)
        return {meanMs:(times[130]-times[10])/120,p95Ms:ms[113],maxMs:ms[119]}
      })
      assert.equal(await tick(a),650)
      await a.screenshot({path:'build/duel/camera-'+distance+'.png'})
      views.push({distance,...timing})
    }
    assert.equal(await tick(b),0)
    await writeFile('build/duel/frames.json',JSON.stringify(views,null,2))
    console.log('Paused replay, tick 650, browser frames',views)
  }
  await a.click('#replay-close')
  await a.locator('#notice').getByText(/Sieg|Niederlage/).waitFor()
  await b.reload()
  await b.locator('#watch-replay').waitFor()
  assert.equal(await b.isVisible('#replay-controls'),false)
  assert.equal(orders.length,count)
  assert.deepEqual(errors,[])
  console.log('Replay OK',end,'ticks, pause, independent seats, rewind, close, reload')
}catch(error){
  console.error(errors)
  for(const [i,ctx] of browser.contexts().entries())await ctx.pages()[0].screenshot({path:dir+'/failure-'+i+'.png'})
  throw error
}finally{await browser.close()}
