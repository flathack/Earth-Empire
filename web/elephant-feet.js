import * as T from 'three'
import {sections,variants} from './mount-shapes.js'

// All three meshes pivot at the heel contact, not at the ankle. A broader
// forefoot and an elongated hindfoot share the same ground sampler.
export function elephantFoot(foot,skin,ankle,fore,{mesh}){
  const pad=new T.Group()
  pad.name='elephant-pad'
  pad.position.set(0,-ankle,.03)
  foot.add(pad)
  const width=fore?.209:.181,depth=fore?.211:.222
  const rows=[
    [0,0,0,0],[0,.81,.82,0],[.011,.92,.93,0],[.035,.989,.989,0],
    [.071,1,1,0],[.11,.978,.955,-.004],[.135,.94,.911,-.008],
    [.145,.95,.926,-.011],[.157,.914,.889,-.014],[.18,.881,.868,-.02],
    [.216,.827,.826,-.027],[.249,.778,.743,-.03],[.269,0,0,-.03]
  ].map(([y,w,d,z])=>[y,width*w,depth*d,z])
  const profile=(sides,indices)=>sections(indices.map(i=>rows[i]),sides)
  pad.add(mesh(variants(sections(rows,24),profile(12,[0,1,3,4,6,9,11,12]),
    profile(8,[0,1,4,9,11,12])),skin))

  // Low, broad horn plates emerge from the toe, curving into the skin at
  // their upper edge. Keep their lower edge clear of the bearing surface.
  const toes=fore?5:4
  for(let i=0;i<toes;i++){
    const u=i-(toes-1)/2,a=u*(fore?.48:.555)
    const w=(fore?.046:.049)*(1-.065*Math.abs(u))
    const nail=mesh(sections([
      [.015,0,0,-.008],[.018,w*.76,.012,-.004],[.031,w,.014,.002],
      [.062,w*.94,.012,.005],[.082,w*.7,.009,.002],[.091,0,0,-.006]
    ],10),0x897761,.65)
    nail.rotation.y=Math.atan2(depth*Math.sin(a),width*Math.cos(a))
    nail.position.set(width*.987*Math.sin(a),0,depth*.987*Math.cos(a))
    nail.userData.fine=true
    pad.add(nail)
  }
}
