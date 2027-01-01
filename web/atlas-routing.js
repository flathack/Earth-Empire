// Configuration links never join a room. Keep settings out of the multiplayer
// query string, and never forward an invitation, session token or room name.
export function routeAtlas(shape){
  const params=new URLSearchParams(location.search)
  if(location.hash||params.get('atlas')==='1')return false
  const destination=new URL('/',location.href)
  const setup=new URLSearchParams({setup:'solo',mapShape:shape})
  for(const key of ['lang','lite','fps'])if(params.has(key))destination.searchParams.set(key,params.get(key))
  for(const key of ['seed','radius','kind','size','profile','startEpoch','endEpoch','stock','worldLimit','moraleMode','speed']){
    if(params.has(key))setup.set(key,params.get(key))
  }
  destination.hash=setup
  location.replace(destination)
  return true
}

export function atlasSetup(){
  const p=new URLSearchParams(location.hash.slice(1))
  const mapShape=p.get('mapShape')
  if(p.get('setup')!=='solo'||!['globe','rectangle'].includes(mapShape))return
  // The ordinary draft validator checks the seed, radius, profile and epochs
  // against the available controls. No edit to the multiplayer draft.
  const setup={mapShape}
  if(mapShape==='rectangle'||p.has('kind')||p.has('size')){
    setup.mapType='generated'
    if(p.has('kind'))setup.terrainKind=p.get('kind')
    if(p.has('size'))setup.mapSize=p.get('size')
    if(p.has('seed'))setup.seed=p.get('seed')
  }
  if(mapShape==='globe'){
    if(p.has('seed'))setup.planetSeed=p.get('seed')
    if(p.has('radius'))setup.radius=p.get('radius')
  }
  for(const key of ['profile','startEpoch','endEpoch','stock','worldLimit','moraleMode','speed'])if(p.has(key))setup[key]=p.get(key)
  return setup
}
