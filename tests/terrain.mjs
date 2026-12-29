import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/terrain/'+(process.argv[2]||'current')
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.goto((process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=terrain-'+Date.now()+(process.env.LITE?'&lite':''))
  await page.locator('#status').getByText(/online/).waitFor({timeout:60000})
  const map=page.locator('#map'),box=await map.boundingBox()
  for(const [name,x,z,zoom] of [['town',-10,16,0],['bank-wide',-11,4,0],['bank-mid',-11,4,-680],['shore',-11,4,-570],['path',-5,10,0],['crossing',0,1,680]]){
    await map.click({position:{x:box.width*(.5+x/100),y:box.height*(.5+z/100)}})
    await page.mouse.move(800,450)
    if(zoom)await page.mouse.wheel(0,zoom)
    await page.waitForTimeout(500)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))))
    await page.screenshot({path:dir+'/'+name+'.png'})
    assert.deepEqual(errors,[])
  }
  const textures=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/terrain/')).map(r=>r.name))
  assert.equal(textures.length,process.env.LITE?3:9)
  assert.ok(textures.every(url=>url.startsWith(new URL(page.url()).origin+'/terrain/')))
  console.log(dir,'town, shore, path and crossing rendered')
}finally{await browser.close()}
