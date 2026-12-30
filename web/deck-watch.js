import * as T from 'three'

// One vertex-coloured mesh per watch. All positions are relative to the
// deck, with +z towards the bow. Keep the centreline clear for the guns.
const linen=new T.MeshStandardMaterial({vertexColors:true,roughness:.89})
const up=new T.Vector3(0,1,0)
export function deckWatch(workshop,level,{deck,rise,half}){
  const w=workshop(),steam=level>=8
  const stations=steam?[[.23,1.09,.92],[-.23,1.09,-1.2],[.30,-.82,2.1]]:
    [[.32,.37,1.12],[-.32,.37,-1.3],[.29,-.73,-.6]]
  for(const [index,[x,z,yaw]] of stations.entries()){
    const skin=[0xb97954,0x905738,0xcd9166][index],pants=steam?0x253345:0x624433
    const shirt=steam?(index===1?0xe1dfd0:0x354b63):[0xdfc79e,0x9f4b39,0x4c6066][index]
    const scale=steam?.218:.292
    function add(g,tint){
      w.add(g.scale(scale,scale,scale).rotateY(yaw).translate(x,rise(z/half)-deck,z),tint,linen)
    }
    function limb(a,b,r,s,tint){
      const start=new T.Vector3(...a),d=new T.Vector3(...b).sub(start)
      const g=new T.CylinderGeometry(s,r,d.length(),7,1,true)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()))
      add(g.translate(...start.lerp(new T.Vector3(...b),.5).toArray()),tint)
    }
    for(const side of [-1,1]){
      const foot=[side*.105,.05,side*.074],knee=[side*.086,.265,.042+side*.05]
      add(new T.SphereGeometry(1,7,4).scale(.047,.048,.095).translate(foot[0],.044,foot[2]+.024),0x302724)
      limb(foot,knee,.032,.05,pants)
      limb(knee,[side*.056,.502,0],.05,.069,pants)
      const elbow=[side*.168,.622,.073]
      limb([side*.103,.759,.014],elbow,.051,.035,shirt)
      limb(elbow,[side*.069,.665,.211],.032,.023,steam?shirt:skin)
      add(new T.SphereGeometry(.032,6,4).translate(side*.069,.665,.211),skin)
    }
    limb([0,.442,0],[0,.512,0],.118,.104,pants)
    limb([0,.51,0],[0,.754,.015],.105,.136,shirt)
    limb([0,.746,.015],[0,.82,.025],.137,.045,shirt)
    add(new T.SphereGeometry(1,9,7).scale(.066,.095,.075).translate(0,.889,.039),skin)
    add(new T.SphereGeometry(1,8,4).scale(.073,.073,.073).translate(0,.92,.013),0x403028)
    add(new T.CylinderGeometry(.076,.085,.047,10).translate(0,.968,.032),steam?0xf0eee0:shirt)
    add(new T.CylinderGeometry(.093,.093,.012,10).translate(0,.947,.05),steam?pants:0x57352b)
  }
  const watch=w.finishBatch()
  watch.name='deck-watch'
  watch.position.y=deck
  return watch
}
