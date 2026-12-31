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
  let exhaust=0,burst=0
  let propeller=0,air=0,wind=0,wash=0,boom=0,hull=0,wake=0,splash=0,rumble=0,wood=0,step=0,storm=0,crackle=0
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
    }),
    warship:buffer(.92,(t,n)=>{
      const swell=Math.sin(Math.PI*t/.92)
      wake=.92*wake+.08*n
      splash=.72*splash+.28*n
      return swell*(.62*wake+.045*splash)+swell*swell*.08*tone(165-22*t,t)
    }),
    siege:buffer(.76,(t,n)=>{
      const roll=Math.sin(Math.PI*t/.76)
      rumble=.91*rumble+.09*n
      const creak=(.14*tone(142+18*Math.sin(tau*3.2*t),t)+.07*tone(286,t))*roll*Math.sqrt(roll)
      return roll*(.55+.45*Math.sin(tau*2.6*t))*.55*rumble+creak
    }),
    ram:buffer(.56,(t,n)=>{
      wood=.76*wood+.24*n
      return .52*tone(74-26*t,t)*Math.exp(-8.5*t)+.38*wood*Math.exp(-24*t)+.18*tone(198,t)*Math.exp(-19*t)
    }),
    hooves:buffer(.48,(t,n)=>{
      let out=0
      for(const [at,gain] of [[.01,1],[.14,.82],[.28,.92]]){
        const u=t-at
        if(u<0)continue
        out+=gain*((.36*(.55*n+.45*tone(175-55*u,u)))*Math.exp(-46*u)+.14*tone(520,u)*Math.exp(-68*u))
      }
      return out
    }),
    elephant:buffer(.74,(t,n)=>{
      step=.86*step+.14*n
      let out=0
      for(const [at,gain] of [[.02,1],[.36,.88]]){
        const u=t-at
        if(u<0)continue
        out+=gain*(.48*tone(58-18*u,u)*Math.exp(-11*u)+.28*step*Math.exp(-18*u))
      }
      return out
    }),
    disaster:buffer(.96,(t,n)=>{
      const env=Math.sin(Math.PI*t/.96)
      storm=.94*storm+.06*n
      crackle=.62*crackle+.38*n
      return env*(.66*storm+.18*tone(46+8*Math.sin(tau*1.5*t),t)+.09*crackle*Math.sin(tau*9*t))
    }),
    cry:buffer(.68,(t,n)=>{
      const attack=Math.min(1,t*28),decay=Math.exp(-2.8*Math.max(0,t-.12))
      const f=220*(1+.03*Math.sin(tau*5*t)-.04*Math.exp(-18*t))
      return attack*decay*(.28*tone(f,t)+.2*tone(1.5*f,t)+.12*tone(2*f,t)+.05*tone(3*f,t)+.03*n*Math.exp(-10*t))
    }),
    convert:buffer(.78,(t)=>{
      const env=Math.min(1,t*14)*Math.exp(-3.4*t)
      const shimmer=.82+.18*Math.sin(tau*6.5*t)
      return env*shimmer*(.24*tone(392,t)+.18*tone(587.33,t)+.14*tone(784,t)+.08*tone(1174.66,t))
    }),
    research:buffer(.64,(t)=>{
      let out=0
      for(const [at,f,g] of [[0,659.25,.32],[.14,880,.36]]){
        const u=t-at
        if(u<0)continue
        out+=g*Math.min(1,u*60)*Math.exp(-6.5*u)*(tone(f,u)+.3*tone(2.005*f,u)+.12*tone(3.01*f,u))
      }
      return out
    }),
    epoch:buffer(1.15,(t)=>{
      let out=0
      for(const [at,f,g] of [[0,293.66,.26],[.18,440,.28],[.38,587.33,.34]]){
        const u=t-at
        if(u<0)continue
        out+=g*Math.min(1,u*45)*Math.exp(-3.2*u)*(tone(f,u)+.36*tone(2*f,u)+.18*tone(3.003*f,u))
      }
      return out
    }),
    submarine:buffer(.9,(t,n)=>{
      propeller=.965*propeller+.035*n
      const blade=.68+.32*tone(6,t)
      return Math.sin(Math.PI*t/.9)*blade*(.62*propeller+.16*tone(82,t)+.065*tone(164,t))
    }),
    torpedo:buffer(.72,(t,n)=>{
      air=.82*air+.18*n
      const launch=.42*tone(146-60*t,t)*Math.exp(-14*t)
      const trail=(.48*air+.12*tone(340+160*t,t))*Math.min(1,t*18)*Math.exp(-3.8*t)
      return launch+trail
    }),
    flyby:buffer(1,(t,n)=>{
      exhaust=.91*exhaust+.09*n
      const pitch=158-32*t
      const blades=.75+.25*tone(19,t)
      return Math.sin(Math.PI*t)*blades*(.58*exhaust+.13*tone(pitch,t)+.065*tone(2*pitch,t))
    }),
    airburst:buffer(.34,(t,n)=>{
      burst=.58*burst+.42*n
      const u=t%.075
      const shot=Math.min(1,u*950)*Math.exp(-57*u)
      return t<.3?shot*(.54*burst+.23*tone(235-800*u,u)):0
    })}
}
