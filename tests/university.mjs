import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/university'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
async function run(profile,epoch,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(45000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(lang=>{
    localStorage.setItem('language',lang)
    // The chart is cached offscreen. Only observe paths from a layer
    // actually composited into the visible minimap.
    const proto=CanvasRenderingContext2D.prototype
    const {stroke,drawImage,clearRect}=proto,paths=new WeakMap()
    proto.clearRect=function(...args){
      paths.delete(this.canvas)
      return clearRect.apply(this,args)
    }
    proto.stroke=function(...args){
      if(args[0] instanceof Path2D)paths.set(this.canvas,args[0])
      return stroke.apply(this,args)
    }
    proto.drawImage=function(...args){
      if(this.canvas.id==='map')window.sightPath=paths.get(args[0])
      return drawImage.apply(this,args)
    }
  },lang)
  // Sample the actual path passed to the minimap at the 10,000 cell centres.
  async function checkOutline(expected){
    await page.waitForFunction(expected=>{
      if(!window.sightPath)return false
      const ctx=document.querySelector('#map').getContext('2d')
      let cells=0
      for(let i=0;i<10000;i++){
        if(ctx.isPointInPath(window.sightPath,(i%100+.5)*1.72,(Math.floor(i/100)+.5)*1.72))cells++
      }
      return cells===expected
    },expected,{polling:200,timeout:5000})
  }
  let state
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')state=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  const url=origin+'/?room=university-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch='+epoch+'&stock=deathmatch'
  await page.goto(url+(process.env.LITE?'&lite=1':''))
  await page.locator('#status').getByText(/online/).waitFor()
  await page.mouse.move(510,330)
  await page.mouse.down()
  await page.mouse.move(650,398,{steps:6})
  await page.mouse.up()
  await page.getByRole('button',{name:/^Universit/}).click()
  await page.mouse.click(280,399)
  await page.locator('#stock').getByText(/14825$/).waitFor()
  await page.mouse.click(280,399)
  if(epoch===4){
    const label=lang==='de'?'Bekehrungsschutz':'Conversion protection'
    const radius=n=>page.locator('#info').getByText(label+' · '+n+' m')
    const button=page.getByRole('button',{name:lang==='de'?/^Philosophie/:/^Philosophy/})
    await radius(8).waitFor()
    const {wood,iron,tech}=state.players[0]
    assert.ok(!tech.includes('philosophy'))
    await button.click()
    await radius(9).waitFor()
    function verifyWard(){
      const player=state.players[0]
      assert.equal(player.wood,wood-125)
      assert.equal(player.iron,iron-25)
      assert.equal(player.tech.filter(t=>t==='philosophy').length,1)
    }
    verifyWard()
    await page.screenshot({path:dir+'/'+profile+'-ward.png'})
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    await page.mouse.click(280,399)
    await radius(9).waitFor()
    verifyWard()
    assert.equal(await button.count(),0)
    console.log(profile,lang,'philosophy payment and 8 → 9 m after reload verified')
    if(lang==='de'){
      assert.deepEqual(errors,[])
      await page.close()
      return
    }
  }
  if(epoch>=5){
    const [label,id,rate]=epoch===5?[/^Fangdamm/,'cofferdam',2]:
      epoch===8?[/^Dry dock/,'dryDock',5]:[/^Tauchausrüstung/,'divingGear',9]
    const button=page.getByRole('button',{name:label})
    await button.waitFor()
    const title=await button.getAttribute('title')
    assert.ok(title.includes(lang==='de'?'Schiffsreparatur':'Ship repair'))
    assert.ok(title.includes('+'+rate+' '+(lang==='de'?'TP':'HP')+'/s · 6 m'))
    await page.screenshot({path:dir+'/'+id+'.png'})
    await button.click()
    await button.waitFor({state:'detached'})
    assert.ok(state.players[0].tech.includes(id))
    await page.reload()
    await page.locator('#status').getByText(/online/).waitFor()
    assert.equal(state.players[0].tech.filter(t=>t===id).length,1)
    assert.deepEqual(errors,[])
    console.log(profile,lang,id,rate,'ship repair verified')
    await page.close()
    return
  }
  const sight=epoch===3
  const research=page.getByRole('button',{name:sight?/^Öllampe/:/^Pulley/})
  await research.waitFor()
  assert.match(await research.getAttribute('title'),sight?/Gebäudesicht \+1/:/Building HP \+50 % of base HP/)
  assert.match(await page.textContent('#info'),sight?/1000 \/ 1000 · Sichtweite 12/:/1000 \/ 1000 · Sight 13/)
  await checkOutline(sight?441:529)
  await page.screenshot({path:dir+'/'+profile+'-before.png'})
  await research.click()
  await research.waitFor({state:'detached'})
  await page.locator('#info').getByText(sight?/Sichtweite 13/:/1500 \/ 1500 · Sight 13/).waitFor()
  await checkOutline(529)
  console.log(profile,await page.evaluate(async()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const renderer=gl.getExtension('WEBGL_debug_renderer_info')
    const frames=[]
    for(let i=0;i<=30;i++)frames.push(await new Promise(requestAnimationFrame))
    return {gpu:renderer&&gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL),fps:30000/(frames.at(-1)-frames[0])}
  }))
  await page.screenshot({path:dir+'/'+profile+'-after.png'})
  await page.keyboard.press('Space')
  await page.locator('#info').getByText(sight?/Sichtweite 18/:/6000 \/ 6000.*Sight 18/).waitFor()
  await checkOutline(1009)
  await page.reload()
  await page.locator('#info').getByText(sight?/Sichtweite 18/:/6000 \/ 6000.*Sight 18/).waitFor()
  await checkOutline(1009)
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  await run('EE',3,'de')
  await run('EE',4,'de')
  await run('AoC',4,'en')
  await run('EE',5,'de')
  await run('AoC',8,'en')
  await run('EE',11,'de')
  console.log('University research branches passed in Chromium')
}finally{await browser.close()}
