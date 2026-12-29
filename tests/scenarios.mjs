import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080',dir='build/scenarios'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
page.setDefaultTimeout(15000)
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('dialog',d=>d.accept())
const el=selector=>page.locator(selector)
const click=selector=>el(selector).click()
const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:86})
async function upload(data){
  await el('#file').setInputFiles({name:'story.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
}
async function capture(){
  const download=page.waitForEvent('download')
  await click('#export')
  return JSON.parse(await readFile(await (await download).path(),'utf8'))
}
try{
  await page.goto(root+'/editor.html')
  await el('[name=title]').waitFor()
  await shot('editor')
  await el('#chapter').selectOption('1')
  assert.ok(await el('#play').isDisabled())
  await el('#chapter').selectOption('0')
  await el('#tool').selectOption('tree')
  await el('#terrain').click({position:{x:218,y:315}})
  await el('article').nth(1).waitFor()
  await el('article').nth(1).locator('button').click()
  await el('#tool').selectOption('area')
  await el('#terrain').click({position:{x:242,y:297}})
  await el('article').nth(1).waitFor()
  await click('#save')
  await page.reload()
  const pack=await capture()
  assert.equal(pack.chapters[0].areas.length,2)
  assert.equal(pack.chapters[0].objects[0].x,-6.125)
  const bad=structuredClone(pack)
  bad.chapters[0].rules[1].target='not here'
  await upload(bad)
  await el('#status.bad').waitFor()
  assert.match(await el('#status').textContent(),/Regel 2/)
  assert.deepEqual(await capture(),pack)
  await upload(pack)
  await el('#status').getByText(/Import geprüft/).waitFor()
  await click('#save')
  await click('#play')
  await el('#dispatch[data-tick="1"]').waitFor()
  await page.waitForTimeout(2400)
  await shot('camera')
  // Frame the forward soldier between the town and the marked ford.
  await page.mouse.move(432,397)
  await page.mouse.down()
  await page.mouse.move(517,479,{steps:6})
  await page.mouse.up()
  await page.mouse.click(640,400,{button:'right'})
  await el('#next-chapter:visible').waitFor()
  await click('#next-chapter')
  await el('#mission-title').getByText(/Neue Hände/).waitFor()
  const room=page.url()
  await click('#restart')
  await page.waitForURL(u=>u.href!==room)
  await el('#mission-title').getByText(/Neue Hände/).waitFor()
  await page.reload()
  await el('#objective').getByText(/fünften Bürger/).waitFor()
  await page.getByRole('button',{name:/^Bürger · 50 Nahrung/}).click()
  const fps=await page.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame)
    const t=await frame()
    for(let i=1;i<60;i++)await frame()
    return (60000/(await frame()-t)).toFixed(1)
  })
  await el('#dispatch').getByText('Kampagne abgeschlossen').waitFor()
  await shot('victory')
  await click('#return-editor')
  await el('[name=title]').waitFor()
  assert.equal(await el('#chapter').inputValue(),'1')
  assert.ok(await el('#play').isEnabled())
  assert.deepEqual(await capture(),pack)
  await el('[name=terrain]').selectOption('1')
  await el('[name=size]').selectOption('2')
  await shot('generated')
  await page.setViewportSize({width:390,height:844})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log('Import, missing reference, campaign, restart, reload, training and victory passed',fps,'FPS')
}catch(error){
  await shot('failed')
  console.error(page.url(),errors,(await page.locator('body').innerText()).slice(0,350))
  throw error
}finally{await browser.close()}
