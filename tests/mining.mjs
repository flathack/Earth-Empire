import assert from 'node:assert/strict'
import {presetBrowser} from './preset-browser.mjs'

await presetBrowser({power:'mining',number:21,epoch:1,hints:{de:/Fortgeschrittener Bergbau/,en:/Advanced Mining/}},
  async({page,profile,preset,lang,hint,active,errors,send,wait,workers,current,reload})=>{
    assert.equal(current().harvest,2)
    for(const n of [1,2,3,4,5]){
      const title=await page.locator('#stock span:nth-child('+n+')').getAttribute('title')
      assert.equal(hint.test(title),active&&n!==2)
    }
    const town=current().entities.find(e=>e.owner===0&&e.type==='town')
    for(let i=0;i<4;i++)await send({type:'train',kind:'villager',ids:[town.id]})
    await wait(()=>workers().length===8)
    const limit=active?7:6
    const target=current().entities.find(e=>e.type==='berries').id
    const ids=workers().map(w=>w.id)
    const assigned=()=>workers().filter(w=>w.order?.target===target).length
    await send({type:'gather',target,ids:ids.slice(0,limit)})
    await wait(()=>assigned()===limit)
    await send({type:'gather',target,ids:[ids[limit]]})
    await page.locator('#notice').filter({hasText:lang==='de'?'Höchstens '+limit:'Up to '+limit}).waitFor({timeout:5000})
    assert.equal(errors.shift(),'gatherFull')
    assert.equal(assigned(),limit)
    await reload()
    assert.equal(assigned(),limit)
    assert.deepEqual(errors,[])
    console.log(profile,preset,lang,limit,'workers, rejection and reload passed')
  })
