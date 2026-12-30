import assert from 'node:assert/strict'

// Fixed Full HD camera, Mediterranean seed 42. A Hann window suppresses
// patch edges. Measure only the two projected tile axes at each location.
export async function checkSoil(page,png,view){
  const values=await page.evaluate(async({data,view})=>{
    const image=new Image()
    image.src='data:image/png;base64,'+data
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=image.width
    canvas.height=image.height
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0)
    if(view==='detail'){
      // Neighbour contrast on the near road guards against a flat fill.
      const pixels=ctx.getImageData(700,460,256,128).data
      let total=0
      for(let i=4;i<pixels.length;i+=4)if(i%1024)
        total+=Math.abs(pixels[i+1]-pixels[i-3])
      return [total/(255*128)]
    }
    const hann=i=>.5-.5*Math.cos(2*Math.PI*i/39)
    function amplitude(x,y,kx,ky){
      const pixels=ctx.getImageData(x-20,y-20,40,40).data
      let sum=0,weight=0
      const samples=[]
      for(let j=0;j<40;j++)for(let i=0;i<40;i++){
        const at=(j*40+i)*4
        const luma=Math.round(.299*pixels[at]+.587*pixels[at+1]+.114*pixels[at+2])
        const w=hann(i)*hann(j)
        samples.push([luma,w,2*Math.PI*(kx*i+ky*j)/512])
        weight+=w
        sum+=w*luma
      }
      let re=0,im=0
      for(const [v,w,a] of samples){
        re+=(v-sum/weight)*w*Math.cos(a)
        im+=(v-sum/weight)*w*Math.sin(a)
      }
      return 2*Math.hypot(re,im)/weight
    }
    return [amplitude(380,465,22,89),amplitude(380,465,-71,18),
      amplitude(718,114,25,105),amplitude(718,114,-86,34)]
  },{data:png.toString('base64'),view})
  console.log(view,values.map(v=>v.toFixed(3)))
  // Lite renders at 65% resolution with no normal maps. The baseline
  // contrast is 0.838 in Lite and 5.298 at full resolution.
  const baseline=process.env.LITE ? .838 : 5.298
  if(view==='detail')assert.ok(values[0]>baseline*.8,'near ground has lost fine detail')
  else assert.ok(values.every(v=>v<1),'periodic dirt scan visible in overview')
}
