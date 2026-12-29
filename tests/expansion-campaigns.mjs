// Verify EE vs AoC campaign progress isolation, Epoch XV AoC display,
// bilingual switching (DE/EN), and mobile + desktop layouts in real Chromium.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080',dir='build/expansion-campaigns'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
page.setDefaultTimeout(20000)
const el=sel=>page.locator(sel),click=sel=>el(sel).click()
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:86})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
  await page.goto(root+'/campaigns.html')
  await el('#title').getByText('Ein Platz am Herd').waitFor()
  assert.equal(await el('#books button').count(),9)
  assert.match(await el('#detail').textContent(),/^EE · Epoche 3/)

  // Complete EE learning chapter 1 -> unlocks chapter 2 in EE school only.
  await click('#play')
  await el('#goals li').waitFor()
  await page.getByRole('button',{name:/^Bürger · 50 Nahrung/}).click()
  await el('#next-chapter:visible').waitFor()
  await click('#return-editor')
  await el('#chapters button:enabled').first().waitFor()
  assert.equal(await el('#chapters button:enabled').count(),2)

  // Switch to AoC learning campaign (6th book, index 5): still only 1 chapter unlocked!
  await el('#books button').nth(5).click()
  await el('#story').getByText('Die Flussschule · Erweiterung').waitFor()
  assert.match(await el('#detail').textContent(),/^AoC · Epoche 3/)
  assert.equal(await el('#chapters button:enabled').count(),1)

  // Complete AoC learning chapter 1 -> unlocks chapter 2 in AoC school, survives reload & resume.
  await click('#play')
  await el('#goals li').waitFor()
  await page.getByRole('button',{name:/^Bürger · 50 Nahrung/}).click()
  const fps=await page.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame)
    const t0=await frame()
    for(let i=1;i<60;i++)await frame()
    return (60000/(await frame()-t0)).toFixed(1)
  })
  await el('#next-chapter:visible').waitFor()
  await click('#next-chapter')
  await el('#mission-title').getByText(/Der gelbe Kreis/).waitFor()
  const aocCh2Url=page.url()
  await click('#return-editor')
  await page.reload()
  await el('#chapters button:enabled').first().waitFor()
  assert.equal(await el('#chapters button:enabled').count(),2)
  await click('#resume')
  await el('#mission-title').getByText(/Der gelbe Kreis/).waitFor()
  assert.equal(page.url(),aocCh2Url)

  // Return to library, inspect AoC campaign 3 (stern, Digital..Space Age), toggle EN/DE.
  await click('#return-editor')
  await el('#books button').nth(8).click()
  await el('#story').getByText('Die Werften der Morgenröte').waitFor()
  assert.match(await el('#detail').textContent(),/^AoC · Epoche 13/)
  assert.equal(await el('#chapters button:enabled').count(),1)
  await shot('aoc-stern-de')
  await click('#language')
  await el('#story').getByText('Yards of Dawn').waitFor()
  assert.match(await el('#detail').textContent(),/^AoC · Epoch 13/)
  await shot('aoc-stern-en')
  await page.setViewportSize({width:390,height:844})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log('EE/AoC campaign progress isolated, resume and EN/DE passed',fps,'FPS')
}catch(error){
  await shot('failed')
  console.error(page.url(),errors,(await page.locator('body').innerText()).slice(0,320))
  throw error
}finally{await browser.close()}
