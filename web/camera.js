import {kernel} from './kernel.js'
import {townPeriod} from './town-centre.js'

// Raise a low camera when the segment to the focus would enter a nearby
// building or canopy. Only the player's own view supplies obstructions.
const clearance={
  airfield:[3.2,5.4],navalYard:[2.6,5],barracks:[2,3.55],archery:[2.3,3.8],stable:[2,4.2],siege:[2,5.2],university:[2,5.95],hospital:[2,4.7],temple:[2,5.75],
  granary:[1.65,4.9],house:[1.85,3.3],settlement:[2.6,4.2],tree:[2.6,6]
}
// Roof heights of the compact town centre by period, without slender towers.
const townRoofs=[6,6.5,8.5,9.5,10,9,9]
const largePlot=[4,3.2],largeHouse=[4,5],largeBarracks=[6,6.3]
const publicHalls={stable:[6,5],siege:[6,6],archery:[6,4.2],barracks:largeBarracks,temple:[6,9],hospital:[6,6.4],university:[6,8],granary:[6,7],settlement:[6,6],town:[6,12.7],capital:[6,13.1]}
function continental(type,housing){
  if(type==='farm'&&housing===1)return largePlot
  if(type==='house'&&housing===1)return largeHouse
  if(housing===2)return publicHalls[type]
}
export const constructionDepth=(type,housing)=>continental(type,housing)?.[1]??
  (type==='granary'||type==='hospital'||type==='temple'?clearance[type][1]:3.25)

export function cameraPitch(center,distance,s,c,entities,players){
  const base=.25+Math.min(distance/65,.84)
  if(distance>=27)return base
  let pitch=base
  for(const e of entities){
    const bounds=continental(e.type,e.housing)??(e.type==='town'||e.type==='capital'?[3.4,townRoofs[townPeriod(players?.[e.owner]?.epoch??e.epoch)]]:clearance[e.type])
    if(!bounds||e.planned)continue
    const [radius,height]=bounds
    const x=e.x-center.x,z=e.z-center.z
    const along=s*x+c*z,across=Math.abs(c*x-s*z)
    if(along<=0||across>=radius+1.6||along>distance+radius)continue
    const edge=Math.max(.15,along-Math.sqrt(Math.max(0,radius*radius-across*across)))
    // Don't chase the roof when the building itself is the focal point.
    const influence=Math.min(1,Math.hypot(x,z)/radius,Math.max(0,(radius+1.6-across)/1.6),
      (distance+radius-along)/2,(27-distance)/6)
    pitch=Math.max(pitch,base+influence*(Math.min(1.24,Math.atan2(height+.6,edge))-base))
  }
  return pitch
}

// Look from the interior across the workers, away from the starting wood.
export function plainsYaw({x,z}){
  return kernel.plains_yaw(x,z)
}
