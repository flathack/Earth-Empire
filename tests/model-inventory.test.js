import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {INVENTORY_VERSION,inventory,report} from '../tools/check-models.mjs'
import {catalogue} from '../tools/catalogue.mjs'
import {hasDamageSmoke} from '../web/damage-fx.js'
import {hasRuin} from '../web/ruins.js'
import {fishingModel} from '../web/fishing.js'
import {frigateLabels} from '../web/frigate-labels.js'
import {releaseRig} from '../web/rig.js'
import {wreckModel} from '../web/wrecks.js'

for(const profile of ['EE','AoC']){
  test(profile+' model inventory covers every catalogue object and epoch',()=>{
    const cat=catalogue(profile)
    const first=inventory(profile),second=inventory(profile)
    assert.deepEqual(first,second)
    assert.equal(first.version,INVENTORY_VERSION)
    assert.deepEqual(first.errors,[])
    assert.equal(first.profile,profile)
    assert.equal(first.maxEpoch,profile==='AoC'?15:14)
    const buildings=first.objects.filter(o=>o.kind==='building')
    assert.deepEqual(buildings.map(o=>o.id).sort(),cat.buildings.map(b=>b.id).sort())
    const catalogueUnits=first.objects.filter(o=>o.kind==='unit'&&!o.refit)
    assert.deepEqual(catalogueUnits.map(o=>o.id).sort(),cat.units.map(u=>u.id).sort())
    const refits=first.objects.filter(o=>o.refit)
    assert.equal(refits.length,cat.refits.length)
    for(const refit of refits)assert.ok(cat.refits.some(r=>r.object===refit.object&&r.from<=refit.from))
    assert.equal(first.summary.objects,first.objects.length)
    assert.equal(first.summary.buildings,cat.buildings.length)
    assert.equal(first.summary.units,cat.units.length+cat.refits.length)
    assert.equal(first.summary.rows,first.objects.reduce((n,o)=>n+o.epochs.length,0))
    assert.equal(first.summary.rows,Object.values(first.epochs).reduce((n,rows)=>n+rows.length,0))
    for(const object of first.objects){
      assert.ok(object.family&&object.builder&&object.module,object.id)
      assert.ok(object.materials.length&&object.animations.length&&object.states.length,object.id)
      assert.ok(object.epochs.length>0,object.id)
      assert.ok(object.epochs.every(epoch=>Number.isInteger(epoch)&&epoch>=1&&epoch<=first.maxEpoch),object.id)
      for(const epoch of object.epochs){
        assert.ok(first.epochs[epoch].some(row=>row.kind===object.kind&&row.id===object.id&&row.object===object.object),object.id+'@'+epoch)
      }
    }
    for(let epoch=1;epoch<=first.maxEpoch;epoch++){
      assert.ok(first.epochs[epoch].length>0,'empty epoch '+epoch)
    }
    const ee=profile==='EE'
    const epoch3=first.epochs[3].map(row=>row.id)
    assert.ok(epoch3.includes('wall')&&epoch3.includes('gate')&&epoch3.includes('farm')&&epoch3.includes('university'))
    const epoch1=first.epochs[1].map(row=>row.id)
    assert.ok(epoch1.includes('tower')&&epoch1.includes('house')&&!epoch1.includes('wall'))
    assert.equal(first.epochs[first.maxEpoch].some(row=>row.id==='watchman'),!ee)

    const workshop=first.objects.find(o=>o.id==='siege')
    const span=(from,to=first.maxEpoch)=>Array.from({length:to-from+1},(_,i)=>from+i)
    assert.deepEqual(workshop.epochs,span(4))
    assert.equal(workshop.builder,'siegeWorkshopModel')
    assert.deepEqual(workshop.variants,['timber','medieval','foundry','industrial','assembly','future'])
    const field=buildings.find(b=>b.id==='airfield')
    assert.deepEqual(field.epochs,span(10))
    assert.equal(field.object,66)
    assert.equal(field.builder,'airfieldModel')
    assert.equal(field.module,'web/airfield.js')
    const yard=buildings.find(b=>b.id==='navalYard')
    assert.deepEqual(yard.epochs,span(10))
    assert.equal(yard.builder,'navalYardModel')
    assert.equal(yard.module,'web/naval-yard.js')
    const launchers=first.objects.filter(o=>o.family==='stone-launcher')
    assert.deepEqual(Object.fromEntries(launchers.map(o=>[o.id,o.epochs])),{
      catapult:[4,5,6],trebuchet:[6],'stone-thrower':[4,5,6],ballista:[6],
    })
    for(const launcher of launchers){
      assert.equal(launcher.builder,'launcherModel')
      assert.deepEqual(launcher.animations,['roll','fire','reload','death'])
    }
    const guns=first.objects.filter(o=>o.family==='field-gun')
    assert.deepEqual(Object.fromEntries(guns.map(o=>[o.id,o.epochs])),{
      basilisk:span(7),serpentine:span(9),howitzer:span(10),paladin:span(13),
      culverin:span(7,9),'bronze-cannon':[9],bombard:span(8),artillery:span(10),colossus:span(13),
      'at-57':span(10),'at-120':span(12),thor:span(13),hercules:span(14),
    })
    for(const gun of guns){
      assert.equal(gun.builder,'gunModel')
      assert.equal(gun.site,'siege')
      assert.ok(gun.variants.includes(gun.id))
      assert.deepEqual(gun.animations,['roll','fire','reload','death'])
    }
    const rams=first.objects.filter(o=>o.family==='ram')
    assert.deepEqual(rams.map(o=>[o.id,o.epochs]),[['ram',[4,5,6]],['heavy-ram',[6]]])
    assert.ok(rams.every(o=>o.builder==='ramModel'&&['roll','walk','grip','strike','splinters','death'].every(a=>o.animations.includes(a))))

    for(const building of buildings){
      assert.equal(hasRuin(building.id),true,building.id)
      assert.equal(building.missing.includes('ruin-model'),false,building.id)
      assert.equal(hasDamageSmoke(building.id),true,building.id)
      assert.equal(building.missing.includes('damage-smoke'),false,building.id)
      assert.equal(building.missing.includes('epoch-variants'),!['wall','gate','tower','house','temple','hospital','university','farm','granary','town','barracks','archery','stable','siege','settlement','capital','dock','navalYard','airfield','babel','ishtar','zeus','alexandria','pharos','colosseum'].includes(building.id)&&building.epochs.length>1,building.id)
    }
    assert.equal(first.missing['ruin-model'],undefined)
    assert.equal(first.missing['damage-smoke'],undefined)
    for(const unit of first.objects.filter(o=>o.kind==='unit')){
      if(unit.frigateLevel!==undefined||unit.hunterLevel!==undefined){
        assert.deepEqual(unit.missing,[])
        assert.ok(unit.animations.includes('sink'))
      }else if(unit.family==='fighter'){
        assert.deepEqual(unit.missing,['death-animation'])
        assert.ok(unit.animations.includes('flight'))
      }else if(unit.family==='vessel'){
        assert.deepEqual(unit.missing.filter(gap=>gap!=='epoch-variants'),[])
        assert.ok(wreckModel(false,0)&&wreckModel(true,0))
        assert.deepEqual(unit.variants,['fishing','refit-levels-0-4'])
      }else if(unit.family==='transport'){
        assert.deepEqual(unit.missing,[])
      }else{
        assert.equal(unit.missing.includes('death-animation'),false,unit.id)
        assert.ok(unit.animations.includes('death'),unit.id)
        assert.equal(unit.missing.includes("mount-model"),false,unit.id)
      }
      assert.equal(unit.missing.includes('epoch-variants'),false,unit.id)
    }
    assert.equal(first.missing['mount-model'],undefined)
    assert.equal(first.missing['wreck-model'],undefined)
    assert.deepEqual(first.missing,{'death-animation':6})
    const text=report(profile)
    assert.match(text,new RegExp('^'+profile+': '+first.summary.objects+' objects'))
    assert.match(text,/missing: death-animation=6/)
    assert.ok(!text.includes('ERROR'))
  })

  test(profile+' transport upgrades use six distinct hulls and wrecks at a fixed epoch',async()=>{
    const {objects,maxEpoch}=inventory(profile)
    const ferries=objects.filter(o=>o.family==='transport')
    assert.equal(ferries.length,6)
    const geometry=node=>{
      const meshes=[]
      node.traverse(part=>{if(part.isMesh)meshes.push(part.geometry.uuid)})
      assert.ok(meshes.length>0)
      return meshes
    }
    const team=0x4398cc
    const base=geometry(wreckModel(true,0))
    assert.notDeepEqual(base,geometry(wreckModel(false,0)))
    const styles=new Set(),hulls=new Set(),wrecks=new Set()
    for(const [level,from] of [2,3,4,8,10,13].entries()){
      const ship=ferries.find(o=>o.ferryLevel===level)
      assert.equal(ship.id,level?'transport-'+level:'transport')
      assert.equal(ship.site,'dock')
      assert.deepEqual(ship.epochs,Array.from({length:maxEpoch-from+1},(_,i)=>from+i))
      const build=(await import('../'+ship.module))[ship.builder]
      const wreck=(await import('../'+ship.wreckModule))[ship.wreckBuilder]
      assert.equal(typeof build,'function')
      assert.equal(typeof wreck,'function')
      const sunk=wreckModel(true,level)
      assert.equal(sunk.name,'transport-wreck-'+level)
      wrecks.add(geometry(sunk).join('/'))
      for(const epoch of ship.epochs){
        const hull=fishingModel('boat',team,true,0,epoch,false,0,level)
        assert.equal(hull.children[0].name,'transport-'+level)
        if(level)assert.ok(hull.getObjectByName(ship.animations[1]))
        else styles.add(geometry(hull).join('/'))
        if(epoch===maxEpoch)hulls.add(geometry(hull).join('/'))
      }
    }
    assert.equal(hulls.size,6)
    assert.equal(wrecks.size,6)
    assert.equal(styles.size,4)
  })

  test(profile+' airfield maps all six fighters including two in epoch XI',async()=>{
    const {objects,maxEpoch}=inventory(profile)
    const fighters=objects.filter(o=>o.family==='fighter')
    assert.equal(fighters.length,6)
    for(const [level,from] of [10,11,11,12,13,14].entries()){
      const plane=fighters.find(o=>o.id==='fighter-'+level)
      assert.equal(plane.site,'airfield')
      assert.equal(plane.fighterLevel,level)
      assert.equal(plane.object,[72,5,77,8,210,330][level])
      assert.deepEqual(plane.epochs,Array.from({length:maxEpoch-from+1},(_,i)=>from+i))
      const build=(await import('../'+plane.module))[plane.builder]
      const model=build(plane.fighterLevel,0x4398cc)
      assert.equal(model.name,plane.id)
      assert.equal(!!model.getObjectByName('propeller'),level<3)
      assert.equal(plane.animations.includes('propeller'),level<3)
    }
  })

  test(profile+' naval yard maps each hunter to the matching hull and wreck',async()=>{
    const {objects,maxEpoch}=inventory(profile)
    const hunters=objects.filter(o=>o.family==='hunter')
    assert.equal(hunters.length,3)
    for(const [level,from] of [10,12,14].entries()){
      const ship=hunters.find(o=>o.id==='hunter-'+level)
      assert.equal(ship.site,'navalYard')
      assert.equal(ship.hunterLevel,level)
      assert.equal(ship.object,[250,131,132][level])
      assert.deepEqual(ship.epochs,Array.from({length:maxEpoch-from+1},(_,i)=>from+i))
      const build=(await import('../'+ship.module))[ship.builder]
      const wreck=(await import('../'+ship.wreckModule))[ship.wreckBuilder]
      const hull=build(ship.hunterLevel,0x4398cc)
      assert.equal(hull.children[0].name,ship.id)
      assert.equal(hull.userData.hunter,true)
      assert.equal(wreck(ship.hunterLevel).name,'hunter-wreck-'+level)
      assert.equal(wreckModel(false,level,false,true).name,'hunter-wreck-'+level)
    }
  })

  test(profile+' warship inventory selects the real models and wrecks across all epochs',async()=>{
    const {objects,maxEpoch}=inventory(profile)
    const armed=objects.filter(o=>o.frigateLevel!==undefined)
    assert.equal(armed.length,11)
    const firstEpochs=[2,3,4,5,6,7,8,9,10,11,13]
    for(const [level,from] of firstEpochs.entries()){
      const ship=armed.find(o=>o.id===frigateLabels[level].id)
      const raft=level<=1
      assert.equal(ship.site,'dock')
      assert.equal(ship.frigateLevel,level)
      assert.equal(ship.family,raft?'war-raft':'frigate')
      assert.deepEqual(ship.epochs,Array.from({length:maxEpoch-from+1},(_,i)=>from+i))
      assert.equal(ship.builder,raft?'warRaft':'frigate')
      assert.equal(ship.wreckBuilder,raft?'raftWreck':'frigateWreck')
      for(const [path,builder] of [[ship.module,ship.builder],[ship.wreckModule,ship.wreckBuilder]]){
        const model=await import('../'+path)
        assert.equal(typeof model[builder],'function',ship.id+' '+path)
      }
      const node=fishingModel('boat',0x4398cc,false,0,ship.from,true,ship.frigateLevel)
      const wreck=wreckModel(false,ship.frigateLevel,true)
      assert.equal(node.children[0].name,level?'frigate-'+level:'war-raft')
      assert.equal(wreck.name,level?'frigate-wreck-'+level:'war-raft-wreck')
      assert.equal(wreck.userData.frigateLevel,level)
      assert.equal(ship.animations.includes('slinger'),!!node.userData.rider)
      for(const gear of ['oars','ensign','fore-gun','deck-watch']){
        assert.equal(ship.animations.includes(gear),!!node.getObjectByName(gear),ship.id+' '+gear)
      }
      releaseRig(node)
    }
  })
}

test('model inventory CLI prints both profiles and emits parseable JSON',()=>{
  const text=execFileSync(process.execPath,['tools/check-models.mjs'],{encoding:'utf8'})
  assert.match(text,/EE: 131 objects, 25 buildings, 106 units, 746 epoch rows/)
  assert.match(text,/AoC: 132 objects, 25 buildings, 107 units, 826 epoch rows/)
  const json=JSON.parse(execFileSync(process.execPath,['tools/check-models.mjs','--json'],{encoding:'utf8'}))
  assert.equal(json.length,2)
  assert.deepEqual(json.map(row=>row.profile),['EE','AoC'])
  assert.equal(text.split('\n').filter(line=>line.startsWith('    ')).length,12)
  for(const profile of json){
    assert.deepEqual(profile.errors,[])
    const section=text.split(profile.profile+': ')[1].split('\nAoC:')[0]
    for(const entry of profile.objects.filter(o=>o.missing.length)){
      const line=`    unit ${entry.id} (object ${entry.object}, epochs ${entry.epochs.join(',')}): death-animation`
      assert.ok(section.split('\n').includes(line),line)
    }
  }
})
