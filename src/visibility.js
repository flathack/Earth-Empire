import {isBuilding,sightBonus,sightRadius} from '../web/building-stats.js'
import {isPlayerRole} from '../web/population.js'

// The river scenario uses a one-metre grid. Radii are provisional scenario
// values. Persist only cells and last sightings, never references to live units.
const size = 100
const observerVision = '2'.repeat(size * size)
const emptyVision = '0'.repeat(size * size)
const cell = value => Math.max(0, Math.min(size - 1, Math.floor(value + 50)))
const index = e => cell(e.z) * size + cell(e.x)
const stationary = e => e.owner === -1 && e.type!=='deer' && e.type!=='carcass' || isBuilding(e.type)
const visible = (vision, entity) => !entity.planned && vision[index(entity)] === '2'

export function seesContact(observer,target,extra=0){
  return !target.planned&&(cell(observer.x)-cell(target.x))**2+
    (cell(observer.z)-cell(target.z))**2<=sightRadius(observer.type,extra)**2
}

function reveal(grid, entity, extra) {
  const x = cell(entity.x), z = cell(entity.z)
  const radius = sightRadius(entity.type,extra)
  for (let row = Math.max(0, z - radius); row <= Math.min(size - 1, z + radius); row++) {
    const half = Math.floor(Math.sqrt(radius ** 2 - (row - z) ** 2))
    grid.fill(50, row * size + Math.max(0, x - half), row * size + Math.min(size, x + half + 1))
  }
}

function sighting({ id, type, owner, x, z, hp, maxHp, buildLeft, buildTotal, unit, facing, born }) {
  // Explicit public fields prevent production, destinations and cargo leaking.
  const publicState={ id, type, owner, x, z, hp, maxHp }
  // Match the JSON save format even for contacts remembered across reloads.
  if(buildLeft!==undefined)publicState.buildLeft=buildLeft
  if(buildTotal!==undefined)publicState.buildTotal=buildTotal
  if(unit!==undefined)publicState.unit=unit
  if(born!==undefined)publicState.born=born
  if(facing!==undefined)publicState.facing=facing
  return publicState
}

// Update every player, even while disconnected. Version 1 saves without
// exploration start with only the area visible at load time.
export function updateVision(game, previous = [], revealMap = false) {
  const entities = game.entities ?? []
  const byId = new Map(entities.map(e => [e.id, e]))
  const sight=game.players.map(sightBonus)
  return game.players.map((_, player) => {
    // Observer sight is supplied only by playerView. Discard exploration
    // from the setup screen when a seat no longer controls a civilisation.
    if (game.roles && !isPlayerRole(game.roles[player])) return {vision:emptyVision, known:[]}
    const old = previous[player]
    // 0 unknown, 1 explored, 2 visible. ASCII bytes allow fast row fills.
    const grid = old ? Buffer.from(old.vision.replaceAll('2', '1'), 'ascii')
      : Buffer.alloc(size * size, revealMap ? 49 : 48)
    // Fixed teams share current sight from live units only. Keep the
    // exploration record and last sightings independent for each seat.
    for (const e of entities) {
      if (e.owner < 0 || !(e.hp > 0) || e.planned) continue
      if (game.roles && !isPlayerRole(game.roles[e.owner])) continue
      if (e.owner === player || (game.teams && game.teams[e.owner] === game.teams[player])) reveal(grid, e, sight[e.owner])
    }
    const vision = grid.toString('ascii')
    // A vanished building remains remembered until the location is revisited.
    const known = (old?.known ?? []).filter(e => !visible(vision, e))
    for (const e of entities) {
      if (e.owner === player) {
        if (e.order?.type === 'attack'||e.order?.type==='gather'&&byId.get(e.order.target)?.type==='deer') {
          const target = byId.get(e.order.target)
          if (!target || !visible(vision, target)) e.order = null
        }
      } else if (stationary(e) && visible(vision, e)) known.push(sighting(e))
    }
    return { vision, known }
  })
}

export function canTarget(game, fog, cmd) {
  if (cmd.type !== 'attack' && cmd.type !== 'gather' && !(cmd.type==='rally'&&cmd.target!==undefined)) return true
  const target = game.entities.find(e => e.id === cmd.target)
  return Boolean(target && visible(fog.vision, target))
}

export function playerView(game, player, { vision, known }, revealTerrain=game.settings?.revealMap) {
  // Spectators see live public contacts on this outgoing frame only.
  // Never write that sight into a teammate's fog or persisted exploration.
  const role = game.roles?.[player]
  if (role === 'closed' || role === 'observer' || game.players[player]?.resigned) {
    vision = role === 'closed' ? emptyVision : observerVision
    known = []
  }
  const entities = []
  const shots = []
  const engagements = []
  for (const e of game.entities ?? []) {
    if (e.owner !== player && !visible(vision,e)) continue
    let item = e
    if (e.owner !== player) item = sighting(e)
    else {
      // Keep transient aim data out of the packet until both endpoints
      // are known to be visible. Never edit the simulation or replay.
      const aiming = e.order?.engage && e.order.target !== undefined
      if (e.shot || aiming) {
        item = {...e}
        delete item.shot
        if (aiming) engagements.push(item)
      }
    }
    entities.push(item)
    if (e.shot && e.shot.tick === game.tick) shots.push([item,e.shot])
  }
  if (shots.length || engagements.length) {
    const publicIDs = new Set(entities.map(e => e.id))
    for (const item of engagements) {
      if (publicIDs.has(item.order.target)) continue
      item.order = {...item.order}
      delete item.order.target
    }
    for (const [item,shot] of shots) if (publicIDs.has(shot.target)) item.shot = shot
  }
  for (const e of known) {
    if (!visible(vision, e)) entities.push({ ...e, remembered: true })
  }
  // Reveal map affects terrain only. Keep the actual exploration record
  // intact for scouting and never seed remembered contacts from hidden data.
  if(revealTerrain&&role!=='closed')vision=vision.replaceAll('0','1')
  return {
    ...(game.fishing?{fishing:game.fishing}:{}),
    tick: game.tick, winner: game.winner, vision, entities,
    ...(game.teams ? {teams:game.teams} : {}),
    ...(game.roles ? {roles:game.roles} : {}),
    // Legacy river saves supported only the Copper to Bronze transition.
    settings: game.settings ?? { profile:'EE', startEpoch:3, endEpoch:4, stock:'river' },
    players: game.players.map((p, i) => player === i ? p : null),
  }
}
