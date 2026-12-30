import assert from 'node:assert/strict'
import {presetBrowser} from './preset-browser.mjs'

await presetBrowser({power:'palisades',number:12,epoch:4,hints:{de:/Palisaden/,en:/Palisades/}},
  async({page,profile,lang,active,current,reload,snap,wait})=>{
    const de=lang==='de'
    const label=de?/Palisaden \+4 Rüstung/:/Palisades \+4 armor/
    assert.equal(current().players[0].palisades,active?1:undefined)
    await page.locator('#name').getByText(de?'Stadtzentrum':'Town centre',{exact:true}).waitFor()
    const button=page.locator('[data-command=palisades]')
    assert.equal(await button.count(),active?1:0)
    if(active){
      await button.hover()
      const help=page.locator('#action-help')
      await help.filter({hasText:de?/Rüstung/:/armor/}).waitFor()
      const text=await help.textContent()
      assert.equal(text.match(/Palisaden|Palisades/g)?.length,1)
      assert.equal(text.match(/12 s/g)?.length,1)
      assert.match(text,/10 s/)
      await button.click()
      await page.locator('#info').filter({hasText:label}).waitFor()
      assert.ok(await button.isDisabled())
    }
    const info=await page.locator('#info').textContent()
    assert.equal(label.test(info),active,info)
    const casts=current().players[0].palisadeCasts
    const cast=casts?.at(-1)
    if(active){
      assert.ok(cast)
      // Exercise a late reconnect as well as an immediate one. At double
      // speed even a normal CI reload can take longer than the protection.
      if(!de){
        await snap('town')
        await wait(()=>current().tick>=cast.tick+120)
      }
    }else assert.equal(casts,undefined)
    await reload()
    assert.equal(current().players[0].palisades,active?1:undefined)
    await page.locator('#name').getByText(de?'Stadtzentrum':'Town centre',{exact:true}).waitFor()
    assert.deepEqual(current().players[0].palisadeCasts,casts)
    const armor=page.locator('#info').filter({hasText:label})
    if(active){
      const expiry=cast.tick+120
      const visible=await armor.isVisible()
      // If the effect expired while reading the DOM, check the settled HUD below.
      if(current().tick<expiry)assert.ok(visible,'missing protection before tick '+expiry)
      console.log(lang,'rejoined at tick',current().tick,'expiry',expiry)
      await wait(()=>current().tick>=expiry)
      await armor.waitFor({state:'hidden'})
      assert.ok(await button.isEnabled())
      await button.click()
      await wait(()=>current().players[0].palisadeCasts.at(-1).tick>=expiry)
      await armor.waitFor()
      assert.equal(current().players[0].palisadeCasts.at(-1).id,cast.id)
    }else assert.equal(await armor.count(),0)
    console.log(profile,lang,'palisades',current().players[0].palisades??0,'verified across reload')
  })
