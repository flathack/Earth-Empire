// Deterministic analysis helpers for the small-island start-advantage study (#218).
import assert from 'node:assert/strict'

export function campOf(winner,mode){
  if(winner===null||winner===-1)return null
  return mode==='swapped'?1-winner:winner
}

// Classify starter camp orientation relative to the inward ray towards (0,0).
// Citizens start at local (0, -5) and trees around local (-1, +6).
export function campOrientation(town,villager,trees){
  const len=Math.hypot(town.x,town.z)||1
  const ux=-town.x/len,uz=-town.z/len
  const vx=villager.x-town.x,vz=villager.z-town.z
  const vLen=Math.hypot(vx,vz)||1
  const citizenInward=Number(((vx*ux+vz*uz)/vLen).toFixed(3))
  const tx=trees.reduce((s,e)=>s+e.x-town.x,0)/(trees.length||1)
  const tz=trees.reduce((s,e)=>s+e.z-town.z,0)/(trees.length||1)
  const tLen=Math.hypot(tx,tz)||1
  const treesInward=Number(((tx*ux+tz*uz)/tLen).toFixed(3))
  const sector=citizenInward>.5?'inward':citizenInward<-.5?'outward':'flank'
  return {citizenInward,treesInward,sector}
}

export function median(values){
  assert.ok(values.length,'empty series')
  const sorted=[...values].sort((a,b)=>a-b)
  const mid=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
}

export function summarizeTriples(triples){
  const stats={
    pairs:triples.length,
    decidedNormal:0,decidedSwapped:0,decidedReverse:0,
    normalSeat1:0,swappedSeat1:0,reverseSeat1:0,
    normalCamp1:0,swappedCamp1:0,reverseCamp1:0,
    sameCampNormalSwapped:0,flippedCampNormalSwapped:0,
    swappedReverseDecided:0,swappedMatchesReverseCamp:0,swappedMatchesReverseTick:0,
    swappedReverseBothLimited:0,swappedReverseBothDrawn:0,swappedReverseMixed:0,
    flippedTowardSeat1:0,flippedTowardSeat0:0,
    rejectedTotal:0,
    replayChecked:0,
    bar2FasterWon:0,bar2Decided:0,
    age4FasterWon:0,age4Decided:0,
    dockFasterWon:0,dockDecided:0,
    campFasterWon:0,campDecided:0,
    landFasterWon:0,landDecided:0,
    bySector:{inward:{wins:0,games:0},flank:{wins:0,games:0},outward:{wins:0,games:0}},
    byHemisphere:{
      negZ:{wins:0,games:0},posZ:{wins:0,games:0},zeroZ:{wins:0,games:0},
    },
    durations:[],
    winnerCargoFood:[],loserCargoFood:[],
    winnerMinerals:[],loserMinerals:[],
  }
  for(const row of triples){
    const {normal,swapped,reverse,geometry}=row
    for(const m of [normal,swapped,reverse]){
      stats.rejectedTotal+=Object.values(m.rejected??{}).reduce((a,b)=>a+b,0)
      if(m.replayOk)stats.replayChecked++
    }
    if(normal.camp!==null){
      stats.decidedNormal++
      if(normal.winner===1)stats.normalSeat1++
      if(normal.camp===1)stats.normalCamp1++
      stats.durations.push(normal.tick)
      const w=normal.players[normal.winner],l=normal.players[1-normal.winner]
      stats.winnerCargoFood.push(w.cargo.food)
      stats.loserCargoFood.push(l.cargo.food)
      stats.winnerMinerals.push(w.mineralAtSettlement)
      stats.loserMinerals.push(l.mineralAtSettlement)
      // Compare physical camp milestones on decided normal games
      const p0=normal.players[0],p1=normal.players[1]
      if(p0.bar2Done&&p1.bar2Done&&p0.bar2Done!==p1.bar2Done){
        stats.bar2Decided++
        if((p0.bar2Done<p1.bar2Done?0:1)===normal.camp)stats.bar2FasterWon++
      }
      if(p0.age4&&p1.age4&&p0.age4!==p1.age4){
        stats.age4Decided++
        if((p0.age4<p1.age4?0:1)===normal.camp)stats.age4FasterWon++
      }
      if(p0.dockDone&&p1.dockDone&&p0.dockDone!==p1.dockDone){
        stats.dockDecided++
        if((p0.dockDone<p1.dockDone?0:1)===normal.camp)stats.dockFasterWon++
      }
      if(p0.campDone&&p1.campDone&&p0.campDone!==p1.campDone){
        stats.campDecided++
        if((p0.campDone<p1.campDone?0:1)===normal.camp)stats.campFasterWon++
      }
      if(p0.firstLand&&p1.firstLand&&p0.firstLand!==p1.firstLand){
        stats.landDecided++
        if((p0.firstLand<p1.firstLand?0:1)===normal.camp)stats.landFasterWon++
      }
      for(const camp of [0,1]){
        const sector=geometry.camps[camp].orientation.sector
        stats.bySector[sector].games++
        if(normal.camp===camp)stats.bySector[sector].wins++
        const tz=geometry.camps[camp].town.z
        const h=tz<-1?'negZ':tz>1?'posZ':'zeroZ'
        stats.byHemisphere[h].games++
        if(normal.camp===camp)stats.byHemisphere[h].wins++
      }
    }
    if(swapped.camp!==null){
      stats.decidedSwapped++
      if(swapped.winner===1)stats.swappedSeat1++
      if(swapped.camp===1)stats.swappedCamp1++
    }
    if(reverse.camp!==null){
      stats.decidedReverse++
      if(reverse.winner===1)stats.reverseSeat1++
      if(reverse.camp===1)stats.reverseCamp1++
    }
    if(normal.camp!==null&&swapped.camp!==null){
      if(normal.camp===swapped.camp)stats.sameCampNormalSwapped++
      else{
        stats.flippedCampNormalSwapped++
        // In normal, winner===camp; in swapped, winner===1-camp.
        // If normal.camp===1 && swapped.camp===0, seat 1 won BOTH runs!
        if(normal.winner===1&&swapped.winner===1)stats.flippedTowardSeat1++
        if(normal.winner===0&&swapped.winner===0)stats.flippedTowardSeat0++
      }
    }
    // A shared time limit is neither a winning camp nor a victory time.
    if(swapped.camp!==null&&reverse.camp!==null){
      stats.swappedReverseDecided++
      if(swapped.camp===reverse.camp)stats.swappedMatchesReverseCamp++
      if(swapped.tick===reverse.tick)stats.swappedMatchesReverseTick++
    }else if(swapped.winner===null&&reverse.winner===null)stats.swappedReverseBothLimited++
    else if(swapped.winner===-1&&reverse.winner===-1)stats.swappedReverseBothDrawn++
    else stats.swappedReverseMixed++
  }
  return stats
}
