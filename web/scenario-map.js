import {kernel} from './kernel.js'
import {worldSize,terrainHeight} from './terrain-rules.js'
import {scenarioSettings} from './scenarios.js'

export function mapView(canvas){
  const g=canvas.getContext('2d')
  const surface=document.createElement('canvas'),n=320
  surface.width=surface.height=n
  const b=surface.getContext('2d')
  let width,previous,sites
  function redraw(s){
    const settings=scenarioSettings(s)
    width=worldSize(settings)
    const key=[s.terrain,s.size,s.seed].join()
    if(previous!==key){
      const river=s.terrain===-1
      const length=river?kernel.generate(2,0,0):kernel.terrain_rows()
      const data=new Float64Array(kernel.memory.buffer,river?kernel.rows_ptr():kernel.terrain_ptr(),length)
      sites=data.slice(river?4:0)
      const image=b.createImageData(n,n)
      for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const x=width*((i+.5)/n-.5),z=width*((j+.5)/n-.5)
        const h=river?Math.abs(z)-4:terrainHeight(settings,x,z)
        const d=Math.min(34,Math.abs(h)*5)+3*Math.sin(x)*Math.cos(z)
        const color=river&&Math.abs(z)<4&&Math.abs(x)<5?[179,150,106]:
          h<=0?[42-d/2,112-d,133-d]:h<.7?[161,152,104]:[65+d,99+d,72+d*.4]
        image.data.set([...color,255],4*(j*n+i))
      }
      b.putImageData(image,0,0)
      previous=key
    }
    const size=canvas.width,scale=size/width
    const px=x=>size/2+scale*x
    g.drawImage(surface,0,0,size,size)
    function dot(side,x,z,r,border){
      g.beginPath();g.arc(px(x),px(z),r,0,Math.PI*2)
      g.fillStyle=side===0?'#7cdeff':side===1?'#ff9178':'#d5c7a6'
      g.fill();g.lineWidth=border;g.strokeStyle='#0c271f';g.stroke()
    }
    for(let i=0;i<sites.length;i+=3){
      const kind=sites[i],side=kind>=4&&kind<=7?Math.floor(i/72):-1
      dot(side,sites[i+1],sites[i+2],kind===4?10:kind===5?7:side>=0?4:2.5,1.3)
    }
    g.font='bold 17px system-ui';g.textAlign='center'
    for(const a of s.areas){
      if(!Number.isFinite(a.r)||a.r<0)continue
      g.beginPath();g.arc(px(a.x),px(a.z),scale*a.r,0,Math.PI*2)
      g.fillStyle='#ffdd6030';g.fill();g.lineWidth=2;g.strokeStyle='#f8df83';g.stroke()
      const y=px(a.z)-a.r*scale-7
      g.lineWidth=4;g.strokeStyle='#172822';g.strokeText(a.id,px(a.x),y)
      g.fillStyle='#fff3c9';g.fillText(a.id,px(a.x),y)
    }
    for(const [i,o] of s.objects.entries()){
      dot(o.side,o.x,o.z,11,2)
      g.fillStyle='#10231c';g.fillText(i+1,px(o.x),px(o.z)+6)
    }
  }
  function point(e){
    const rect=canvas.getBoundingClientRect()
    return {x:width*((e.clientX-rect.left)/rect.width-.5),z:width*((e.clientY-rect.top)/rect.height-.5)}
  }
  return {point,redraw}
}
