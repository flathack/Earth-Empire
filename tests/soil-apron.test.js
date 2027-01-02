import test from 'node:test'
import assert from 'node:assert/strict'
import {apronShape} from '../web/soil-apron.js'

const plan=ground=>({side:2.64,level:.055,ground})
for(const round of [false,true])test((round?'round':'square')+' soil apron faces up, covers the pad and ends on the ground',()=>{
  const {position,color,index}=apronShape(plan(()=>0),2.64,round)
  const at=i=>position.slice(3*i,3*i+3)
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=[at(index[i]),at(index[i+1]),at(index[i+2])]
    const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
    assert.ok(up>-1e-9,'triangle '+i/3+' faces down')
  }
  let reach=0
  for(let i=0;i<position.length/3;i++){
    const [x,y,z]=at(i)
    assert.ok(y+.055>0&&y<=.0121)
    if(color[4*i+3]===0)reach=Math.max(reach,Math.hypot(x,z))
  }
  assert.ok(reach>3)
})

test('soil apron leaves the retaining wall visible on a steep side',()=>{
  const ground=(x)=>-.5*(x+2.64),{position}=apronShape({side:2.64,level:.055,ground},2.64,false)
  for(let i=0;i<position.length;i+=3){
    const [x,y,z]=position.slice(i,i+3)
    if(x>2.7)assert.ok(Math.abs(y+.055-ground(x,z))<.05,'floating at '+x+' '+z)
  }
})
