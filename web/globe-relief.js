import {kernel} from './kernel.js'

// Orthographic view of a home planet. right, up and out are unit vectors and
// zoom is the half width of the picture in planet radii. Heights come from the
// same function as on the Rust server.
export function paintRelief(canvas,seed,radius,{right,up,out},zoom=1){
  const size=canvas.width,ctx=canvas.getContext('2d')
  const image=ctx.createImageData(size,size),data=image.data
  const heights=new Float32Array(size*size)
  for(let j=0;j<size;j++){
    const y=zoom*(1-(2*j+1)/size)
    for(let i=0;i<size;i++){
      const x=zoom*((2*i+1)/size-1),d=1-x*x-y*y
      if(d<0)continue
      const z=Math.sqrt(d),k=j*size+i
      const px=right[0]*x+up[0]*y+out[0]*z,py=right[1]*x+up[1]*y+out[1]*z,pz=right[2]*x+up[2]*y+out[2]*z
      const lat=Math.abs(py)
      const h=kernel.globe_height(0,radius,seed,px,py,pz)
      heights[k]=h
      const slope=h>0&&i&&j?(heights[k-1]+(heights[k-size]||0)-2*h)*.033/zoom:0
      const light=.38+.66*Math.max(0,.84*z-.42*x+.34*y)+Math.max(-.25,Math.min(.25,slope))
      const frost=Math.min(1,Math.max(0,(h+lat**6*80-52)/15))
      const color=h< -24?[15,50,78]:h<0?[25,126+h*3,135+h*2]:
        h<2?[208,186,128]:h<24?[70+lat*56,113,70]:[151,130,91]
      const rim=58*(1-z)**3
      for(let n=0;n<3;n++)data[4*k+n]=(color[n]*(1-frost)+236*frost)*light+rim
      data[4*k+3]=255
    }
  }
  ctx.putImageData(image,0,0)
}
