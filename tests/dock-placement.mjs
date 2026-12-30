// The river map is 100 m wide. Aim halfway across the 3.8–5.5 m bank,
// allowing for responsive HUD sizing, borders and integer mouse pixels.
export async function dockPreview(page,button){
  const position=await page.locator('#map').evaluate(map=>{
    const rect=map.getBoundingClientRect()
    return {
      x:Math.round(rect.left+(map.clientLeft+map.clientWidth*(.5-13/100))*rect.width/map.offsetWidth),
      y:Math.round(rect.top+(map.clientTop+map.clientHeight*(.5+4.65/100))*rect.height/map.offsetHeight)
    }
  })
  await page.mouse.click(position.x,position.y)
  await page.mouse.move(640,350)
  await page.mouse.wheel(0,-920)
  await button.click()
  await page.mouse.move(643,399)
  // Picking uses the last rendered camera matrix, including in Lite mode.
  await page.locator('#world').evaluate(canvas=>new Promise(resolve=>{
    canvas.addEventListener('earth-render',()=>resolve(true),{once:true})
  }),undefined,{timeout:60000})
}
