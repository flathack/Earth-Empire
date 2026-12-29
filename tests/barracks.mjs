import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/barracks'
await mkdir(dir,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const base=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?profile=AoC&stock=deathmatch'
  for(const [age,name] of [[1,'Keulenkämpfer'],[4,'Phalanx'],[11,'Marineinfanterist'],[15,'Wachmann']]){
    await page.goto(base+'&startEpoch='+age+'&room=infantry-'+Date.now())
    await page.getByText('Spieler 1 · 1/2 online').waitFor()
    await page.mouse.click(830,460)
    await page.locator('#name').getByText('Kaserne').waitFor({timeout:4000})
    const train=page.getByRole('button',{name:new RegExp('^'+name+' ·')})
    assert.equal(await page.locator('#relief').getAttribute('data-kind'),'barracks')
    assert.equal(await train.getAttribute('data-unit'),({1:'clubman',4:'phalanx',11:'marine',15:'watchman'})[age])
    assert.match(await train.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/portraits\.webp/)
    await train.click({timeout:4000})
    await page.locator('#info').getByText(new RegExp(name)).waitFor({timeout:4000})
    assert.ok(await page.locator('#actions').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'clipped commands at epoch '+age)
    await page.screenshot({path:dir+'/era-'+age+'.png'})
    await page.locator('#info').getByText(new RegExp(name)).waitFor({state:'detached',timeout:15000})
  }
  assert.deepEqual(errors,[])
  console.log('Barracks production passed from Prehistoric to Space Age in Chromium')
}catch(err){
  await browser.contexts()[0]?.pages()[0]?.screenshot({path:dir+'/failure.png'})
  throw err
}finally{await browser.close()}
