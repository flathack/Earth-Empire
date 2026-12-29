import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Exercise the live selection. Restore the camera viewport for the next order.
export async function inspectSelection(page,lang,subject){
  const dir='build/hud'
  await mkdir(dir,{recursive:true})
  const original=page.viewportSize()
  const kind=await page.locator('#relief').getAttribute('data-kind')
  try{
    for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[390,844]]){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(250)
      const failures=await page.evaluate(()=>{
        const ids=['selection','actions','stock','map','navigation','commands','economy']
        return ids.filter(id=>{
          const el=document.getElementById(id),r=el.getBoundingClientRect()
          return !r.width||r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
            (el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).overflowX==='hidden')
        })
      })
      const label=lang+'-'+subject+'-'+width
      await page.screenshot({path:dir+'/'+label+'.jpg',quality:90})
      assert.deepEqual(failures,[],label)
      assert.equal(await page.locator('#relief').getAttribute('data-kind'),kind,label)
    }
  }finally{
    await page.setViewportSize(original)
    await page.waitForTimeout(300)
  }
}
