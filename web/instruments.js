// Local Web Audio instruments. All waveforms and the score are defined here.
// Cache buffers per context so 2,048 entities never create 2,048 oscillators.
export function instruments(context){
  const rate=24000,tau=2*Math.PI
  let seed=873
  function buffer(seconds,sample){
    const audio=context.createBuffer(1,Math.round(seconds*rate),rate)
    const data=audio.getChannelData(0)
    for(let i=0;i<data.length;i++){
      const t=i/rate
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const fade=Math.min(1,t*400,(seconds-t)*90)
      data[i]=sample(t,seed/2147483648-1)*fade
    }
    return audio
  }
  const tone=(f,t)=>Math.sin(tau*f*t)
  function bell(f){
    return buffer(.48,t=>(.38*tone(f,t)+.12*tone(2.01*f,t)+.06*tone(3.08*f,t))*Math.exp(-10*t))
  }
  let wind=0,wash=0,boom=0,hull=0
  const ambient=buffer(7,(t,n)=>{
    wind=.982*wind+.018*n
    return wind*(.6+.24*tone(2/7,t)+.12*tone(5/7,t))
  })
  // Eight bars in 4/4 at 80 bpm. Two plucked voices, with rests between phrases.
  const music=context.createBuffer(1,24*rate,rate)
  const track=music.getChannelData(0)
  function pluck(beat,note,volume){
    const freq=440*2**((note-69)/12)
    const start=beat*.75*rate
    for(let i=0;i<2.8*rate;i++){
      const t=i/rate
      const shape=Math.min(1,120*t)*Math.exp(-2.2*t)*Math.min(1,10*(2.8-t))
      track[(start+i)%track.length]+=volume*shape*(tone(freq,t)+.36*tone(2*freq,t)+.18*tone(3.002*freq,t))
    }
  }
  const bass=[50,46,53,48,50,43,46,48]
  const melody=[[69,65,64],[62,65],[69,72,76],[74,67],[65,69,72],[70,67],[65,62,64],[60,64]]
  for(let i=0;i<8;i++){
    pluck(i*4,bass[i],.19)
    pluck(i*4+2,bass[i]+7,.11)
    melody[i].forEach((note,j)=>pluck(i*4+[.5,1.5,3][j],note,.12))
  }
  return {ambient,music,ui:bell(740),complete:bell(988),alarm:bell(330),
    work:buffer(.22,(t,n)=>(.25*n+.38*tone(230,t))*Math.exp(-32*t)),
    strike:buffer(.32,(t,n)=>.26*n*Math.exp(-52*t)+(.21*tone(1372,t)+.16*tone(2024,t))*Math.exp(-14*t)),
    oar:buffer(.58,(t,n)=>(wash=.84*wash+.16*n)*Math.sin(Math.PI*t/.58)*.6),
    cannon:buffer(.85,(t,n)=>((boom=.9*boom+.1*n)+.38*tone(95-32*t,t))*Math.exp(-5*t)),
    transport:buffer(.82,(t,n)=>{
      const stroke=Math.sin(Math.PI*t/.82)
      hull=.88*hull+.12*n
      return stroke*.58*hull+.11*tone(118,t)*Math.exp(-18*t)+.035*n*Math.exp(-8*t)
    })}
}
