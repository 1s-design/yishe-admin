import ImageViewer from './src/ImageViewer.vue'
import { isClient } from '@/utils/is'
import { createApp, vaporInteropPlugin } from 'vue'
import { ImageViewerProps } from './src/types'

let currentApp: ReturnType<typeof createApp> | null = null
let currentContainer: HTMLDivElement | null = null

export function createImageViewer(options: ImageViewerProps) {
  if (!isClient) return
  if (currentApp) {
    currentApp.unmount()
    currentContainer?.remove()
    currentApp = null
    currentContainer = null
  }
  const {
    urlList,
    initialIndex = 0,
    infinite = true,
    hideOnClickModal = false,
    teleported = false,
    zIndex = 2000,
    show = true
  } = options

  const propsData: Partial<ImageViewerProps> = {}
  const container = document.createElement('div')
  propsData.urlList = urlList
  propsData.initialIndex = initialIndex
  propsData.infinite = infinite
  propsData.hideOnClickModal = hideOnClickModal
  propsData.teleported = teleported
  propsData.zIndex = zIndex
  propsData.show = show

  document.body.appendChild(container)
  currentContainer = container
  currentApp = createApp(ImageViewer, propsData)
  currentApp.use(vaporInteropPlugin)
  currentApp.mount(container)
}
