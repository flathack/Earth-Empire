import {chromium} from 'playwright'
export async function launch(mode,{softwareVulkan=false,timers=false}={}) {
  const hardware=mode!=='software'
  const args=hardware ? ['--enable-features=Vulkan,VulkanFromANGLE','--use-angle=vulkan','--disable-vulkan-surface'] :
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader']
  if(timers)args.push('--enable-webgl-developer-extensions')
  if(!hardware&&softwareVulkan)args.unshift('--enable-features=Vulkan','--use-vulkan=swiftshader','--disable-vulkan-surface','--disable-gpu-compositing')
  if(hardware&&process.env.NO_COMPOSITOR==='1')args.push('--disable-gpu-compositing')
  return chromium.launch({
    executablePath:process.env.CHROMIUM || undefined,
    args:[...args,'--enable-unsafe-webgpu'],
    env:mode==='hardware'&&process.env.GPU_ICD ?
       {...process.env,VK_DRIVER_FILES:process.env.GPU_ICD}:process.env
  })
}
