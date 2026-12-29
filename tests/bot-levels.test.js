import test from 'node:test'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {createGame,command,step,withRoles} from '../src/sim.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'

const levels=['easy','medium','hard']
const forces=view=>view.entities.filter(e=>e.owner===0&&e.type==='soldier')
const orders=(view,level,tick)=>botCommands({...view,tick,settings:{...view.settings,difficulty:level}},0)
const attacks=commands=>commands.filter(cmd=>cmd.type==='attack')

for(const profile of ['EE','AoC']){
  test(profile+' brings forward the first assault with difficulty, using legal orders from private views',()=>{
    for(const [index,difficulty] of levels.entries()){
      const game=withRoles(createGame(2,{profile,difficulty}),['computer','human'])
      let fog=updateVision(game),firstMove,firstAttack,peak=0
      while(game.tick<=1100&&game.winner===null){
        if(game.tick%10===0){
          const view=playerView(game,0,fog[0])
          peak=Math.max(peak,forces(view).length)
          const commands=botCommands(view,0)
          if(difficulty==='medium'){
            const legacy=structuredClone(view)
            delete legacy.settings.difficulty
            assert.deepEqual(commands,botCommands(legacy,0))
          }
          for(const cmd of commands){
            assert.ok(canTarget(game,fog[0],cmd))
            assert.equal(command(game,0,cmd),null)
            if(cmd.type==='move'&&!firstMove){
              firstMove=game.tick
              assert.equal(Boolean(cmd.engage),difficulty==='hard')
              assert.equal(cmd.ids.length,forces(view).length-(difficulty==='easy'?1:0))
            }
            if(cmd.type==='attack')firstAttack??=game.tick
          }
        }
        step(game)
        fog=updateVision(game,fog)
      }
      assert.equal(firstMove,[900,600,300][index])
      assert.ok(firstAttack>firstMove&&firstAttack<=firstMove+100)
      assert.ok(peak<=[8,10,14][index])
      assert.ok(game.players[0].researched)
    }
  })
}

test('easy dispatches periodic reinforcements, avoids switching active targets and defends immediately',()=>{
  const game=createGame(),view=playerView(game,0,updateVision(game)[0])
  const [first,second]=forces(view)
  assert.ok(!orders(view,'easy',910).some(c=>c.type==='move'))
  assert.ok(orders(view,'easy',1000).some(c=>c.type==='move'))
  const town=view.entities.find(e=>e.type==='town')
  const remote={id:901,owner:1,x:10,z:-16,type:'barracks'}
  view.entities.push(remote)
  assert.equal(attacks(orders(view,'easy',910)).length,0)
  first.order={type:'attack',target:900}
  assert.deepEqual(attacks(orders(view,'easy',930)),[{type:'attack',target:901,ids:[second.id]}])
  const raider={id:902,owner:1,x:town.x+1,z:town.z,type:'soldier'}
  view.entities.push(raider)
  assert.deepEqual(attacks(orders(view,'easy',10)),[{type:'attack',target:902,ids:[first.id,second.id]}])
})

test('hard maintains pressure on a second front while nearby troops defend the town',()=>{
  const game=createGame(),view=playerView(game,0,updateVision(game)[0])
  const local=forces(view)
  const field=local.map((unit,i)=>({...unit,id:250+i,x:10+i,z:-20}))
  view.entities.unshift(...field)
  const raid={id:301,owner:1,x:-9,z:17,type:'soldier'}
  const distant={id:302,owner:1,x:10,z:-16,type:'town'}
  const memory={id:303,owner:1,x:11,z:-17,type:'barracks',remembered:true}
  view.entities.push(raid,distant,memory)
  const snapshot=structuredClone(view)
  assert.deepEqual(attacks(orders(view,'hard',10)),[
    {type:'attack',ids:local.map(e=>e.id),target:raid.id},
    {type:'attack',ids:field.map(e=>e.id),target:distant.id}
  ])
  assert.equal(attacks(orders(view,'medium',10)).length,1)
  assert.deepEqual(view,snapshot)
})

test('changing unseen forces and stocks leaves orders unchanged on every difficulty',()=>{
  for(const difficulty of levels){
    const game=createGame(2,{difficulty})
    game.tick=900
    const before=playerView(game,0,updateVision(game)[0])
    game.players[1].food=0
    for(const e of game.entities.filter(e=>e.owner===1))Object.assign(e,{x:46,z:-45,hp:1})
    const after=playerView(game,0,updateVision(game)[0])
    assert.deepEqual(botCommands(before,0),botCommands(after,0))
    assert.ok(!attacks(botCommands(after,0)).length)
  }
})
