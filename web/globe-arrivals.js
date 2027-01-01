import * as T from 'three'
import {lander} from './launch-effects.js'

// Visuals only. Arrivals are never pick targets, vision sources or orders.
export function globeArrivals(sphere,colors){
  const tracks=new Map()
  const normal=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3()
  const basis=new T.Matrix4(),bounds=new T.Sphere()
  function remove(id,track){
    track.effects.dispose()
    track.root.removeFromParent()
    tracks.delete(id)
  }
  function sync(frame,body,now){
    const inbound=new Map()
    for(const flight of frame.flights){
      if(flight.to!==body.id||flight.ticks>20||!flight.up)continue
      inbound.set(flight.passenger,flight)
    }
    for(const [id,track] of tracks){
      if(track.body!==body.id){remove(id,track);continue}
      if(inbound.has(id))continue
      if(track.landed==null){
        const person=frame.entities.find(row=>row.id===id&&row.owner===frame.player.seat)
        if(!person){remove(id,track);continue}
        track.landed=frame.tick
        track.start=track.root.position.clone()
        track.end=new T.Vector3().fromArray(person.up)
      }
      if(frame.tick-track.landed>=27)remove(id,track)
    }
    for(const [id,f] of inbound){
      let track=tracks.get(id)
      if(track?.landed!=null){remove(id,track);track=null}
      if(!track){
        const effects=lander(colors[frame.player.seat]),root=new T.Group()
        root.visible=false
        root.position.fromArray(f.up)
        root.scale.setScalar(1/body.radius)
        root.add(effects.node)
        sphere.add(root)
        track={root,effects,body:body.id,forward:f.forward}
        tracks.set(id,track)
      }
      track.ticks=f.ticks
    }
    for(const track of tracks.values())if(track.tick!==frame.tick){
      track.tick=frame.tick
      track.received=now
    }
  }
  function update(metres,radius,eye,frustum){
    let count=0
    for(const {root} of tracks.values()){
      bounds.center.copy(root.position)
      bounds.radius=22/radius
      root.visible=metres<125&&bounds.center.dot(eye)>1&&frustum.intersectsSphere(bounds)
      if(root.visible)count++
    }
    return count
  }
  function animate(now){
    for(const track of tracks.values()){
      const {root,landed,received,ticks,tick,effects}=track
      if(!root.visible)continue
      const fraction=T.MathUtils.clamp((now-received)/100,0,1)
      const elapsed=landed==null?null:(tick-landed+fraction)/10
      if(elapsed!=null){
        root.position.lerpVectors(track.start,track.end,T.MathUtils.smoothstep(elapsed,0,.54)).normalize()
      }
      normal.copy(root.position)
      forward.fromArray(track.forward).projectOnPlane(normal).normalize()
      root.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(normal,forward),normal,forward))
      effects.pose(elapsed==null?Math.max(0,ticks-fraction)/10:0,elapsed)
    }
  }
  function clear(){for(const [id,track] of tracks)remove(id,track)}
  return {sync,update,animate,clear}
}
