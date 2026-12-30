import assert from 'node:assert/strict'

// Diagnostic runs only. Account for driver submission on the CPU separately
// from the asynchronous GPU queries in army-camera. Never force a GL finish.
export async function traceZoom(page){
  await page.addInitScript(()=>{
    const frames=[{}]
    const add=(name,start,bytes=0)=>{
      const item=frames.at(-1)[name]??={calls:0,ms:0,bytes:0}
      item.ms+=performance.now()-start
      item.calls++
      item.bytes+=bytes
    }
    const BaseWorker=window.Worker
    window.Worker=class extends BaseWorker{
      constructor(url,options){
        super(url,options)
        if(String(url).includes('near-worker.bundle.js'))this.addEventListener('message',({data})=>{
          const bytes=data.attributes.reduce((n,[,array])=>n+array.byteLength,data.index?.byteLength??0)
          add('worker',performance.now()-data.bakeMs,bytes)
        })
      }
    }
    const proto=WebGL2RenderingContext.prototype
    for(const name of ['bufferData','bufferSubData','useProgram']){
      const original=proto[name]
      proto[name]=function(...args){
        const start=performance.now()
        const result=original.apply(this,args)
        const data=args[name==='bufferData'?1:2]
        const length=args[4]
        const bytes=typeof data==='number'?data:data?
          (length?length*(data.BYTES_PER_ELEMENT??1):data.byteLength-(args[3]??0)*(data.BYTES_PER_ELEMENT??1)):0
        add(name,start,bytes)
        return result
      }
    }
    window.zoomTrace={add,frame:()=>frames.push({}),read(){
      const totals={}
      for(const frame of frames)for(const [name,value] of Object.entries(frame)){
        const stat=totals[name]??={calls:0,ms:0,bytes:0,peakMs:0,peakCalls:0}
        for(const key of ['calls','ms','bytes'])stat[key]+=value[key]
        stat.peakMs=Math.max(stat.peakMs,value.ms)
        stat.peakCalls=Math.max(stat.peakCalls,value.calls)
      }
      frames.length=1
      frames[0]={}
      return totals
    }}
  })
  for(const [file,start,end,metric] of [
    ['people','  const style=outfit(','  people.set(key,root)',"level===0?'near':'other'"],
    ['rig','    const rest=joints(source)','    bindPoses.set(source,bind)',"'pack'"],
    ['crowd','  const material=skin.material.clone()', '  return {mesh,capacity,draw(skins)',"'batchMaterial'"],
  ])await page.route('**/'+file+'.js',async route=>{
    const response=await route.fetch()
    const source=await response.text()
    assert.ok(source.includes(start)&&source.indexOf(end)>source.indexOf(start),file)
    const body=source.replace(start,'const traceAt=performance.now()\n'+start)
      .replace(end,'window.zoomTrace.add('+metric+',traceAt)\n'+end)
    await route.fulfill({response,body})
  })
}
