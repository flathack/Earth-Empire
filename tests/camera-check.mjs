import assert from 'node:assert/strict'

// Sample the actual view matrix after the main pass. Ignore offscreen mirrors.
export async function watchCamera(page){
  await page.evaluate(async()=>{
    const {Scene}=await import('three')
    const original=Scene.prototype.onAfterRender
    const sample=window.cameraSample={frames:0}
    Scene.prototype.onAfterRender=function(renderer,scene,camera){
      original.call(this,renderer,scene,camera)
      if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
      const m=camera.matrixWorld.elements
      sample.yaw=Math.atan2(m[8],m[10])
      sample.frames++
      sample.start??=performance.now()
      sample.end=performance.now()
    }
  })
  await page.waitForFunction(()=>window.cameraSample.frames>=3)
  return page.evaluate(()=>window.cameraSample.yaw)
}

export function sameAngle(actual,expected){
  const delta=actual-expected
  assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<1e-8,
    'unexpected camera yaw '+actual+' vs '+expected)
}

// Compare the centre of real screenshots without HUD and chat. Downsampling
// keeps moving leaves and pedestrians from dominating the comparison.
export async function capture(page,path){
  const image=await page.screenshot({path})
  return page.evaluate(async png=>{
    const data=Uint8Array.from(atob(png),c=>c.charCodeAt(0))
    const bitmap=await createImageBitmap(new Blob([data],{type:'image/png'}))
    const ctx=new OffscreenCanvas(100,50).getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(bitmap,240,150,800,400,0,0,100,50)
    bitmap.close()
    return Array.from(ctx.getImageData(0,0,100,50).data).filter((_,i)=>i%4!==3)
  },image.toString('base64'))
}

export async function checkReconnect(page,key,initial,dir,prefix){
  const start=await page.evaluate(()=>window.cameraSample.yaw)
  await page.keyboard.down(key)
  await page.waitForFunction(yaw=>Math.cos(window.cameraSample.yaw-yaw)<.85,start)
  await page.keyboard.up(key)
  const frame=await page.evaluate(()=>window.cameraSample.frames)
  await page.waitForFunction(n=>window.cameraSample.frames>=n+2,frame)
  const before=await page.evaluate(()=>window.cameraSample.yaw)
  const turned=await capture(page,dir+'/'+prefix+'turned.png')
  const connected=page.waitForEvent('websocket')
  await page.evaluate(()=>window.testConnection.close())
  const socket=await connected
  await socket.waitForEvent('framereceived',{predicate:({payload})=>JSON.parse(payload).type==='state'})
  await page.locator('#status').getByText(/2\/2 online/).waitFor()
  const restored=await capture(page,dir+'/'+prefix+'reconnected.png')
  const {yaw,frames,start:begin,end}=await page.evaluate(()=>window.cameraSample)
  sameAngle(yaw,before)
  const diff=rgb=>rgb.reduce((sum,n,i)=>sum+Math.abs(n-turned[i]),0)/rgb.length
  const rotation=diff(initial),reconnect=diff(restored)
  console.log(key,{start,before,yaw,rotation,reconnect,fps:(frames-1)*1000/(end-begin)})
  assert.ok(rotation>5&&reconnect<rotation/4,'view changed on reconnect or did not turn')
}
