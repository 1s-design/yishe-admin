import request from '@/config/axios'

/** 店铺绑定的一个执行环境 */
export interface ShopExecutionProfile {
  profileId: string;
  profileName?: string;
  clientId?: string | null;
  machineCode?: string | null;
}

export interface Shop {
  id: number;
  name: string;
  description?: string;
  logo?: string;
  carousel?: string[];
  createTime?: string;
  updateTime?: string;
  /** 所属平台，默认 doudian */
  platform?: string;
  /** 允许执行该店铺任务的浏览器环境（可多个） */
  executionProfiles?: ShopExecutionProfile[];
  /** 抖店：每天每店铺自动成功发布上限；null 不限额，0 暂停自动发布 */
  dailyAutoPublishLimit?: number | null;
}

/** 账号下一台设备里的一个浏览器环境 */
export interface ShopExecutionEnvironment {
  clientId: string | null;
  machineCode: string | null;
  clientLabel: string;
  clientOnline: boolean;
  /** 该设备最后一次心跳时间，用于同日名环境去重排序 */
  lastOnlineAt?: string | null;
  /** 全局唯一键：clientId::profileId（profileId 只在单机内唯一） */
  environmentKey?: string;
  profileId: string;
  profileName: string;
  profileExists: boolean;
  isActiveProfile: boolean;
  instanceRunning: boolean;
  busy: boolean;
  currentTaskId: string | null;
}

export const getShopList = () => {
  return request.get({ url: '/operations/shop' })
}

export const getShopDetail = (id: number) => {
  return request.get({ url: `/operations/shop/${id}` })
}

export const createShop = (data: Partial<Shop>) => {
  return request.post({ url: '/operations/shop', data })
}

export const updateShop = (id: number, data: Partial<Shop>) => {
  return request.patch({ url: `/operations/shop/${id}`, data })
}

export const deleteShop = (id: number) => {
  return request.delete({ url: `/operations/shop/${id}` })
}

export const batchDeleteShop = (ids: number[]) => {
  return request.post({ url: '/operations/shop/batch-delete', data: { ids } })
}

/** 店铺每日自动发布额度概览（发布中心队列页进度条数据源） */
export interface ShopAutoPublishQuotaRow {
  shopId: number
  shopName: string
  /** 北京时间自然日 YYYY-MM-DD */
  day: string
  /** null = 不限额；0 = 暂停自动发布 */
  limit: number | null
  /** 当日已自动发布成功数量 */
  successes: number
  /** 已预占名额、仍在执行中的任务数量 */
  inFlight: number
}

/** 店铺每日自动发布额度概览 */
export const getShopAutoPublishQuota = () => {
  return request.get<ShopAutoPublishQuotaRow[]>({ url: '/operations/shop/auto-publish-quota' })
}

/** 可绑定的执行环境清单（设备 + 浏览器环境） */
export const getShopExecutionEnvironments = (platform = 'doudian') => {
  return request.get<{
    platform: string
    onlineWindowMinutes: number
    clients: any[]
    environments: ShopExecutionEnvironment[]
  }>({ url: '/operations/shop/execution-environments', params: { platform } })
}
