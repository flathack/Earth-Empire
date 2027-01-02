// The loading bar beside the age, shared by both HUD tests (#645).
import assert from 'node:assert/strict'
export async function checkAgeProgress(page,name){
  const read=()=>page.evaluate(()=>{
    const bar=document.querySelector('#age-progress'),box=bar.getBoundingClientRect()
    return {value:+bar.getAttribute('aria-valuenow'),text:bar.innerText,width:parseFloat(bar.firstChild.style.width),
      size:[box.width,box.height],inside:box.bottom<=document.querySelector('header').getBoundingClientRect().bottom+1}
  })
  await page.waitForSelector('#age-progress',{state:'visible'})
  const first=await read()
  await page.waitForFunction(width=>parseFloat(document.querySelector('#age-progress i').style.width)>width,first.width)
  const later=await read()
  assert.match(later.text,new RegExp('^'+name+' · \\d+ s$'))
  assert(later.value>=first.value&&later.value<=100)
  assert(later.size[0]>100&&later.size[1]>=12&&later.inside,JSON.stringify(later))
}
