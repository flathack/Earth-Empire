import * as T from 'three'

// One vertex-coloured mesh per watch. All positions are relative to the
// deck, with +z towards the bow. Keep the centreline clear for the guns.
const linen=new T.MeshStandardMaterial({vertexColors:true,roughness:.89})
const v=(x,y,z)=>new T.Vector3(x,y,z)
const targets=['work','port','starboard','brace']

// Build all poses in the same piece order. Only the joint frames change.
// The GPU interpolates the cached poses independently on each ship.
export function deckWatch(workshop,level,shape){
  const steam=level>=8
  const watch=pose(workshop,steam,shape,'rest')
  const mesh=watch.children[0]
  const morph=mesh.geometry.morphAttributes
  morph.position=[]
  morph.normal=[]
  for(const name of targets){
    const attrs=pose(workshop,steam,shape,name).children[0].geometry.attributes
    for(const key of ['position','normal']){
      attrs[key].name=name
      morph[key].push(attrs[key])
    }
  }
  mesh.updateMorphTargets()
  watch.name='deck-watch'
  watch.position.y=shape.deck
  return watch
}

function pose(workshop,steam,{deck,rise,half},name){
  const w=workshop()
  const stations=steam?[[.23,1.09,.92],[-.23,1.09,-1.2],[.30,-.82,2.1]]:
    [[.32,.37,1.12],[-.32,.37,-1.3],[.29,-.73,-.6]]
  const turn=name==='port'?1:name==='starboard'?-1:0
  const brace=name==='brace',work=name==='work'
  for(const [index,[x,z,yaw]] of stations.entries()){
    const skin=[0xb97954,0x905738,0xcd9166][index],pants=steam?0x253345:0x624433
    const shirt=steam?(index===1?0xe1dfd0:0x354b63):[0xdfc79e,0x9f4b39,0x4c6066][index]
    const scale=steam ? .218:.292
    function add(g,tint){
      w.add(g.scale(scale,scale,scale).rotateY(yaw).translate(x,rise(z/half)-deck,z),tint,linen)
    }
    function limb(a,b,r,s,tint){
      const axis=b.clone().sub(a)
      const g=new T.CylinderGeometry(s,r,axis.length(),7,1,true)
      // Use the same seam direction in all poses, even for vertical arms.
      axis.normalize()
      const front=v(1,0,0).cross(axis).normalize()
      g.applyMatrix4(new T.Matrix4().makeBasis(axis.clone().cross(front),axis,front))
      add(g.translate(...a.clone().lerp(b,.5).toArray()),tint)
    }

    // Stagger the hauling pair. The steam watch raises a hand to the brow
    // while the aft sailor looks back. Everyone bends knees at the salvo.
    const haul=!steam&&work
    const bend=brace ? .115:haul ? .046:turn ? .023:0
    const hips=v(0,.492-bend,-bend*.75)
    const pitch=brace ? .65:haul?(index===1 ? .36:-.18):work ? .11:.045
    const twist=turn*.44+(work&&steam?(index===2?-.44:.26):0)
    const torso=new T.Quaternion().setFromEuler(new T.Euler(pitch,twist,0,'YXZ'))
    const lean=v(turn*.16,0,0).applyAxisAngle(v(0,1,0),-yaw)
    const slump=new T.Quaternion().setFromUnitVectors(v(0,1,0),lean.setY(1).normalize())
    torso.premultiply(slump)
    const joint=(x,y,z)=>v(x,y-.492,z).applyQuaternion(torso).add(hips)
    for(const side of [-1,1]){
      const foot=v(side*.105,.05,side*.074),hip=hips.clone().add(v(side*.056,0,0))
      add(new T.SphereGeometry(1,7,4).scale(.047,.048,.095).translate(foot.x,.044,foot.z+.024),0x302724)
      // Equal-length shins and thighs close the chain onto the planted foot.
      const leg=hip.clone().sub(foot)
      const knee=hip.clone().lerp(foot,.5)
      const pole=v(0,0,1).addScaledVector(leg,-leg.z/leg.lengthSq()).normalize()
      knee.addScaledVector(pole,Math.sqrt(.231**2-leg.lengthSq()/4))
      limb(foot,knee,.032,.05,pants)
      limb(knee,hip,.05,.069,pants)

      // Angles measured forward from vertically down in torso space.
      const lookout=work&&steam&&side===(index===1?-1:1)
      const pulling=haul&&index!==1
      const upper=brace ? .32:lookout?1.38:haul?(pulling?-.36:1.04):.41
      const lower=brace?1.76:lookout?3.48:haul?(pulling?1.85:2.08):1.57
      const shoulder=joint(side*.103,.759,.014)
      const elbow=shoulder.clone().add(v(side*.055,-.159*Math.cos(upper),.159*Math.sin(upper)).applyQuaternion(torso))
      const hand=elbow.clone().add(v(-side*.087,-.143*Math.cos(lower),.143*Math.sin(lower)).applyQuaternion(torso))
      limb(shoulder,elbow,.051,.035,shirt)
      limb(elbow,hand,.032,.023,steam?shirt:skin)
      add(new T.SphereGeometry(.032,6,4).translate(...hand.toArray()),skin)
    }
    limb(hips.clone().add(v(0,-.05,0)),joint(0,.512,0),.118,.104,pants)
    limb(joint(0,.51,0),joint(0,.754,.015),.105,.136,shirt)
    limb(joint(0,.746,.015),joint(0,.82,.025),.137,.045,shirt)
    const neck=joint(0,.82,.025)
    const gaze=torso.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(brace ? .22:-pitch*.6,turn*.29,0)))
    const head=(g,tint)=>add(g.translate(0,-.82,-.025).applyQuaternion(gaze).translate(...neck.toArray()),tint)
    head(new T.SphereGeometry(1,9,7).scale(.066,.095,.075).translate(0,.889,.039),skin)
    head(new T.SphereGeometry(1,8,4).scale(.073,.073,.073).translate(0,.92,.013),0x403028)
    head(new T.CylinderGeometry(.076,.085,.047,10).translate(0,.968,.032),steam?0xf0eee0:shirt)
    head(new T.CylinderGeometry(.093,.093,.012,10).translate(0,.947,.05),steam?pants:0x57352b)
  }
  return w.finishBatch()
}
