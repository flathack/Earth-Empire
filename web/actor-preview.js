// Both loaders must use the same release, even during a new export.
export async function actorBase(){
  const mode=new URLSearchParams(location.search).get('modelle')
  if(mode==='0')return null
  try{
    const response=await fetch('/actor-preview/index.json',{cache:'no-store'})
    if(response.ok){
      const {version}=await response.json()
      if(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(version))
        return '/actor-preview/'+version+'/'
    }
  }catch(error){console.warn('Actor preview unavailable',error)}
  return mode==='1'?'/modelle/':null
}
