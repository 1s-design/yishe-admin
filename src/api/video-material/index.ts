import request from '@/config/axios'

export type VideoMaterialMediaType = 'video' | 'image' | 'audio' | 'other'

export interface VideoMaterialItem {
  id: string
  name: string
  category: string
  tags: string[] | null
  description: string | null
  storageType: 'local' | 'cloud'
  localPath: string | null
  url: string | null
  fileSize: number | null
  duration: number | null
  width: number | null
  height: number | null
  mimeType: string | null
  userId: number
  createTime: string
  updateTime: string
}

export const VIDEO_MATERIAL_MEDIA_TYPE_OPTIONS = [
  { label: '视频', value: 'video' },
  { label: '图片', value: 'image' },
  { label: '音频 / 语音', value: 'audio' },
  { label: '其他文件', value: 'other' }
] as const

export const VIDEO_MATERIAL_CATEGORY_OPTIONS = [
  { label: '视频片段', value: 'video' },
  { label: '图片素材', value: 'image' },
  { label: '音频 / 语音 / 配乐', value: 'audio' },
  { label: '空镜 / B-roll', value: 'broll' },
  { label: '实拍片段', value: 'footage' },
  { label: '转场 / 光效 / 贴纸', value: 'overlay' },
  { label: '片头 / 片尾', value: 'intro_outro' },
  { label: '绿幕素材', value: 'green_screen' },
  { label: '字体 / 字幕 / 配置', value: 'font_subtitle' },
  { label: '其他', value: 'other' }
] as const

export function detectVideoMaterialMediaType(
  item: Pick<VideoMaterialItem, 'mimeType' | 'localPath' | 'url' | 'name'>
): VideoMaterialMediaType {
  const mime = String(item.mimeType || '').toLowerCase()
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('audio/')) return 'audio'

  const ref = String(item.url || item.localPath || item.name || '').toLowerCase()
  if (/\.(mp4|mov|webm|mkv|avi|m4v|flv|ts)(\?|$)/.test(ref)) return 'video'
  if (/\.(png|jpe?g|webp|gif|svg|avif|bmp|ico)(\?|$)/.test(ref)) return 'image'
  if (/\.(mp3|wav|m4a|aac|ogg|flac|opus|wma)(\?|$)/.test(ref)) return 'audio'
  return 'other'
}

export function getVideoMaterialStreamUrl(
  item: Pick<VideoMaterialItem, 'id' | 'url'>
) {
  if (item.url && /^https?:\/\//i.test(item.url)) {
    return item.url
  }
  return `/api/video-material/stream/${item.id}`
}

export function getVideoMaterialPage(params: {
  currentPage?: number
  pageSize?: number
  keyword?: string
  mediaType?: VideoMaterialMediaType | ''
  category?: string
}) {
  return request.get<{
    list: VideoMaterialItem[]
    total: number
    currentPage: number
    pageSize: number
  }>({
    url: '/video-material/page',
    params
  })
}

export function uploadVideoMaterial(formData: FormData) {
  return request.post<VideoMaterialItem>({
    url: '/video-material/upload',
    data: formData,
    headersType: 'multipart/form-data'
  })
}

export function updateVideoMaterial(
  id: string,
  data: {
    name?: string
    category?: string
    tags?: string[] | string
    description?: string
  }
) {
  return request.patch<VideoMaterialItem>({
    url: `/video-material/${id}`,
    data
  })
}

export function deleteVideoMaterial(id: string) {
  return request.delete({
    url: `/video-material/${id}`
  })
}

export function batchDeleteVideoMaterial(ids: string[]) {
  return request.post({
    url: '/video-material/batch-delete',
    data: { ids }
  })
}
