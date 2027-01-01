import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const dir='build/planet-atlas'
await mkdir(dir,{recursive:true})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base+'/planet.html?seed=42&profile=AoC&startEpoch=1&stock=deathmatch&speed=1#solo')
  await page.waitForSelector('#contacts .modelled.selected')
  for(const kind of ['Villager','TownCentre','Barracks']){
    const pin=page.locator('#contacts .ally[data-kind='+kind+']').first()
    await page.selectOption('#unit',await pin.getAttribute('data-contact'))
    await page.click('#centreUnit')
    await page.mouse.move(960,540)
    await page.mouse.wheel(0,-2000)
    await page.waitForSelector('#contacts .selected.modelled[data-kind='+kind+']')
    assert.equal(await pin.evaluate(el=>getComputedStyle(el).outlineStyle),'none')
    // At closest zoom the gold band crosses the front of the footprint.
    // The opposite arc disappears behind the avatar's legs or the building.
    // Retry while the software renderer catches up with the zoom command.
    let pixels
    for(let i=0;i<10;i++){
      const png=await page.screenshot({path:dir+'/ring-'+kind+'.png'})
      pixels=await page.evaluate(async data=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
        const ctx=new OffscreenCanvas(120,620).getContext('2d')
        ctx.drawImage(image,-900,-230)
        image.close()
        const rgba=ctx.getImageData(0,0,120,620).data
        let front=0,behind=0,side=0
        for(let i=0;i<rgba.length;i+=4){
          if(rgba[i]<185||Math.abs(rgba[i+1]-224)>52||Math.abs(rgba[i+2]-155)>46)continue
          const x=Math.abs((i/4)%120-59.5),y=Math.floor(i/480)-310
          if(x<8&&y>0)front++
          if(x<8&&y<0)behind++
          if(x>15&&y<0)side++
        }
        return {front,behind,side}
      },png.toString('base64'))
      if(pixels.front>5&&pixels.behind<pixels.front/2&&(kind!=='Villager'||pixels.side>5))break
    }
    assert.ok(pixels.front>5&&pixels.behind<pixels.front/2,kind+' '+JSON.stringify(pixels))
    if(kind==='Villager')assert.ok(pixels.side>5)
  }
  await page.click('#overview')
  await page.waitForSelector('#contacts .selected:not(.modelled)')
  assert.equal(await page.locator('#contacts .selected').evaluate(el=>getComputedStyle(el).outlineStyle),'solid')
  assert.deepEqual(errors,[])
  console.log('Depth-tested selection under villagers and buildings, plus overview markers passed')
}finally{await browser.close()}
