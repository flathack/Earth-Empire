// Firefox masks model names on Linux. Check the renderer family and the DRM
// nodes opened by this browser. Chromium can keep both render nodes open.
export function checkGpu({engine,adapter,software,expectedGpu},memory,vendors){
  if(!expectedGpu)return
  const amd=expectedGpu==='amd'
  const family=amd?/AMD|Radeon/i:/NVIDIA|GeForce/i
  if(software||!family.test(adapter))throw Error('Expected '+expectedGpu+' renderer, got '+adapter)
  if(engine!=='firefox')return
  const nodes=memory?.devices.filter(path=>path.startsWith('/dev/dri/renderD'))??[]
  if(!nodes.length||nodes.some(path=>vendors[path]!==(amd?'0x1002':'0x10de')))
    throw Error('Cannot confirm '+expectedGpu+' on Firefox render nodes '+nodes.join(', '))
}
