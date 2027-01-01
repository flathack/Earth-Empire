import test from 'node:test'
import assert from 'node:assert/strict'
import {SphereGeometry,Vector3} from 'three'
import {terrainBand} from '../web/globe-band.js'

test('software terrain retains every front face across poles, seam and zoom',()=>{
  const geometry=new SphereGeometry(1,192,128)
  const {index,attributes:{position}}=geometry
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),towards=new Vector3()
  for(const distance of [1.001,1.02,1.2,3.72,5]){
    for(const polar of [0,.03,.87,Math.PI/2,2.4,Math.PI]){
      const eye=new Vector3().setFromSphericalCoords(distance,polar,-Math.PI/2)
      terrainBand(geometry,eye)
      const {start,count}=geometry.drawRange
      if(distance<=1.02)assert.ok(count<index.count/4)
      for(let i=0;i<index.count;i+=3){
        if(i>=start&&i<start+count)continue
        a.fromBufferAttribute(position,index.getX(i))
        b.fromBufferAttribute(position,index.getX(i+1))
        c.fromBufferAttribute(position,index.getX(i+2))
        assert.ok(b.sub(a).cross(c.sub(a)).dot(towards.subVectors(eye,a))<=0)
      }
    }
  }
  terrainBand(geometry,new Vector3(0,0,1))
  assert.deepEqual(geometry.drawRange,{start:0,count:index.count})
})
