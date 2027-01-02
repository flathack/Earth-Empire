// Home menu only. Never restore room names, credentials or invitation settings.
export function mapDrafts(form,planetSeed,radius){
  const {mapType,mapShape,seed,terrainKind,mapSize,profile,startEpoch,endEpoch,worldLimit,moraleMode,stock,speed,wonderTarget,wonderSeconds}=form.elements
  const fields={mapType,terrainKind,mapSize,profile,startEpoch,endEpoch,mapShape,radius,worldLimit,moraleMode,stock,speed,wonderTarget,wonderSeconds}
  const defaults=Object.fromEntries(Object.entries(fields).map(([name,node])=>[name,node.value]))
  // This is a new-match preference only. Legacy game data stays rectangular.
  defaults.mapShape='globe'
  defaults.profile='AoC'
  defaults.startEpoch='1'
  defaults.endEpoch='15'
  const drafts=new Map()
  const key=mode=>'earth.maps.v1.'+mode
  let mode,draft
  function save(){
    if(!mode)return
    for(const [name,node] of Object.entries(fields))draft[name]=node.value
    if(seed.validity.valid)draft.seed=seed.value
    if(planetSeed.value&&planetSeed.validity.valid)draft.planetSeed=planetSeed.value
    try{localStorage.setItem(key(mode),JSON.stringify(draft))}catch{}
  }
  form.addEventListener('change',event=>{
    if(Object.values(fields).includes(event.target))save()
  })
  for(const node of [seed,planetSeed])node.addEventListener('input',save)
  function read(mode){
    try{
      const data=JSON.parse(localStorage.getItem(key(mode)))
      if(data&&typeof data==='object'&&!Array.isArray(data))return data
    }catch{}
    return {}
  }
  function validSeed(value){
    return typeof value==='string'&&/^\d{1,10}$/.test(value)&&Number(value)<=4294967295?value:''
  }
  function restore(next,setup){
    mode=next
    draft=drafts.get(mode)??read(mode)
    // Migrate the active shape's old profile and epoch once.
    if(draft.mapShape==='globe'&&draft.age){
      draft.profile=draft.planetProfile??defaults.profile
      draft.startEpoch=draft.age
      draft.endEpoch='15'
    }
    delete draft.planetProfile
    delete draft.age
    if(setup)draft={...draft,...setup}
    drafts.set(mode,draft)
    // Profile and first age rebuild the options of the following selects.
    for(const [name,node] of Object.entries(fields)){
      const allowed=value=>Array.from(node.options).some(o=>o.value===value&&!o.disabled)
      node.value=allowed(draft[name])?draft[name]:allowed(defaults[name])?defaults[name]:node.options[0].value
      if(node===mapType||node===profile||node===startEpoch||node===wonderTarget)node.onchange()
    }
    seed.value=mapType.value==='river'?'':validSeed(draft.seed)
    seed.setCustomValidity('')
    planetSeed.value=validSeed(draft.planetSeed)
    planetSeed.setCustomValidity('')
  }
  return {restore,save}
}
