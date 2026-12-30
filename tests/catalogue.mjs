import {execFileSync,spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {catalogue,compareLinks} from '../tools/catalogue.mjs'

const manifest=['--manifest-path','tools/rules/Cargo.toml']
execFileSync('cargo',['build','--locked',...manifest],{stdio:'inherit'})
const dir=JSON.parse(execFileSync('cargo',['metadata','--no-deps','--format-version=1',...manifest])).target_directory
const binary=join(dir,'debug',process.platform==='win32'?'earth-rules.exe':'earth-rules')
const source=['EE','AoC'].map(catalogue)
const check=data=>spawnSync(binary,{input:JSON.stringify(data),encoding:'utf8'})
const ok=check(source)
assert.equal(ok.status,0,ok.stderr)
assert.match(ok.stdout,/EE: 25 buildings, 102 units, 94 technologies, 14 ages/)
assert.match(ok.stdout,/AoC: 25 buildings, 103 units, 98 technologies, 15 ages/)
// These independent fixtures catch accidental changes shared by the Rust
// auditor and the WASM-backed projection, in particular the AT currency swap.
for(const cat of source){
  const field=airfield(cat)
  assert.equal(field.object,66)
  assert.equal(field.family,3)
  assert.equal(field.from,10)
  assert.deepEqual(field.price,{wood:425})
  const fighters=cat.units.filter(u=>u.site==='airfield')
  assert.equal(fighters.length,6)
  for(const [level,[object,from,cost]] of [
    [72,10,0],[5,11,60],[77,11,60],[8,12,65],[210,13,70],[330,14,75],
  ].entries()){
    assert.deepEqual(fighters[level],{id:'fighter-'+level,site:'airfield',object,family:5,
      from,to:cat.profile==='EE'?14:15,price:{gold:100,iron:100},ticks:100,
      previous:fighters[level-1]?.id,upgrade:level?{price:{gold:cost,iron:cost},ticks:120}:undefined})
  }
  const yard=cat.buildings.find(b=>b.id==='navalYard')
  assert.equal(yard.object,65)
  assert.equal(yard.family,3)
  assert.equal(yard.from,10)
  assert.deepEqual(yard.price,{wood:225})
  const subs=cat.units.filter(u=>u.site==='navalYard')
  assert.equal(subs.length,3)
  for(const [level,[object,from,cost]] of [[250,10,0],[131,12,75],[132,14,80]].entries()){
    assert.deepEqual(subs[level],{id:'hunter-'+level,site:'navalYard',object,family:7,
      from,to:cat.profile==='EE'?14:15,price:{wood:190,iron:190},ticks:160,
      previous:subs[level-1]?.id,upgrade:level?{price:{wood:cost,iron:cost},ticks:180}:undefined})
  }
  const ferries=cat.units.filter(u=>u.cargo)
  assert.equal(ferries.length,6)
  for(const [level,[object,from,hp,capacity,speed,wood]] of [
    [313,2,120,10,60,0],[110,3,200,10,70,30],[111,4,360,12,65,45],
    [112,8,530,14,70,90],[113,10,750,14,70,110],[114,13,920,14,70,155],
  ].entries()){
    const ferry=ferries[level]
    assert.equal(ferry.id,level?'transport-'+level:'transport')
    assert.equal(ferry.site,'dock')
    assert.equal(ferry.family,9)
    assert.equal(ferry.object,object)
    assert.equal(ferry.from,from)
    assert.equal(ferry.to,cat.profile==='EE'?14:15)
    assert.deepEqual(ferry.cargo,{hp,capacity,speed})
    assert.deepEqual(ferry.price,{wood:250})
    assert.equal(ferry.ticks,100)
    assert.equal(ferry.previous,ferries[level-1]?.id)
    assert.deepEqual(ferry.upgrade,level?{price:{wood},ticks:150}:undefined)
  }
  const fleet=cat.units.filter(u=>u.site==='dock'&&u.id!=='boat'&&!u.cargo)
  assert.equal(fleet.length,11)
  const ids=[242,253,252,324,255,205,249,258,193,246,234]
  const epochs=[2,3,4,5,6,7,8,9,10,11,13]
  for(const [level,hull] of fleet.entries()){
    const cost=[0,20,25,35,40,45,55,60,65,75,85][level]
    assert.equal(hull.id,level?'frigate-'+level:'warRaft')
    assert.equal(hull.previous,fleet[level-1]?.id)
    assert.equal(hull.family,9)
    assert.equal(hull.object,ids[level])
    assert.equal(hull.from,epochs[level])
    assert.equal(hull.to,cat.profile==='EE'?14:15)
    assert.deepEqual(hull.price,{wood:125,iron:125})
    assert.equal(hull.ticks,144)
    assert.deepEqual(hull.upgrade,level?{price:{wood:cost,iron:cost},ticks:180}:undefined)
  }
  for(const [ids,price,ticks,upgrades,upgradeTicks] of [
    [['basilisk','serpentine','howitzer','paladin'],{wood:170,iron:170},110,[85,65,160],160],
    [['culverin','bronze-cannon'],{wood:200,iron:175},110,[105],160],
    [['bombard','artillery','colossus'],{wood:200,iron:200},120,[85,145],180],
    [['at-57','at-120','thor','hercules'],{wood:70,gold:55},80,[160,115,120],120],
  ]){
    for(const [i,id] of ids.entries()){
      const unit=cat.units.find(u=>u.id===id)
      assert.deepEqual(unit.price,price,id)
      assert.equal(unit.ticks,ticks,id)
      if(!i)continue
      const amount=upgrades[i-1]
      assert.deepEqual(unit.upgrade,{
        price:ids[0]==='at-57'?{food:amount,gold:amount}:{wood:amount,iron:amount},
        ticks:upgradeTicks,
      },id)
    }
  }
}
const forage=c=>c.research.find(r=>r.id==='falconry')
const shipyard=c=>c.research.find(r=>r.id==='dryDock')
const ward=c=>c.research.find(r=>r.id==='digitalLibrary')
const medical=c=>c.research.find(r=>r.id==='citizenCombat2')
const religious=c=>c.research.find(r=>r.id==='conversionTarget2')
const fort=c=>c.research.find(r=>r.id==='fortification6')
const ram=c=>c.units.find(u=>u.id==='ram')
const heavy=c=>c.units.find(u=>u.id==='heavy-ram')
const hull=(cat,id='frigate-10')=>cat.units.find(u=>u.id===id)
const ferry=(cat,level=5)=>cat.units.find(u=>u.id===(level?'transport-'+level:'transport'))
const yard=c=>c.buildings.find(b=>b.id==='navalYard')
function airfield(c){return c.buildings.find(b=>b.id==='airfield')}
const cases=[
  [c=>c.version=7,/unsupported/],
  [c=>c.units=c.units.filter(u=>u.id!=='fighter-5'),/missing fighter/],
  [c=>hull(c,'fighter-0').family=7,/invalid fighter/],
  [c=>hull(c,'fighter-1').from--,/invalid fighter/],
  [c=>hull(c,'fighter-2').upgrade.price.gold++,/invalid fighter/],
  [c=>hull(c,'fighter-3').price.wood=1,/invalid fighter/],
  [c=>hull(c,'fighter-4').upgrade.ticks++,/invalid fighter/],
  [c=>{delete hull(c,'fighter-2').previous;delete hull(c,'fighter-2').upgrade},/invalid fighter/],
  [c=>c.version=6,/unsupported/],
  [c=>c.buildings=c.buildings.filter(b=>b.id!=='airfield'),/invalid airfield/],
  [c=>airfield(c).price.wood++,/invalid airfield/],
  [c=>airfield(c).price.gold=1,/invalid airfield/],
  [c=>airfield(c).object=65000,/invalid airfield/],
  [c=>airfield(c).family=5,/invalid airfield/],
  [c=>airfield(c).from=9,/invalid airfield/],
  [c=>delete airfield(c).from,/invalid airfield/],
  [c=>c.version=5,/unsupported/],
  [c=>c.units=c.units.filter(u=>u.id!=='hunter-2'),/missing hunter/],
  [c=>hull(c,'hunter-1').family=9,/invalid hunter/],
  [c=>hull(c,'hunter-2').from--,/invalid hunter/],
  [c=>hull(c,'hunter-1').upgrade.price.iron++,/invalid hunter/],
  [c=>hull(c,'hunter-0').price.wood++,/invalid hunter/],
  [c=>hull(c,'hunter-2').upgrade.ticks++,/invalid hunter/],
  [c=>{delete hull(c,'hunter-2').previous;delete hull(c,'hunter-2').upgrade},/invalid hunter/],
  [c=>c.version=4,/unsupported/],
  [c=>c.buildings=c.buildings.filter(b=>b.id!=='navalYard'),/invalid naval yard/],
  [c=>yard(c).price.wood++,/invalid naval yard/],
  [c=>yard(c).price.gold=1,/invalid naval yard/],
  [c=>yard(c).object=65000,/invalid naval yard/],
  [c=>yard(c).family=9,/invalid naval yard/],
  [c=>yard(c).from=9,/invalid naval yard/],
  [c=>delete yard(c).from,/invalid naval yard/],
  [c=>c.buildings.find(b=>b.id==='dock').from=10,/unexpected building epoch/],
  [c=>c.version=2,/unsupported/],
  [c=>c.units=c.units.filter(u=>u.id!=='frigate-10'),/invalid frigate count/],
  [c=>hull(c).id='frigate-11',/missing frigate/],
  [c=>hull(c).from=12,/invalid frigate/],
  [c=>hull(c).to--,/invalid frigate/],
  [c=>hull(c).family=8,/invalid frigate/],
  [c=>hull(c).object=65000,/invalid frigate/],
  [c=>hull(c).site='town',/conflicting upgrade/],
  [c=>hull(c,'warRaft').price.wood++,/invalid frigate/],
  [c=>hull(c,'frigate-4').price.iron++,/invalid frigate/],
  [c=>hull(c,'frigate-6').ticks++,/invalid frigate/],
  [c=>hull(c).upgrade.price.gold=1,/invalid frigate/],
  [c=>hull(c).upgrade.price.iron++,/invalid frigate/],
  [c=>hull(c).upgrade.price.wood++,/invalid frigate/],
  [c=>hull(c).upgrade.ticks++,/invalid frigate/],
  [c=>hull(c,'frigate-1').previous='boat',/invalid frigate/],
  [c=>{delete hull(c).previous;delete hull(c).upgrade},/invalid frigate/],
  [c=>c.units.push({...hull(c,'warRaft'),id:'frigate-11',object:65000}),/invalid frigate count/],
  [c=>c.units.find(u=>u.id==='basilisk').price.iron++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='culverin').price.wood++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='bronze-cannon').to=10,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='artillery').family=31,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='colossus').upgrade.ticks++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='paladin').from=12,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='at-57').price.gold++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='thor').upgrade.price.food++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='hercules').upgrade.price.iron=1,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='catapult').family=39,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='stone-thrower').price.wood++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='trebuchet').upgrade.ticks++,/invalid siege unit/],
  [c=>c.units.find(u=>u.id==='ballista').from=5,/invalid siege unit/],
  [c=>{
    c.units.find(u=>u.id==='ballista').previous='catapult'
    c.units.find(u=>u.id==='trebuchet').previous='stone-thrower'
  },/invalid siege unit/],
  [c=>c.buildings.find(b=>b.id==='siege').price.wood++,/invalid siege workshop/],
  [c=>ram(c).family=3,/invalid siege unit/],
  [c=>ram(c).from=3,/invalid siege unit/],
  [c=>ram(c).price.gold++,/invalid siege unit/],
  [c=>heavy(c).upgrade.price.wood++,/invalid siege unit/],
  [c=>heavy(c).upgrade.ticks++,/invalid siege unit/],
  [c=>heavy(c).to=7,/invalid siege unit/],
  [c=>c.units=c.units.filter(u=>u.id!=='heavy-ram'),/invalid siege unit/],
  [c=>fort(c).effect.fortRank=5,/invalid fort research/],
  [c=>fort(c).epoch=12,/invalid fort research/],
  [c=>fort(c).ticks=90,/invalid fort research/],
  [c=>fort(c).price.stone++,/invalid fort research/],
  [c=>fort(c).price.wood=1,/invalid fort research/],
  [c=>fort(c).requires='fortification4',/invalid fort research/],
  [c=>fort(c).site='university',/invalid fort research/],
  [c=>c.research.push({...fort(c),id:'rogueFort'}),/invalid research/],
  [c=>c.buildings.find(b=>b.id==='wall').object=0x10004,/invalid building object/],
  [c=>c.buildings.find(b=>b.id==='gate').family=44,/invalid building object/],
  [c=>c.buildings.find(b=>b.id==='town').object=0x20001,/invalid building object/],
  [c=>religious(c).requires='conversionTarget1',/invalid temple research/],
  [c=>religious(c).price.gold++,/invalid temple research/],
  [c=>religious(c).effect.conversionTarget=1,/invalid temple research/],
  [c=>c.units.find(u=>u.id==='prophet').site='town',/invalid specialist/],
  [c=>medical(c).price.wood++,/invalid medical research/],
  [c=>medical(c).effect.citizenCombat++,/invalid medical research/],
  [c=>delete medical(c).requires,/invalid medical research/],
  [c=>medical(c).site='town',/invalid medical research/],
  [c=>ward(c).price.wood++,/invalid ward research/],
  [c=>ward(c).effect.universityWard++,/invalid ward research/],
  [c=>delete ward(c).requires,/invalid ward research/],
  [c=>ward(c).site='town',/invalid research/],
  [c=>shipyard(c).price.gold++,/invalid dock research/],
  [c=>shipyard(c).effect.dockRepair++,/invalid dock research/],
  [c=>delete shipyard(c).requires,/invalid dock research/],
  [c=>shipyard(c).site='dock',/invalid research/],
  [c=>forage(c).price.food++,/invalid foraging/],
  [c=>forage(c).ticks++,/invalid foraging/],
  [c=>forage(c).effect.harvest.resource='farm',/invalid foraging/],
  [c=>forage(c).effect.harvest.percent++,/invalid foraging/],
  [c=>delete forage(c).requires,/invalid foraging/],
  [c=>c.version=1,/unsupported/],
  [c=>c.ages[1].price.food++,/invalid age/],
  [c=>c.ages[5].prerequisites[1]++,/invalid age/],
  [c=>c.ages.at(-1).prerequisites.pop(),/invalid age/],
  [c=>c.ages[3].ms++,/invalid age/],
  [c=>c.version=3,/unsupported/],
  [c=>c.transport={id:'transport'},/unknown field/],
  [c=>ferry(c).id='boat',/duplicate id/],
  [c=>ferry(c).id='transport-6',/missing transport/],
  [c=>c.units=c.units.filter(u=>u.id!=='transport-5'),/invalid transport count/],
  [c=>delete ferry(c).cargo,/invalid transport count/],
  [c=>hull(c).cargo=ferry(c).cargo,/invalid transport count/],
  [c=>ferry(c).cargo.capacity++,/invalid transport/],
  [c=>ferry(c,0).cargo.hp++,/invalid transport/],
  [c=>ferry(c,2).cargo.speed=70,/invalid transport/],
  [c=>ferry(c).cargo.limit=9,/unknown field/],
  [c=>ferry(c).family=8,/invalid transport/],
  [c=>ferry(c).object=65000,/invalid transport/],
  [c=>ferry(c).from=12,/invalid transport/],
  [c=>ferry(c,3).to--,/invalid transport/],
  [c=>ferry(c).site='town',/conflicting upgrade/],
  [c=>ferry(c).price.gold=1,/invalid transport/],
  [c=>ferry(c,0).price.wood++,/invalid transport/],
  [c=>ferry(c).ticks++,/invalid transport/],
  [c=>ferry(c,1).previous='boat',/invalid transport/],
  [c=>{delete ferry(c).previous;delete ferry(c).upgrade},/invalid transport/],
  [c=>ferry(c).upgrade.ticks++,/invalid transport/],
  [c=>ferry(c,4).upgrade.price.wood++,/invalid transport/],
  [c=>ferry(c,2).upgrade.price.iron=1,/invalid transport/],
  [c=>c.refits[0].object=c.units[0].object,/invalid refit/],
  [c=>c.refits.reverse(),/invalid refit/],
  [c=>c.refits.pop(),/invalid fishing line/],
  [c=>c.refits[1].price.wood++,/invalid refit/],
  [c=>c.refits[2].from++,/invalid refit/],
  [c=>c.refits[3].hp++,/invalid refit/],
  [c=>c.units.find(u=>u.id==='boat').ticks++,/invalid fishing line/],
  [c=>c.units.push(c.units[0]),/duplicate id/],
  [c=>c.units[0].object=c.buildings.find(b=>b.id==='town').object,/duplicate object/],
  [c=>c.units[0].family=60,/invalid family/],
  [c=>c.units[0].price.food=-1,/invalid value/],
  [c=>c.units[0].site='unknown',/bad training/],
  [c=>c.units[0].previous=c.units[0].id,/cycle/],
  [c=>c.buildings[0].next='unknown',/missing link/],
  [c=>c.research[0].requires=c.research[1].id,/cycle/],
  [c=>c.research[0].requires='unknown',/missing link/],
  [c=>c.research[0].effect.harvest.percent=100,/invalid research/],
  [c=>c.units[0].local='private',/unknown field/],
  [c=>c.ages[1].epoch=1,/invalid age/],
]
for(const index of [0,1])for(const [change,pattern] of cases){
  const data=structuredClone(source)
  change(data[index])
  const result=check(data)
  assert.equal(result.status,1,String(change))
  assert.match(result.stderr,pattern)
}
const expansionCases=[
  ([ee,aoc])=>ee.research.push(aoc.research.find(t=>t.id==='fortification7')),
  ([,aoc])=>aoc.research=aoc.research.filter(t=>t.id!=='fortification7'),
  ([ee,aoc])=>ee.research.push(aoc.research.find(t=>t.id==='priestHp5')),
  ([,aoc])=>aoc.research.find(t=>t.id==='prophetHp4').price.gold++,
  ([,aoc])=>delete aoc.research.find(t=>t.id==='priestHp5').requires,
  ([,aoc])=>aoc.research.find(t=>t.id==='prophetHp4').epoch=14,
  ([,aoc])=>aoc.research.push(aoc.research.find(t=>t.id==='spaceDockRepair')),
  ([,aoc])=>aoc.research.find(t=>t.id==='spaceDockRepair').price.iron++,
  ([,aoc])=>aoc.research.find(t=>t.id==='spaceDockRepair').ticks++,
  ([,aoc])=>aoc.research.find(t=>t.id==='spaceDockRepair').epoch=14,
  ([,aoc])=>aoc.research.find(t=>t.id==='spaceDockRepair').effect.spaceDockRepair=2,
  ([,aoc])=>aoc.research.find(t=>t.id==='spaceDockRepair').site='town',
  ([,aoc])=>aoc.research=aoc.research.filter(t=>t.id!=='spaceDockRepair'),
]
for(const change of expansionCases){
  const data=structuredClone(source)
  change(data)
  assert.equal(check(data).status,1,String(change))
}
assert.equal(check([source[0],source[0]]).status,1)
assert.ok(!source[0].units.some(u=>u.id==='watchman'))
assert.ok(source[1].units.some(u=>u.id==='watchman'))
assert.deepEqual(compareLinks([[0,1],[0,1],[2,3]],[[2,3],[0,1],[0,4]]),{
  database:3,conversion:3,confirmed:2,differences:[
    {event:0,effect:1,database:2,conversion:1},{event:0,effect:4,database:0,conversion:1},
  ],
})
assert.throws(()=>compareLinks([],[]),/Missing/)
console.log(ok.stdout.trim(), '\n'+(1+2*cases.length+expansionCases.length)+' invalid catalogues rejected, effect multiplicities checked')
