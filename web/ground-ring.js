// Rings are scaled in all three axes. Keep the height offsets local to
// this mesh and never modify the shared flat template or another ring.
export function groundRing(mesh,template,x,z,radius,height,surface=0){
  const ring=mesh.userData.groundRing??=template.clone()
  const u=ring.userData
  if(u.x===x&&u.z===z&&u.radius===radius&&u.height===height&&u.surface===surface)return ring
  const p=ring.attributes.position,base=height(x,z)
  for(let i=0;i<p.count;i++){
    const y=height(x+radius*p.getX(i),z+radius*p.getZ(i))
    p.setY(i,(y-base)/radius)
  }
  p.needsUpdate=true
  ring.computeBoundingSphere()
  Object.assign(u,{x,z,radius,height,surface})
  return ring
}
