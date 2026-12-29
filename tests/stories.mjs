import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080',dir='build/stories'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
page.setDefaultTimeout(18000)
const el=selector=>page.locator(selector),click=selector=>el(selector).click()
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:86})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
  await page.goto(root+'/editor.html')
  await el('[name=title]').fill('Eigenes Kapitel')
  await el('[name=title]').blur()
  await click('#save')
  const draft=await page.evaluate(()=>localStorage.getItem('earth:campaign:1'))
  assert.match(draft,/Eigenes Kapitel/)
  await page.goto(root+'/campaigns.html')
  await el('#title').getByText('Ein Platz am Herd').waitFor()
  assert.equal(await el('#books button').count(),9)
  assert.equal(await el('#chapters button:disabled').count(),7)
  await shot('library')
  await click('#play')
  await el('#goals li').waitFor()
  assert.match(await el('#goals').textContent(),/5 Bürger/)
  await page.getByRole('button',{name:/^Bürger · 50 Nahrung/}).click()
  const fps=await page.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame)
    const start=await frame()
    for(let i=1;i<60;i++)await frame()
    return (60000/(await frame()-start)).toFixed(1)
  })
  await shot('lesson')
  await page.reload()
  await el('#next-chapter:visible').waitFor()
  assert.equal(await el('#goals .done').count(),1)
  await click('#next-chapter')
  await el('#mission-title').getByText(/Der gelbe Kreis/).waitFor()
  const second=page.url()
  await click('#return-editor')
  await el('#title').getByText('Der gelbe Kreis').waitFor()
  await page.reload()
  await el('#chapters button:enabled').first().waitFor()
  assert.equal(await el('#chapters button:enabled').count(),2)
  await click('#resume')
  await el('#mission-title').getByText(/Der gelbe Kreis/).waitFor()
  assert.equal(page.url(),second)
  await click('#return-editor')
  for(let i=1;i<5;i++){
    await el('#books button').nth(i).click()
    assert.equal(await el('#chapters button:enabled').count(),1)
  }
  await shot('pass')
  await click('#play')
  await el('#mission-title').getByText(/Vor dem Aufstieg/).waitFor()
  assert.equal(await el('#goals li').count(),2)
  await click('#return-editor')
  await el('#books button').first().click()
  assert.equal(await el('#chapters button:enabled').count(),2)
  assert.equal(await page.evaluate(()=>localStorage.getItem('earth:campaign:1')),draft)
  await page.setViewportSize({width:390,height:844})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log('Lesson passed, chapter 2 resumed and campaign progress isolated.',fps,'FPS')
}catch(error){
  await shot('failed')
  console.error(page.url(),errors,(await page.locator('body').innerText()).slice(0,320))
  throw error
}finally{await browser.close()}
