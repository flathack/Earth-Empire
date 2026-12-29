import {chromium} from 'playwright'
export async function launch(mode) {
  const hardware=mode!=='software'
  const args=hardware ? ['--enable-features=Vulkan,VulkanFromANGLE','--use-angle=vulkan','--disable-vulkan-surface'] :
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader']
  return chromium.launch({
    executablePath:process.env.CHROMIUM || undefined,
    args:[...args,'--enable-unsafe-webgpu'],
    env:mode==='hardware'&&process.env.GPU_ICD ?
       {...process.env,VK_DRIVER_FILES:process.env.GPU_ICD}:process.env
  })
}
