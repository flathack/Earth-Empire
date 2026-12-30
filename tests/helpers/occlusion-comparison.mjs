import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

// Diagnostic only. Run both sight tests on the same camera and objects in
// alternating order. Only the normal renderer may change scene materials.
export async function compareOcclusion(page){
  const legacy=execFileSync('git',['show','7a59ef1:web/occlusion.js'],{encoding:'utf8'})
  function instrument(source){
    const start=source.indexOf('  function fade(')
    const end=source.indexOf('\n  }',start)+4
    assert.ok(start>0&&end>start)
    return source.slice(0,start)+`
  function fade(node,state,on){
    state.faded=on
    if(on)window.blocked.push(node.userData.id)
  }
`+source.slice(end)
  }
  await page.route('**/occlusion.js',async route=>{
    const current=await (await route.fetch()).text()
    const serve=(url,body)=>page.route(url,r=>r.fulfill({contentType:'text/javascript',body}))
    await serve('**/previous-sight.js',instrument(legacy))
    await serve('**/current-sight.js',instrument(current))
    await serve('**/live-sight.js',current)
    await route.fulfill({contentType:'text/javascript',body:`
      import {occlusion as before} from './previous-sight.js'
      import {occlusion as after} from './current-sight.js'
      import {occlusion as live} from './live-sight.js'
      export function occlusion(){
        const a=before(),b=after(),display=live()
        let reverse=false
        function sample(view,args){
          window.blocked=[]
          const start=performance.now()
          view.update(...args)
          return [performance.now()-start,window.blocked.join(',')]
        }
        return {...display,
          add(node){for(const view of [a,b,display])view.add(node)},
          remove(node){for(const view of [a,b,display])view.remove(node)},
          update(...args){
            const pair=(reverse?[b,a]:[a,b]).map(view=>sample(view,args))
            if(reverse)pair.reverse()
            reverse=!reverse
            if(pair[0][1]!==pair[1][1])throw Error('Different occluders')
            window.pair=pair.map(row=>row[0])
            display.update(...args)
          }
        }
      }
    `})
  })
}
