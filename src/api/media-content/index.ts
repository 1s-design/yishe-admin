import request from '@/config/axios'

export type MediaContentStatus =
  | 'draft'
  | 'producing_tts'
  | 'producing_cover'
  | 'producing_video'
  | 'qc_checking'
  | 'qc_failed'
  | 'ready_to_publish'
  | 'published_queued'
  | 'failed'

export interface MediaContentQcFinding {
  code: string
  severity: 'blocker' | 'warning'
  field: string
  message: string
  matched?: string[]
}

export interface MediaContentQcReport {
  score: number
  qcStatus: 'passed' | 'warning' | 'rejected'
  autoApproveEligible: boolean
  minAutoApproveScore: number
  blockerCount: number
  warningCount: number
  maxSimilarity: number
  mostSimilarContentId: string | null
  findings: MediaContentQcFinding[]
  checkedAt: string
}

export interface MediaContentItem {
  id: string
  title: string
  subtitle?: string | null
  body: string
  narrationText?: string | null
  tags?: string[] | null
  platform: string
  variant: string
  mediaAccountId?: number | null
  status: MediaContentStatus
  ttsRecordId?: string | null
  audioUrl?: string | null
  audioDuration?: number | null
  subtitleData?: Record<string, any> | null
  coverUrl?: string | null
  videoRecordId?: string | null
  videoUrl?: string | null
  imageUrls?: string[] | null
  qcScore?: number | null
  qcStatus?: 'passed' | 'warning' | 'rejected' | null
  qcReport?: MediaContentQcReport | null
  publishMessageId?: string | null
  publishReviewStatus?: string | null
  errorMessage?: string | null
  createTime?: string
  updateTime?: string
}

export const MEDIA_CONTENT_STATUS_META: Record<
  string,
  { label: string; type: 'info' | 'warning' | 'success' | 'danger' | 'primary' }
> = {
  draft: { label: '草稿', type: 'info' },
  producing_tts: { label: '生成语音中', type: 'primary' },
  producing_cover: { label: '生成封面中', type: 'primary' },
  producing_video: { label: '渲染视频中', type: 'primary' },
  qc_checking: { label: '质检中', type: 'primary' },
  qc_failed: { label: '质检拦截', type: 'danger' },
  ready_to_publish: { label: '待发布', type: 'warning' },
  published_queued: { label: '已入发布队列', type: 'success' },
  failed: { label: '执行失败', type: 'danger' },
}

export const getMediaContentPage = (params?: {
  page?: number
  pageSize?: number
  platform?: string
  status?: string
  mediaAccountId?: number
  keyword?: string
}) => {
  return request.get({ url: '/media-content', params })
}

export const getMediaContentDetail = (id: string) => {
  return request.get({ url: `/media-content/${id}` })
}

export const createMediaContent = (data: Partial<MediaContentItem>) => {
  return request.post({ url: '/media-content', data })
}

export const updateMediaContent = (id: string, data: Partial<MediaContentItem>) => {
  return request.patch({ url: `/media-content/${id}`, data })
}

export const deleteMediaContent = (id: string) => {
  return request.delete({ url: `/media-content/${id}` })
}

export const runMediaContentPipeline = (
  id: string,
  data?: {
    generateTts?: boolean
    generateCover?: boolean
    generateVideo?: boolean
    runQc?: boolean
    submitPublish?: boolean
    autoApprove?: boolean
    minAutoApproveScore?: number
    waitForVideoMs?: number
    coverOptions?: Record<string, any>
    ttsOptions?: Record<string, any>
    videoOptions?: Record<string, any>
  },
) => {
  return request.post({ url: `/media-content/${id}/run-pipeline`, data: data || {} })
}

export const syncMediaContentVideo = (id: string) => {
  return request.post({ url: `/media-content/${id}/sync-video` })
}

export const checkMediaContentQc = (data: {
  contentId?: string
  title?: string
  body?: string
  tags?: string[]
  platform?: string
  variant?: string
  mediaAccountId?: number
  coverUrl?: string
  videoUrl?: string
  imageUrls?: string[]
  minAutoApproveScore?: number
}) => {
  return request.post({ url: '/media-content/qc-check', data })
}

export const generateMediaCover = (data: {
  title: string
  subtitle?: string
  eyebrow?: string
  tags?: string[]
  platform?: string
  palette?: string
  width?: number
  height?: number
}) => {
  return request.post({ url: '/media-content/generate-cover', data })
}
