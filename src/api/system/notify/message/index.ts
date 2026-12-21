import request from '@/config/axios'

export type NotifyMessageCategory = 'task' | 'alert' | 'action' | 'system' | 'direct'
export type NotifyMessageLevel = 'info' | 'success' | 'warning' | 'error'

export interface NotifyBizTypeMeta {
  code: string
  label: string
  color: string
  bgColor: string
  icon: string
  sfSymbol: string
  category: NotifyMessageCategory
  order: number
}

export interface NotifyUnreadSummaryItem extends NotifyBizTypeMeta {
  unreadCount: number
  totalCount: number
}

export interface NotifyUnreadSummary {
  total: number
  items: NotifyUnreadSummaryItem[]
}

export interface NotifyMessageVO {
  id: number
  userId: number
  userType: number
  templateId: number | null
  templateCode: string | null
  templateNickname: string | null
  templateContent: string
  templateType: number
  templateParams: string | null
  readStatus: boolean
  readTime: string | Date | null
  createTime: string | Date
  senderId?: number | null
  senderType?: number // 0=系统 1=用户/管理员
  messageType?: number // 0=模板消息 1=直接消息
  bizType?: string
  bizTypeMeta?: NotifyBizTypeMeta
  category?: NotifyMessageCategory
  level?: NotifyMessageLevel
}

export interface NotifyMessagePageReqVO {
  currentPage?: number
  pageSize?: number
  bizType?: string
  category?: NotifyMessageCategory
  level?: NotifyMessageLevel
  readStatus?: boolean
  keyword?: string
}

/** 直接发送消息请求 */
export interface NotifySendDirectReqVO {
  receiverIds: number[]
  title: string
  content: string
  bizType?: string
  category?: NotifyMessageCategory
  level?: NotifyMessageLevel
}

// 获取消息业务模块类型元数据列表
export const getNotifyMessageTypes = async () => {
  return await request.get<{ data?: NotifyBizTypeMeta[] } | NotifyBizTypeMeta[]>({
    url: '/system/notify-message/types'
  })
}

// 获取按业务模块聚合的未读与总数汇总
export const getNotifyUnreadSummary = async () => {
  return await request.get<{ data?: NotifyUnreadSummary } | NotifyUnreadSummary>({
    url: '/system/notify-message/unread-summary'
  })
}

// 查询站内信消息列表
export const getNotifyMessagePage = async (params: PageParam) => {
  return await request.get({ url: '/system/notify-message/page', params })
}

// 获得我的站内信分页（支持 bizType / level / readStatus / keyword 过滤）
export const getMyNotifyMessagePage = async (params: NotifyMessagePageReqVO) => {
  return await request.post({ url: '/system/notify-message/my-page', data: params })
}

// 批量标记已读
export const updateNotifyMessageRead = async (ids: number[] | number) => {
  const idList = Array.isArray(ids) ? ids : [ids]
  return await request.post({
    url: '/system/notify-message/update-read',
    data: { ids: idList }
  })
}

// 标记站内信为已读（可选按 bizType 仅标记当前模块已读）
export const updateAllNotifyMessageRead = async (bizType?: string) => {
  return await request.put({
    url: '/system/notify-message/update-all-read',
    params: bizType ? { bizType } : undefined
  })
}

// 获取当前用户的最新未读站内信列表
export const getUnreadNotifyMessageList = async (bizType?: string) => {
  return await request.get({
    url: '/system/notify-message/get-unread-list',
    params: bizType ? { bizType } : undefined
  })
}

// 获得当前用户的未读站内信数量
export const getUnreadNotifyMessageCount = async () => {
  return await request.get({ url: '/system/notify-message/get-unread-count' })
}

// 直接发送消息（通用，不依赖模板）
export const sendDirectNotifyMessage = async (data: NotifySendDirectReqVO) => {
  return await request.post({ url: '/system/notify-message/send-direct', data })
}

// 获取我发出的消息
export const getSentNotifyMessagePage = async (params: NotifyMessagePageReqVO) => {
  return await request.post({ url: '/system/notify-message/sent-page', data: params })
}

// 删除消息
export const deleteNotifyMessage = async (ids: number[] | number) => {
  return await request.delete({
    url: '/system/notify-message/delete?ids=' + (Array.isArray(ids) ? ids.join(',') : ids)
  })
}

export interface NotifyClearReqVO {
  scope?: 'received' | 'sent'
  bizType?: string
  onlyRead?: boolean
  level?: NotifyMessageLevel
}

// 按条件清空消息（全部 / 仅已读 / 按业务分类 / 我发出的）
export const clearNotifyMessages = async (data: NotifyClearReqVO) => {
  return await request.post({ url: '/system/notify-message/clear', data })
}

// 清空所有收到的消息
export const clearAllNotifyMessage = async () => {
  return await request.delete({ url: '/system/notify-message/clear-all' })
}
