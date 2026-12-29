import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080',dir='build/translation'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
async function run(lang,width,height){
  const en=lang==='en',name=lang+'-'+width
  const page=await browser.newPage({viewport:{width,height}})
  page.setDefaultTimeout(15500)
  const el=sel=>page.locator(sel),click=sel=>el(sel).click()
  const shot=kind=>page.screenshot({path:dir+'/'+name+'-'+kind+'.jpg',quality:85})
  const errors=[],dialogs=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',d=>{dialogs.push(d.message());d.dismiss()})
  async function checkEnd(stage){
    await el('#watch-replay:visible').waitFor()
    const replay=await el('#watch-replay').boundingBox(),panel=await el('#mission').boundingBox()
    assert.ok(replay.y+replay.height<=panel.y||panel.x+panel.width<=replay.x)
    await shot(stage)
  }
  async function capture(){
    const file=page.waitForEvent('download')
    await click('#export')
    return JSON.parse(await readFile(await (await file).path(),'utf8'))
  }
  async function upload(data){
    await el('#file').setInputFiles({name:'story.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  }
  const title=en?'On the south bank':'Am Südufer'
  const other=en?'Am Südufer':'On the south bank'
  const brief=en?'The ford lies east':'Die Furt liegt'
  const room=()=>new URL(page.url()).searchParams.get('room')
  try{
    await page.goto(root+'/?room=lang-'+name+'-'+Date.now()+'&lang='+lang)
    await click('#room')
    await click('#stories a:first-child')
    await el('#title').getByText(en?'A place at the hearth':'Ein Platz am Herd').waitFor()
    await click('#language')
    assert.equal(await el('#title').textContent(),en?'Ein Platz am Herd':'A place at the hearth')
    await click('#language')
    await click('header a:last-child')
    await el('[name=title]').waitFor()
    assert.equal(await el('[name=title]').inputValue(),title)
    const pack=await capture()
    const bad=structuredClone(pack)
    bad.chapters[0].rules[1].target='missing'
    await upload(bad)
    await el('#status.bad').waitFor()
    assert.match(await el('#status').innerText(),en?/Rule 2 .*area reference/:/Regel 2 .*Gebietsverweis/)
    await shot('editor')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await click('#remove')
    assert.equal(dialogs.pop(),en?'Remove this chapter from the draft?':'Kapitel aus diesem Entwurf entfernen?')
    await click('#play')
    await el('#dispatch').getByText(brief).waitFor()
    assert.match(await el('#mission-title').innerText(),new RegExp(title))
    await click('#briefing')
    await page.waitForTimeout(300)
    assert.ok(await el('#mission').isHidden())
    await click('#history-open')
    await el('#history-list').getByText(brief).waitFor()
    assert.equal(await el('#history-list li').count(),1)
    await shot('history')
    await click('#history-close')
    await click('#briefing')
    assert.ok(await el('#mission').isVisible())
    const first=room()
    await click('#room')
    await click('#language')
    await el('#mission-title').getByText(other).waitFor()
    assert.equal(room(),first)
    await click('#room')
    await click('#language')
    await el('#mission-title').getByText(title).waitFor()
    await el('#dispatch').getByText(brief).waitFor()
    // Restart once to see the scripted pan from its first tick.
    await click('#restart')
    await page.waitForURL(u=>u.searchParams.get('room')!==first)
    await el('#dispatch').getByText(brief).waitFor()
    await page.waitForTimeout(2450)
    await shot('mission')
    const cx=width/2,cy=height/2,k=height/800
    await page.mouse.move(Math.max(2,cx-206*k),cy-5)
    await page.mouse.down()
    await page.mouse.move(cx-123*k,cy+74*k,{steps:6})
    await page.mouse.up()
    await page.mouse.click(cx,cy,{button:'right'})
    await el('#next-chapter:visible').waitFor()
    await checkEnd('unlocked')
    await click('#next-chapter')
    await el('#objective').getByText(en?/fifth citizen/:/fünften Bürger/).waitFor()
    const second=room()
    await click('#return-editor')
    await el('#resume').waitFor()
    await click('#language')
    assert.equal(await el('#chapter').inputValue(),'1')
    assert.ok(await el('#play').isEnabled())
    await click('#language')
    await click('#resume')
    await el('#objective').getByText(en?/fifth citizen/:/fünften Bürger/).waitFor()
    assert.equal(room(),second)
    await page.getByRole('button',{name:en?/^Citizen · 50 Food/:/^Bürger · 50 Nahrung/}).click()
    const fps=await page.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame)
      const now=await frame()
      for(let i=1;i<60;i++)await frame()
      return (60000/(await frame()-now)).toFixed(1)
    })
    await el('#dispatch').getByText(en?'Campaign complete':'Kampagne abgeschlossen').waitFor()
    await checkEnd('complete')
    await click('#return-editor')
    await el('#resume').waitFor()
    pack.chapters[0].objective='Bürger · Citizen · <b>Ü</b>'
    await upload(pack)
    await el('#status').getByText(en?/Import checked/:/Import geprüft/).waitFor()
    await click('#language')
    assert.equal(await el('[name=title]').inputValue(),'Am Südufer')
    assert.deepEqual(await capture(),pack)
    await el('[name=title]').fill('Eigen · 🏔')
    await el('[name=title]').blur()
    await click('#language')
    assert.equal(await el('[name=title]').inputValue(),'Eigen · 🏔')
    await click('#save')
    await page.reload()
    pack.chapters[0].title='Eigen · 🏔'
    assert.deepEqual(await capture(),pack)
    assert.deepEqual(errors,[])
    console.log(name,'both chapters, resume, import and draft passed',fps,'FPS')
  }catch(error){
    await shot('failed')
    console.error(name,page.url(),errors,(await el('body').innerText()).slice(0,320))
    throw error
  }finally{await page.close()}
}
try{
  for(const [w,h] of [[390,844],[1280,800]])await Promise.all(['en','de'].map(lang=>run(lang,w,h)))
}finally{await browser.close()}
