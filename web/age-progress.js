// Loading bar beside the current age while the next one is researched
// (#645), shared by both map shapes. Values are simulation ticks.
export function ageProgress(t,host=document.getElementById('era')){
  const bar=document.createElement('div'),fill=document.createElement('i'),text=document.createElement('span')
  bar.id='age-progress'
  bar.hidden=true
  bar.setAttribute('role','progressbar')
  bar.setAttribute('aria-valuemin','0')
  bar.setAttribute('aria-valuemax','100')
  bar.append(fill,text)
  document.getElementById('age').after(bar)
  host.classList.add('with-progress')
  let shown=-1
  // `job` is {name, left, total, seconds} or null.
  return function update(job){
    bar.hidden=!job
    if(!job){shown=-1;return}
    const share=Math.min(1,Math.max(0,1-job.left/Math.max(1,job.total))),percent=Math.floor(100*share)
    // A new job starts empty instead of sliding back.
    fill.style.transition=shown<0||share<shown?'none':''
    shown=share
    fill.style.width=(100*share).toFixed(2)+'%'
    const label=job.name+' · '+Math.ceil(job.seconds)+' s'
    if(text.textContent!==label)text.textContent=label
    bar.setAttribute('aria-valuenow',percent)
    bar.title=bar.ariaLabel=t('Epochenaufstieg: ','Advancing to: ')+job.name+' · '+percent+' %'
  }
}
