// Registers the local instrument synthesis into the committed Ogg recordings.
// Requires ffmpeg with libvorbis. The voice recordings in web/audio/ come
// from Piper and are documented separately in web/audio/README.md.
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {instruments} from '../web/instruments.js'

const context={
  createBuffer:(channels,length,sampleRate)=>{
    const data=new Float32Array(length)
    return {numberOfChannels:channels,length,sampleRate,duration:length/sampleRate,getChannelData:()=>data}
  }
}
const buffers=instruments(context)
const dir=mkdtempSync(join(tmpdir(),'earth-audio-'))
const out='web/audio'
mkdirSync(out,{recursive:true})
try{
  for(const [name,buffer] of Object.entries(buffers)){
    const channels=buffer.numberOfChannels,rate=buffer.sampleRate,samples=buffer.length
    const wav=Buffer.alloc(44+samples*2)
    wav.write('RIFF',0);wav.writeUInt32LE(36+samples*2,4);wav.write('WAVE',8);wav.write('fmt ',12)
    wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
    wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28)
    wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40)
    const pcm=buffer.getChannelData(0)
    for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,pcm[i]))*32767),44+i*2)
    const source=join(dir,name+'.wav')
    writeFileSync(source,wav)
    execFileSync('ffmpeg',['-loglevel','error','-y','-i',source,'-ac','1','-ar','22050',
      '-c:a','libvorbis','-q:a','4','-fflags','+bitexact','-flags:v','+bitexact',
      '-serial_offset','0',join(out,name+'.ogg')])
  }
  console.log('rendered',Object.keys(buffers).length,'instrument recordings to',out)
}finally{
  rmSync(dir,{recursive:true,force:true})
}
