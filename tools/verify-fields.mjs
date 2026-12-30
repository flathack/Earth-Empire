import assert from 'node:assert/strict'
import {checkSite} from '../web/construction.js'
import {createHash} from 'node:crypto'
import {farmOrder} from '../src/bot-farms.js'
import {createGame,withRoles} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'
import {kernel} from '../web/kernel.js'
import {worldSize} from '../web/terrain-rules.js'

// Command streams from d5e9cf5, including free world coordinates.
// Verify every accepted build independently against the player rules.
const reference={
  EE:'1a08f043168177a0c99fa54008f3352c46f3830cb2790557f3d2ad73c4a6de70',
  AoC:'5f7de69ed014daf4dc34cfb4c53168ba572e260fa2454aba3a92ce0c7f3865a3'
}
const generated=(terrainKind,mapSize=1,seed=42)=>({mapType:'generated',terrainKind,mapSize,seed})
const maps=[{mapType:'river'},{mapType:'plains',seed:17},
  ...Array.from({length:7},(_,kind)=>generated(kind)),generated(5,0,17),generated(5,3,101)]
const full='2'.repeat(10000),memory='1'.repeat(10000),unknown='0'.repeat(10000)
const stripes='012'.repeat(3334).slice(0,10000)

for(const profile of ['EE','AoC']){
  const hash=createHash('sha256')
  const stats={total:0,none:0,granary:0,farm:0,gather:0,blocked:0,walkers:0,
    extended:0,islands:0,threats:0,unfinished:0,full:0}
  for(const [index,map] of maps.entries()){
    const game=withRoles(createGame(2,{profile,...map,startEpoch:3,stock:'deathmatch'}),['computer','computer'])
    const vision=updateVision(game)
    for(const seat of [0,1]){
      const start=playerView(game,seat,vision[seat],false)
      const home=start.entities.find(e=>e.owner===seat&&e.type==='town')
      const width=worldSize(start.settings)
      function mask(points,level='1',base=full){
        const cells=base.split('')
        for(const p of points)cells[kernel.vision_index(p.x,p.z,width)]=level
        return cells.join('')
      }
      let id=game.nextId
      const entity=(type,{x,z},owner=seat)=>({id:id++,type,x,z,owner,hp:500})
      const town={...home,x:home.x+.137,z:home.z-.293}
      const workers=Array.from({length:6},()=>({...entity('villager',town),order:null,load:0}))
      function compare(scene,entities,vision=full){
        const label=[profile,index,seat,scene].join('/')
        const own=entities.filter(e=>e.owner===seat)
        const args=[{...start,entities,vision},own.find(e=>e.type==='town'),own,
          own.filter(e=>e.type==='villager'),entities.filter(e=>e.owner===-1&&!e.remembered),
          entities.filter(e=>e.owner===1-seat&&!e.remembered)]
        const actual=farmOrder(...args)
        if(actual?.type==='build'){
          const {x,z,kind}=actual
          assert.equal(vision[kernel.vision_index(x,z,width)],'2',label)
          assert.equal(checkSite(entities,seat,kind,actual,start.settings).error,undefined,label)
        }
        hash.update(label+JSON.stringify(actual)+'\n')
        stats.total++
        stats[actual?.kind??actual?.type??'none']++
        return actual
      }
      compare('start',start.entities,start.vision)
      const land=[town,...workers]
      const masks=[full,unknown,memory,stripes,start.vision]
      for(const [i,m] of masks.entries())compare('vision/'+i,land,m)
      function probe(label,items,point,m=full){
        for(const level of ['0','1'])compare(label+'/hide/'+level,items,mask([point],level,m))
        for(const type of ['villager','priest','prophet','soldier'])for(const owner of [seat,1-seat]){
          compare([label,type,owner].join('/'),[...items,entity(type,point,owner)],m)
          stats.walkers++
        }
        const house=entity('house',point,1-seat)
        for(const [name,props] of Object.entries({occupied:{},dead:{hp:0},planned:{planned:true},
          reserved:{planned:true,owner:seat},smoke:{hp:20,maxHp:500,burning:1}})){
          compare(label+'/'+name,[...items,{...house,...props}],m)
        }
      }
      const open=compare('open',land)
      const crowded=[...land]
      for(let n=0;n<16;n++){
        const point=n?compare('blocked/'+n,crowded):open
        if(!point)break
        if(n)stats.blocked++
        if(!n)probe('granary',crowded,point)
        crowded.push(entity('tree',point,-1))
      }

      // Hide only the standard ring, leaving space for two fields on fallback sites.
      const ring=Array.from({length:12},(_,i)=>({
        x:town.x+8*Math.cos(i*Math.PI/6),z:town.z+8*Math.sin(i*Math.PI/6)
      }))
      const fog=mask(ring)
      const extra=compare('extended',land,fog)
      if(extra){
        stats.extended++
        if(map.terrainKind===5)stats.islands++
        probe('extended',land,extra,fog)
        for(const gap of [11.999,12,12.001]){
          const enemy=entity('soldier',{x:extra.x+gap,z:extra.z},1-seat)
          compare('enemy/'+gap,[...land,enemy],fog)
          compare('remembered/'+gap,[...land,{...enemy,remembered:true}],fog)
          compare('civilian/'+gap,[...land,{...enemy,type:'villager'}],fog)
          stats.threats++
        }
      }
      const site=open??extra
      if(!site)continue
      const depot=entity('granary',site)
      const base=[...land,depot]
      compare('unfinished',[...land,{...depot,buildLeft:1}])
      stats.unfinished++
      for(const [i,m] of masks.entries())compare('farm/vision/'+i,base,m)
      const first=compare('farm/open',base)
      if(!first)continue
      probe('farm',base,first)
      const obstacles=[...base]
      for(let n=0;n<12;n++){
        const point=n?compare('farm/blocked/'+n,obstacles):first
        if(!point)break
        obstacles.push(entity('house',point))
      }
      // Foreign fields count towards storage capacity without claiming an own grower.
      const fields=Array.from({length:8},()=>({...entity('farm',town,1-seat),granary:depot.id}))
      compare('capacity/7',[...base,...fields.slice(0,7)])
      compare('capacity/8',[...base,...fields])
      stats.full++
      compare('capacity/own',[...base,...fields.map(f=>({...f,owner:seat}))])
      const growing=[...base]
      for(let n=0;n<3;n++){
        const point=compare('expand/'+n,growing)
        if(point?.kind!=='farm')break
        const field={...entity('farm',point),granary:depot.id}
        growing.push(field)
        compare('gather/'+n,growing)
        growing[n+1]={...workers[n],order:{type:'gather',target:field.id,returning:false}}
      }
    }
  }
  for(const [key,value] of Object.entries(stats))assert.ok(value>0,profile+'/'+key)
  console.log(profile,stats)
  assert.equal(hash.digest('hex'),reference[profile],profile+' field sites changed since d5e9cf5')
}
