// Three indexes a full SphereGeometry in latitude rows. Both polar rows
// have one triangle per segment instead of two. Keep all longitudes so a
// camera crossing the seam or looking down a pole needs no special case.
export function terrainBand(geometry,eye){
  const {widthSegments:w,heightSegments:h}=geometry.parameters
  const distance=eye.length()
  if(distance<=1)return geometry.setDrawRange(0,geometry.index.count)
  const polar=Math.acos(eye.y/distance)
  // Allow for the face normal deviating from its vertices and the flat
  // face lying slightly inside the unit sphere at the tangent.
  const margin=Math.PI/h+2*Math.PI/w
  const horizon=Math.acos(Math.cos(margin)/distance)+margin
  const offset=row=>row<=0?0:row>=h?geometry.index.count:w*(6*row-3)
  const first=offset(Math.floor((polar-horizon)*h/Math.PI))
  const end=offset(Math.ceil((polar+horizon)*h/Math.PI))
  geometry.setDrawRange(first,end-first)
}
