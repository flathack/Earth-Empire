import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readdir,readlink} from 'node:fs/promises'

const run=promisify(execFile)

// The profiler launches just one browser. Include its subprocesses, exclude
// this Node process and ps itself. RSS includes shared mappings in each process.
export async function browserMemory(){
  if(process.platform!=='linux')return null
  const {stdout}=await run('ps',['-eo','pid=,ppid=,rss=,comm='])
  const children=new Map()
  for(const line of stdout.trim().split('\n')){
    const [pid,parent,rss,name]=line.trim().split(/\s+/)
    if(name==='ps')continue
    if(!children.has(parent))children.set(parent,[])
    children.get(parent).push({pid,rss:Number(rss)})
  }
  const processes=[...(children.get(String(process.pid))??[])]
  for(const {pid} of processes)processes.push(...(children.get(pid)??[]))
  if(!processes.length)return null
  const devices=new Set()
  for(const {pid} of processes){
    const dir='/proc/'+pid+'/fd/'
    const files=await readdir(dir).catch(()=>[])
    await Promise.all(files.map(async file=>{
      const path=await readlink(dir+file).catch(()=>null)
      if(/^\/dev\/(dri\/renderD\d+|nvidia\d+)$/.test(path))devices.add(path)
    }))
  }
  return {rssKiB:processes.reduce((sum,p)=>sum+p.rss,0),processes:processes.length,devices:[...devices].sort()}
}
