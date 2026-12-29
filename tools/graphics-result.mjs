// Validation also applies to archived measurements. A valid WebGL renderer
// alone cannot rule out a browser-level fallback or a later context loss.
export function graphicsResult(label,data,{status,driverLost,gpuExit}){
  const town=label==='town',pair=!town&&label!=='full'
  const expected=label.startsWith('gl-')?/angle=opengl\)/:/angle=vulkan\)/
  const failures=[]
  if(status!==0||!data.complete)failures.push('incomplete')
  if(driverLost)failures.push('device-lost')
  if(gpuExit)failures.push('gpu-exit')
  if(!Array.isArray(data.events)||data.events.length)failures.push('webgl-event')
  if(!/AMD.*(RADV|radeonsi)/i.test(data.device))failures.push('amd-unconfirmed')
  if(!expected.test(data.angle))failures.push('angle-mismatch')
  if(/swiftshader|llvmpipe/i.test([data.angle,data.device].join(' '))||
    /software/.test(data.webgl))failures.push('software')
  const rows=data.results??[]
  if(!town){
    const cases=pair?['20@12','20@38']:[1,20,200].flatMap(n=>[12,38,78].map(d=>n+'@'+d))
    if(rows.length!==cases.length||rows.some(({count,distance,fps,p95},i)=>
      cases[i]!==count+'@'+distance||!Number.isFinite(fps)||fps<=0||!Number.isFinite(p95)||p95<=0))
      failures.push('invalid-series')
  }
  const ok=!failures.length
  const results=ok&&!town?rows.map(({count,distance,fps,p95})=>[count,distance,+fps.toFixed(2),+p95.toFixed(2)]):undefined
  return {ok,failures,results}
}
