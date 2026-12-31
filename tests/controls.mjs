import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/controls'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(7500)
  const errors=[],commands=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='command')commands.push(packet.cmd)
  }))
  await page.addInitScript(()=>{
    const rect=CanvasRenderingContext2D.prototype.strokeRect
    CanvasRenderingContext2D.prototype.strokeRect=function(x,y,w,h){
      if(this.canvas.id==='map')window.camera={x:x+w/2,z:y+h/2,w}
      return rect.call(this,x,y,w,h)
    }
  })
  const camera=()=>page.evaluate(()=>window.camera)
  const online=async()=>{
    await page.locator('#status').getByText(/online/).waitFor()
    await page.waitForFunction(()=>window.camera)
    await page.waitForTimeout(300)
  }
  await page.goto(origin+'/?room=controls-'+lang+'-'+Date.now()+'&lang='+lang)
  await online()
  const name=page.locator('#name')
  const citizen=lang==='de'?'Bürger':'Citizen'
  const town=lang==='de'?'Stadtzentrum':'Town centre'
  const selected=n=>n+(lang==='de'?' ausgewählt':' selected')
  assert.equal(await name.textContent(),town)
  const age=page.locator('#actions button').filter({hasText:/1\/2/})
  assert.ok(await age.isDisabled())
  assert.match(await age.getAttribute('title'),/1000/)
  await page.click('#controls-open')
  assert.equal(await page.textContent('#controls-title'),lang==='de'?'Steuerung':'Controls')
  const powers=['storm','quake','hurricane','volcano','malaria','plague']
  const names=lang==='de'?['Feuersturm','Erdbeben','Hurrikan','Vulkan','Malaria','Pest']:
    ['Firestorm','Earthquake','Hurricane','Volcano','Malaria','Plague']
  for(const [i,power] of powers.entries()){
    assert.equal(await page.locator('#key-'+power).evaluate(el=>el.parentElement.firstChild.textContent),names[i])
  }
  await page.selectOption('#key-stop','KeyX')
  await page.selectOption('#key-trainVillager','KeyT')
  await page.selectOption('#key-advanceAge','KeyU')
  await page.selectOption('#key-cancelJob','KeyJ')
  await page.selectOption('#key-up','ArrowUp')
  assert.ok(await page.locator('#controls').evaluate(el=>el.scrollHeight<=el.clientHeight+1))
  await page.screenshot({path:dir+'/'+lang+'-controls.jpg'})
  await page.click('#keys-save')
  await page.reload()
  await online()
  assert.match(await age.getAttribute('title'),/ · U$/)
  await page.keyboard.press('u')
  await page.mouse.click(538,354)
  assert.equal(await name.textContent(),citizen)
  await page.keyboard.down('Control')
  await page.mouse.click(636,329)
  await page.keyboard.up('Control')
  assert.equal(await name.textContent(),selected(2))
  await page.mouse.dblclick(538,354)
  assert.equal(await name.textContent(),selected(4))
  assert.match(await page.textContent('#stop'),/ · X$/)
  await page.keyboard.press('Shift+1')
  await page.locator('#notice').getByText(/Gruppe gespeichert|Group saved/).waitFor()
  await page.keyboard.press('Space')
  assert.equal(await name.textContent(),town)
  await page.evaluate(()=>{
    for(const key of ['Digit1','KeyX','KeyW']){
      const event=new KeyboardEvent('keydown',{code:key,ctrlKey:true,cancelable:true,bubbles:true})
      if(!document.body.dispatchEvent(event))throw Error('Browser shortcut captured')
    }
  })
  await page.keyboard.press('1')
  assert.equal(await name.textContent(),selected(4))
  await page.click('#chat-toggle')
  await page.locator('#chat-input').pressSequentially('x 1 z')
  await page.keyboard.press('Escape')
  assert.equal(await name.textContent(),selected(4))
  assert.deepEqual(commands,[])
  const start=await camera()
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(z=>window.camera.z<z-1,start.z)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  const stopped=await camera()
  await page.waitForTimeout(200)
  assert.deepEqual(await camera(),stopped)
  await page.keyboard.up('ArrowUp')
  await page.locator('#world').dispatchEvent('wheel',{deltaY:-300})
  await page.waitForFunction(w=>window.camera.w<w,start.w)
  await page.keyboard.press('1')
  await page.keyboard.press('1')
  await page.waitForTimeout(100)
  const group=await camera()
  for(const [width,height,scale] of [[1280,800,100],[1024,640,115],[800,600,125],[640,480,85]]){
    await page.setViewportSize({width,height})
    await page.click('#controls-open')
    assert.equal(await page.inputValue('#key-plague'),'KeyV')
    assert.ok(await page.locator('#controls').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.selectOption('#hud-scale',String(scale))
    await page.click('#keys-save')
    await page.waitForTimeout(200)
    assert.ok(await page.isVisible('#status'))
    const result=await page.evaluate(async()=>{
      const parts=['header','#stock','footer','footer section','#actions','#map']
      const overflow=parts.filter(s=>{
        const el=document.querySelector(s),box=el.getBoundingClientRect()
        return box.x<-.5||box.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1
      })
      const stamps=[]
      for(let i=0;i<=30;i++)stamps.push(await new Promise(requestAnimationFrame))
      return {overflow,fps:30000/(stamps.at(-1)-stamps[0])}
    })
    console.log(lang,width,scale,result)
    assert.deepEqual(result.overflow,[])
    const map=page.locator('#map'),box=await map.boundingBox()
    await page.mouse.click(box.x+box.width*.75,box.y+box.height*.25)
    await page.waitForTimeout(150)
    const center=await camera()
    assert.ok(Math.abs(center.x-129)<2&&Math.abs(center.z-43)<2,JSON.stringify(center))
    await page.keyboard.press('1')
    await page.keyboard.press('1')
    await page.waitForTimeout(120)
    assert.deepEqual(await camera(),group)
    await page.screenshot({path:dir+'/'+lang+'-'+width+'.jpg'})
    await page.keyboard.press('Space')
    await page.mouse.click(box.x+box.width*.75,box.y+box.height*.25,{button:'right'})
    await page.waitForTimeout(120)
    const rally=commands.shift()
    assert.equal(rally?.type,'rally')
    assert.ok(Math.abs(rally.x-25)<1&&Math.abs(rally.z+25)<1,JSON.stringify(rally))
    await page.keyboard.press('1')
    await page.keyboard.press('1')
  }
  await page.setViewportSize({width:1280,height:800})
  const map=page.locator('#map')
  await map.click({button:'right',position:{x:50,y:110}})
  await map.click({button:'right',modifiers:['Shift'],position:{x:104,y:114}})
  await page.keyboard.press('p')
  await page.keyboard.press('x')
  await page.waitForTimeout(200)
  assert.deepEqual(commands.map(c=>c.type),['move','move','stop'])
  assert.equal(commands[1].append,true)
  assert.ok(commands.every(c=>c.ids.length===4))
  await page.keyboard.press('Space')
  const train=page.locator('#trainVillager')
  assert.match(await train.getAttribute('title'),/ · T$/)
  const before=commands.length
  await page.keyboard.press('v')
  await page.keyboard.press('t')
  await page.locator('#progress').waitFor()
  await page.waitForFunction(()=>document.querySelector('#progress').value>0)
  assert.deepEqual(commands.slice(before).map(cmd=>[cmd.type,cmd.kind]),[['train','villager']])
  assert.match(await page.textContent('#stock'),/1150/)
  assert.match(await page.textContent('#cancelJob'),/ · J$/)
  await page.keyboard.press('k')
  await page.keyboard.press('j')
  await page.locator('#cancelJob').waitFor({state:'detached'})
  assert.deepEqual(commands.slice(before).map(cmd=>[cmd.type,cmd.kind]),[['train','villager'],['cancel','villager']])
  assert.match(await page.textContent('#stock'),/1200/)
  await page.click('#controls-open')
  await page.click('#keys-reset')
  await page.click('#keys-save')
  await page.click('#controls-open')
  assert.equal(await page.inputValue('#key-stop'),'KeyP')
  assert.equal(await page.inputValue('#key-advanceAge'),'KeyN')
  assert.equal(await page.inputValue('#key-cancelJob'),'KeyK')
  await page.click('#keys-cancel')
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  for(const lang of ['de','en'])await run(lang)
}finally{await browser.close()}
