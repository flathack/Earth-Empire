// Home menu only. Never restore room names, credentials or invitation settings.
export function mapDrafts(form,planetSeed,radius,age,planetProfile){
  const {mapType,mapShape,seed,terrainKind,mapSize,profile,startEpoch,endEpoch}=form.elements
  const fields={mapType,terrainKind,mapSize,profile,startEpoch,endEpoch,mapShape,radius,planetProfile,age}
  const defaults=Object.fromEntries(Object.entries(fields).map(([name,node])=>[name,node.value]))
  // This is a new-match preference only. Legacy game data stays rectangular.
  defaults.mapShape='globe'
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
  function restore(next){
    mode=next
    draft=drafts.get(mode)??read(mode)
    drafts.set(mode,draft)
    // Profile and first age rebuild the options of the following selects.
    for(const [name,node] of Object.entries(fields)){
      const allowed=value=>Array.from(node.options).some(o=>o.value===value&&!o.disabled)
      node.value=allowed(draft[name])?draft[name]:allowed(defaults[name])?defaults[name]:node.options[0].value
      if(node===mapType||node===profile||node===planetProfile||node===startEpoch)node.onchange()
    }
    seed.value=mapType.value==='river'?'':validSeed(draft.seed)
    seed.setCustomValidity('')
    planetSeed.value=validSeed(draft.planetSeed)
    planetSeed.setCustomValidity('')
    age.onchange()
  }
  return {restore,save}
}
