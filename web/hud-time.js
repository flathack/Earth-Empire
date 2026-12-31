// The match clock counts simulation seconds. An order ETA instead measures
// time at the current server pace, including the solo speed multiplier.
export const matchRate=game=>(game?.liveRate??1)*(game?.settings?.speed??1)
export const elapsedSeconds=(ticks,rate=1)=>ticks/(10*rate)
export const remainingSeconds=(ticks,rate)=>Math.max(0,Math.ceil(elapsedSeconds(ticks,rate)))
