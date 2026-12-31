import { getPublishConfigPageApi } from '@/api/product/publishConfig'
import { stickerPsdSetApi } from '@/api/stickerPsdSet'

export interface PublishBindingRecord {
  id: string
  publishConfigId: string
  publishConfig?: {
    id: string
    name: string
    platform?: string
  }
  status?: string
  taskId?: string
  createTime?: string
  updateTime?: string
  [key: string]: any
}

export type ImageSpecCropMode = 'any_no_crop' | 'croppable_only' | 'non_croppable_only'

export interface ParsedMatchRule {
  label?: string
  isGeneric: boolean
  ratioMode: 'fixed' | 'range' | 'unlimited'
  cutoutMode: 'any' | 'required' | 'forbidden'
  cropMode: ImageSpecCropMode
  targetAspectRatio: number
  aspectRatioMin?: number
  aspectRatioMax?: number
  aspectRatioTolerance: number
  aspectRatioLabel: string
  minRatio: number
  maxRatio: number
  minWidth?: number
  minHeight?: number
}

export interface ParsedPublishConfig {
  id: string
  name: string
  platform: string
  taskType?: string
  isGeneric: boolean
  ratioMode: 'fixed' | 'range' | 'unlimited'
  cutoutMode: 'any' | 'required' | 'forbidden'
  cropMode: ImageSpecCropMode
  targetAspectRatio: number
  aspectRatioMin?: number
  aspectRatioMax?: number
  aspectRatioTolerance: number
  aspectRatioLabel: string
  minRatio: number
  maxRatio: number
  minWidth?: number
  minHeight?: number
  matchRules?: ParsedMatchRule[]
  rawConfig: any
}

export interface MatchedPublishConfigItem {
  id: string
  name: string
  platform: string
  taskType?: string
  ratioMode?: 'fixed' | 'range' | 'unlimited'
  cutoutMode?: 'any' | 'required' | 'forbidden'
  cutoutPassed?: boolean
  cropMode?: ImageSpecCropMode
  cropPassed?: boolean
  matchedRuleIndex?: number
  matchedRuleLabel?: string
  matchRuleCount?: number
  targetAspectRatio: number
  aspectRatioMin?: number
  aspectRatioMax?: number
  tolerance: number
  aspectRatioLabel: string
  minWidth?: number
  minHeight?: number
  ratioDiff: number
  score: number
  matchStatus: 'perfect' | 'qualified' | 'warning' | 'generic' | 'mismatch'
  isMatched: boolean
  mismatchReason?: string
  isPublished: boolean
  bindingRecord?: PublishBindingRecord
  rawConfig: any
}

export interface QuickPublishMatchResult {
  imageWidth: number
  imageHeight: number
  targetRatio: number
  ratioLabel: string
  allConfigs: MatchedPublishConfigItem[]
  unpublishedMatches: MatchedPublishConfigItem[]
  publishedMatches: MatchedPublishConfigItem[]
  otherBindings: PublishBindingRecord[]
  errors: string[]
  isBindingChecking?: boolean
}

/** 5 分钟配置内存缓存 */
const CONFIGS_CACHE_TTL = 5 * 60 * 1000
let parsedConfigsCache: ParsedPublishConfig[] | null = null
let cachedConfigsAt = 0
let configsLoadPromise: Promise<ParsedPublishConfig[]> | null = null

/** 30 秒绑定记录内存缓存 */
const BINDINGS_CACHE_TTL = 30 * 1000
const bindingsCache = new Map<string, { at: number; data: PublishBindingRecord[] }>()
const bindingLoadPromises = new Map<string, Promise<PublishBindingRecord[]>>()

/** 尺寸找配置结果记忆化缓存（以尺寸与宽高比为 key，0ms 极速复用） */
const dimensionMatchMemo = new Map<string, MatchedPublishConfigItem[]>()

export function invalidatePublishBindingsCache(stickerId?: string) {
  if (stickerId) {
    bindingsCache.delete(String(stickerId))
    bindingLoadPromises.delete(String(stickerId))
  } else {
    bindingsCache.clear()
    bindingLoadPromises.clear()
  }
}

export function invalidatePublishConfigsCache() {
  parsedConfigsCache = null
  cachedConfigsAt = 0
  configsLoadPromise = null
  dimensionMatchMemo.clear()
}

/** 安全 JSON 解析 */
function safeJsonParse(val: string): any {
  try {
    return JSON.parse(val)
  } catch {
    return null
  }
}

/** 解析单条匹配方案 */
function parseSingleMatchRule(rawSpec: any, fallbackMinWidth?: number, fallbackMinHeight?: number): ParsedMatchRule {
  const rawRatio = rawSpec?.aspectRatio
  const targetRatio =
    rawRatio !== undefined && rawRatio !== null && !isNaN(Number(rawRatio)) && Number(rawRatio) > 0
      ? Number(Number(rawRatio).toFixed(4))
      : 0

  const rawMin = rawSpec?.aspectRatioMin
  const rawMax = rawSpec?.aspectRatioMax
  const parsedMin =
    rawMin !== undefined && rawMin !== null && !isNaN(Number(rawMin)) && Number(rawMin) > 0
      ? Number(Number(rawMin).toFixed(4))
      : 0
  const parsedMax =
    rawMax !== undefined && rawMax !== null && !isNaN(Number(rawMax)) && Number(rawMax) > 0
      ? Number(Number(rawMax).toFixed(4))
      : 0
  const hasRange = parsedMin > 0 && parsedMax > 0
  const low = hasRange ? Math.min(parsedMin, parsedMax) : 0
  const high = hasRange ? Math.max(parsedMin, parsedMax) : 0

  const ratioMode: 'fixed' | 'range' | 'unlimited' =
    rawSpec?.ratioMode === 'unlimited'
      ? 'unlimited'
      : (rawSpec?.ratioMode === 'range' && hasRange) || (targetRatio <= 0 && hasRange)
        ? 'range'
        : targetRatio > 0
          ? 'fixed'
          : 'unlimited'
  const isGeneric = ratioMode === 'unlimited'

  const rawTolerance = rawSpec?.aspectRatioTolerance
  const tolerance =
    rawTolerance !== undefined && rawTolerance !== null && !isNaN(Number(rawTolerance))
      ? Math.max(0, Number(rawTolerance))
      : ratioMode === 'range'
        ? 0
        : 0.08

  const minWidthRaw = rawSpec?.minResolution?.minWidth ?? rawSpec?.minWidth
  const minHeightRaw = rawSpec?.minResolution?.minHeight ?? rawSpec?.minHeight
  const minWidth =
    minWidthRaw !== undefined && !isNaN(Number(minWidthRaw)) && Number(minWidthRaw) > 0
      ? Number(minWidthRaw)
      : fallbackMinWidth
  const minHeight =
    minHeightRaw !== undefined && !isNaN(Number(minHeightRaw)) && Number(minHeightRaw) > 0
      ? Number(minHeightRaw)
      : fallbackMinHeight

  const userLabel = rawSpec?.aspectRatioLabel?.trim()
  const derivedLabel = targetRatio > 0 ? getFriendlyRatioLabel(targetRatio) : ''
  const aspectRatioLabel =
    userLabel ||
    (ratioMode === 'range' ? `${low}~${high}` : derivedLabel || (targetRatio > 0 ? `${targetRatio}:1` : '通用'))

  const cutoutMode: 'any' | 'required' | 'forbidden' =
    rawSpec?.cutoutMode === 'required' || rawSpec?.cutoutMode === 'forbidden'
      ? rawSpec.cutoutMode
      : 'any'

  const cropMode: ImageSpecCropMode =
    rawSpec?.cropMode === 'any_no_crop' ||
    rawSpec?.cropMode === 'non_croppable_only' ||
    rawSpec?.cropMode === 'croppable_only'
      ? rawSpec.cropMode
      : 'croppable_only'

  const minRatio =
    ratioMode === 'range'
      ? low * (1 - tolerance)
      : ratioMode === 'fixed' && targetRatio > 0
        ? targetRatio * (1 - tolerance)
        : 0
  const maxRatio =
    ratioMode === 'range'
      ? high * (1 + tolerance)
      : ratioMode === 'fixed' && targetRatio > 0
        ? targetRatio * (1 + tolerance)
        : 0

  return {
    label: typeof rawSpec?.label === 'string' && rawSpec.label.trim() ? rawSpec.label.trim() : undefined,
    isGeneric,
    ratioMode,
    cutoutMode,
    cropMode,
    targetAspectRatio: ratioMode === 'fixed' ? targetRatio : 0,
    aspectRatioMin: ratioMode === 'range' ? low : undefined,
    aspectRatioMax: ratioMode === 'range' ? high : undefined,
    aspectRatioTolerance: tolerance,
    aspectRatioLabel,
    minRatio,
    maxRatio,
    minWidth,
    minHeight
  }
}

/** 解析单个发布配置，提取 imageSpecConfig 规则并预热计算比率区间（支持 matchRules 多套方案） */
export function parsePublishConfig(item: any): ParsedPublishConfig {
  let cfgRaw: any = item?.configData !== undefined ? item.configData : item?.config
  if (typeof cfgRaw === 'string') {
    cfgRaw = safeJsonParse(cfgRaw) || {}
  } else if (!cfgRaw || typeof cfgRaw !== 'object') {
    cfgRaw = {}
  }

  const imageSpec = cfgRaw?.imageSpecConfig || item?.imageSpecConfig || {}

  const topMinWidthRaw = imageSpec?.minResolution?.minWidth ?? imageSpec?.minWidth
  const topMinHeightRaw = imageSpec?.minResolution?.minHeight ?? imageSpec?.minHeight
  const topMinWidth =
    topMinWidthRaw !== undefined && !isNaN(Number(topMinWidthRaw)) && Number(topMinWidthRaw) > 0
      ? Number(topMinWidthRaw)
      : undefined
  const topMinHeight =
    topMinHeightRaw !== undefined && !isNaN(Number(topMinHeightRaw)) && Number(topMinHeightRaw) > 0
      ? Number(topMinHeightRaw)
      : undefined

  const parsedTop = parseSingleMatchRule(imageSpec, topMinWidth, topMinHeight)
  const parsedRules: ParsedMatchRule[] =
    Array.isArray(imageSpec?.matchRules) && imageSpec.matchRules.length > 0
      ? imageSpec.matchRules.map((r: any) => parseSingleMatchRule(r, topMinWidth, topMinHeight))
      : []

  const primary = parsedRules.length > 0 ? parsedRules[0] : parsedTop

  return {
    id: String(item.id),
    name: item.name || `配置 #${item.id}`,
    platform: item.platform || '',
    taskType: item.taskType,
    isGeneric: primary.isGeneric,
    ratioMode: primary.ratioMode,
    cutoutMode: primary.cutoutMode,
    cropMode: primary.cropMode,
    targetAspectRatio: primary.targetAspectRatio,
    aspectRatioMin: primary.aspectRatioMin,
    aspectRatioMax: primary.aspectRatioMax,
    aspectRatioTolerance: primary.aspectRatioTolerance,
    aspectRatioLabel: primary.aspectRatioLabel,
    minRatio: primary.minRatio,
    maxRatio: primary.maxRatio,
    minWidth: primary.minWidth,
    minHeight: primary.minHeight,
    matchRules: parsedRules.length > 0 ? parsedRules : undefined,
    rawConfig: item
  }
}

/** 获取启用的发布配置列表（带内存缓存与并发去重） */
export async function getCachedActivePublishConfigs(): Promise<ParsedPublishConfig[]> {
  if (parsedConfigsCache && Date.now() - cachedConfigsAt < CONFIGS_CACHE_TTL) {
    return parsedConfigsCache
  }

  if (configsLoadPromise) {
    return configsLoadPromise
  }

  configsLoadPromise = (async () => {
    try {
      const res: any = await getPublishConfigPageApi({
        pageNo: 1,
        pageSize: 300,
        isActive: true
      })

      let list: any[] = []
      if (Array.isArray(res)) list = res
      else if (Array.isArray(res?.data)) list = res.data
      else if (Array.isArray(res?.list)) list = res.list
      else if (Array.isArray(res?.data?.list)) list = res.data.list

      const parsed = list
        .filter((item: any) => item?.isActive === true || item?.isActive === 1 || String(item?.isActive) === 'true')
        .map(parsePublishConfig)

      parsedConfigsCache = parsed
      cachedConfigsAt = Date.now()
      dimensionMatchMemo.clear()
      return parsed
    } catch (err) {
      console.warn('加载发布配置列表失败:', err)
      return parsedConfigsCache || []
    } finally {
      configsLoadPromise = null
    }
  })()

  return configsLoadPromise
}

/** 预热加载发布配置列表（无阻塞后台执行） */
export function preloadPublishConfigs(): void {
  getCachedActivePublishConfigs().catch(() => {})
}

if (typeof window !== 'undefined') {
  if (typeof (window as any).requestIdleCallback === 'function') {
    ;(window as any).requestIdleCallback(() => preloadPublishConfigs(), { timeout: 1500 })
  } else {
    setTimeout(preloadPublishConfigs, 100)
  }
}

/** 智能推导比例简写（如 3:4、1:1、16:9） */
export function getFriendlyRatioLabel(ratio: number): string {
  if (!ratio || isNaN(ratio)) return '未知比例'
  const knownRatios = [
    { label: '1:1 正方', val: 1.0 },
    { label: '3:4 竖版', val: 0.75 },
    { label: '4:3 横版', val: 4 / 3 },
    { label: '9:16 长竖版', val: 9 / 16 },
    { label: '16:9 宽横屏', val: 16 / 9 },
    { label: '2:3 经典竖版', val: 2 / 3 },
    { label: '3:2 经典横版', val: 3 / 2 },
    { label: '1:2 细长图', val: 0.5 },
    { label: '2:1 细长横图', val: 2.0 },
  ]
  for (const item of knownRatios) {
    if (Math.abs(ratio - item.val) / item.val <= 0.035) {
      return item.label
    }
  }
  return ratio > 1 ? `${ratio.toFixed(2)}:1 横图` : `1:${(1 / ratio).toFixed(2)} 竖图`
}

/** 从行对象中极速抽取尺寸和宽高比 */
export function extractDimensions(row: any): { width: number; height: number; targetRatio: number; ratioLabel: string } {
  const width = Number(row?.width || row?.resolutionWidth || row?.originWidth || 0)
  const height = Number(row?.height || row?.resolutionHeight || row?.originHeight || 0)
  let targetRatio = 0

  if (row?.aspectRatio && !isNaN(Number(row.aspectRatio)) && Number(row.aspectRatio) > 0) {
    targetRatio = Number(Number(row.aspectRatio).toFixed(4))
  } else if (width > 0 && height > 0) {
    targetRatio = Number((width / height).toFixed(4))
  }

  const ratioLabel = getFriendlyRatioLabel(targetRatio)
  return { width, height, targetRatio, ratioLabel }
}

/**
 * ⚡【核心极速匹配与全量排序算法】
 * 查出所有启用的发布配置（包含匹配的和不匹配的），
 * 从最匹配的向下排序，同时标明匹配状态与不匹配原因。
 */
const RULE_STATUS_WEIGHT: Record<string, number> = {
  perfect: 4,
  qualified: 3,
  generic: 2,
  warning: 1,
  mismatch: 0
}

function evaluateSingleRuleForConfig(
  cfg: ParsedPublishConfig,
  rule: ParsedMatchRule,
  ruleIndex: number,
  width: number,
  height: number,
  targetRatio: number,
  isCutout: boolean | undefined,
  effectiveCanCrop: boolean
): MatchedPublishConfigItem {
  const cutoutPassed =
    rule.cutoutMode === 'required'
      ? isCutout === true
      : rule.cutoutMode === 'forbidden'
        ? isCutout === false
        : true
  const cutoutMismatchReason = !cutoutPassed
    ? rule.cutoutMode === 'required'
      ? '需要抠图素材'
      : '需要非抠图素材'
    : ''

  let cropPassed = true
  let cropMismatchReason = ''
  if (rule.cropMode === 'croppable_only') {
    cropPassed = effectiveCanCrop
    if (!cropPassed) cropMismatchReason = '需要可裁剪素材'
  } else if (rule.cropMode === 'non_croppable_only') {
    cropPassed = !effectiveCanCrop
    if (!cropPassed) cropMismatchReason = '仅限不可裁剪素材'
  }

  if (rule.isGeneric) {
    const widthPassed = rule.minWidth !== undefined && width > 0 ? width >= rule.minWidth : true
    const heightPassed = rule.minHeight !== undefined && height > 0 ? height >= rule.minHeight : true
    const resolutionPassed = widthPassed && heightPassed

    let matchStatus: 'perfect' | 'qualified' | 'warning' | 'generic' | 'mismatch' = 'generic'
    let isMatched = true
    let mismatchReason = ''
    let score = 75

    if (!cutoutPassed || !cropPassed) {
      matchStatus = 'mismatch'
      isMatched = false
      mismatchReason = [cutoutMismatchReason, cropMismatchReason].filter(Boolean).join(' · ')
      score = 35
    } else if (!resolutionPassed) {
      matchStatus = 'warning'
      isMatched = true
      mismatchReason = `尺寸偏小 (最小 ${rule.minWidth || 0}×${rule.minHeight || 0})`
      score = 50
    } else if (rule.cutoutMode !== 'any' || rule.cropMode !== 'any_no_crop') {
      score = 80
    }

    return {
      id: cfg.id,
      name: cfg.name,
      platform: cfg.platform,
      taskType: cfg.taskType,
      ratioMode: rule.ratioMode,
      cutoutMode: rule.cutoutMode,
      cutoutPassed,
      cropMode: rule.cropMode,
      cropPassed,
      matchedRuleIndex: ruleIndex,
      matchedRuleLabel: rule.label,
      targetAspectRatio: 0,
      tolerance: 0,
      aspectRatioLabel: rule.aspectRatioLabel || '尺寸不限',
      minWidth: rule.minWidth,
      minHeight: rule.minHeight,
      ratioDiff: 0,
      score,
      matchStatus,
      isMatched,
      mismatchReason,
      isPublished: false,
      rawConfig: cfg.rawConfig
    }
  }

  let ratioDiff = 1
  let ratioPassed = false

  if (rule.ratioMode === 'range' && rule.aspectRatioMin && rule.aspectRatioMax) {
    if (targetRatio > 0) {
      const coreMin = rule.aspectRatioMin
      const coreMax = rule.aspectRatioMax
      if (targetRatio >= coreMin - 0.0001 && targetRatio <= coreMax + 0.0001) {
        ratioDiff = 0
        ratioPassed = true
      } else if (targetRatio < coreMin) {
        ratioDiff = (coreMin - targetRatio) / coreMin
        ratioPassed = targetRatio >= coreMin * (1 - rule.aspectRatioTolerance - 0.0001)
      } else {
        ratioDiff = (targetRatio - coreMax) / coreMax
        ratioPassed = targetRatio <= coreMax * (1 + rule.aspectRatioTolerance + 0.0001)
      }
    }
  } else if (targetRatio > 0 && rule.targetAspectRatio > 0) {
    const minR = Math.min(targetRatio, rule.targetAspectRatio)
    const maxR = Math.max(targetRatio, rule.targetAspectRatio)
    ratioDiff = maxR > 0 ? (maxR - minR) / maxR : 1

    const minAllowed = rule.targetAspectRatio * (1 - rule.aspectRatioTolerance - 0.0001)
    const maxAllowed = rule.targetAspectRatio * (1 + rule.aspectRatioTolerance + 0.0001)
    ratioPassed = targetRatio >= minAllowed && targetRatio <= maxAllowed
  }

  const widthPassed = rule.minWidth !== undefined && width > 0 ? width >= rule.minWidth : true
  const heightPassed = rule.minHeight !== undefined && height > 0 ? height >= rule.minHeight : true
  const resolutionPassed = widthPassed && heightPassed

  let matchStatus: 'perfect' | 'qualified' | 'warning' | 'generic' | 'mismatch' = 'qualified'
  let isMatched = false
  let mismatchReason = ''

  if (!cutoutPassed || !cropPassed) {
    matchStatus = 'mismatch'
    isMatched = false
    const reasons = [cutoutMismatchReason, cropMismatchReason].filter(Boolean)
    if (!ratioPassed) {
      reasons.push(`比例不符 (偏差 ${Math.round(ratioDiff * 100)}%)`)
    }
    mismatchReason = reasons.join(' · ')
  } else if (!ratioPassed) {
    matchStatus = 'mismatch'
    isMatched = false
    const diffPct = Math.round(ratioDiff * 100)
    mismatchReason = `比例不符 (偏差 ${diffPct}% · 需 ${rule.aspectRatioLabel})`
  } else if (!resolutionPassed) {
    matchStatus = 'warning'
    isMatched = true
    mismatchReason = `尺寸偏小 (最小 ${rule.minWidth || 0}×${rule.minHeight || 0})`
  } else if (rule.ratioMode === 'range' ? ratioDiff === 0 : ratioDiff <= 0.02) {
    matchStatus = 'perfect'
    isMatched = true
  } else {
    matchStatus = 'qualified'
    isMatched = true
  }

  let score = 0
  if (isMatched) {
    score = Math.max(50, Math.round((1 - ratioDiff) * 100))
    if (!resolutionPassed) score = Math.max(40, score - 20)
  } else {
    score = Math.max(0, Math.round((1 - ratioDiff) * (cutoutPassed && cropPassed ? 49 : 30)))
  }

  return {
    id: cfg.id,
    name: cfg.name,
    platform: cfg.platform,
    taskType: cfg.taskType,
    ratioMode: rule.ratioMode,
    cutoutMode: rule.cutoutMode,
    cutoutPassed,
    cropMode: rule.cropMode,
    cropPassed,
    matchedRuleIndex: ruleIndex,
    matchedRuleLabel: rule.label,
    targetAspectRatio: rule.targetAspectRatio,
    aspectRatioMin: rule.aspectRatioMin,
    aspectRatioMax: rule.aspectRatioMax,
    tolerance: rule.aspectRatioTolerance,
    aspectRatioLabel: rule.aspectRatioLabel,
    minWidth: rule.minWidth,
    minHeight: rule.minHeight,
    ratioDiff,
    score,
    matchStatus,
    isMatched,
    mismatchReason,
    isPublished: false,
    rawConfig: cfg.rawConfig
  }
}

export function findMatchingConfigsSync(
  width: number,
  height: number,
  targetRatio: number,
  configs: ParsedPublishConfig[] = parsedConfigsCache || [],
  isCutout?: boolean,
  canCrop?: boolean
): MatchedPublishConfigItem[] {
  if (!configs.length) return []

  const effectiveCanCrop = canCrop === false ? false : true
  const cutoutKey = isCutout === undefined ? 'u' : isCutout ? '1' : '0'
  const canCropKey = effectiveCanCrop ? '1' : '0'
  const memoKey = `${Math.round(targetRatio * 1000)}_${width}_${height}_${cutoutKey}_${canCropKey}_${configs.length}`
  const cachedResult = dimensionMatchMemo.get(memoKey)
  if (cachedResult) {
    return cachedResult
  }

  const list: MatchedPublishConfigItem[] = []

  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[i]
    const rules = cfg.matchRules && cfg.matchRules.length > 0 ? cfg.matchRules : [cfg]

    if (rules.length === 1) {
      const single = evaluateSingleRuleForConfig(cfg, rules[0], 0, width, height, targetRatio, isCutout, effectiveCanCrop)
      list.push(single)
      continue
    }

    const results = rules.map((rule, rIdx) =>
      evaluateSingleRuleForConfig(cfg, rule, rIdx, width, height, targetRatio, isCutout, effectiveCanCrop)
    )

    results.sort((a, b) => {
      if (a.isMatched !== b.isMatched) return a.isMatched ? -1 : 1
      const wa = RULE_STATUS_WEIGHT[a.matchStatus] || 0
      const wb = RULE_STATUS_WEIGHT[b.matchStatus] || 0
      if (wb !== wa) return wb - wa
      if (b.score !== a.score) return b.score - a.score
      return a.ratioDiff - b.ratioDiff
    })

    const best = results[0]
    list.push({
      ...best,
      matchRuleCount: rules.length,
      mismatchReason: best.isMatched
        ? best.mismatchReason
        : `未命中 ${rules.length} 套方案 (${best.mismatchReason || '条件不符'})`
    })
  }

  list.sort((a, b) => {
    if (a.isMatched !== b.isMatched) {
      return a.isMatched ? -1 : 1
    }
    if (a.isMatched && b.isMatched) {
      const wA = RULE_STATUS_WEIGHT[a.matchStatus] || 0
      const wB = RULE_STATUS_WEIGHT[b.matchStatus] || 0
      if (wB !== wA) return wB - wA
      return b.score - a.score
    }
    if (b.score !== a.score) {
      return b.score - a.score
    }
    return a.ratioDiff - b.ratioDiff
  })

  if (dimensionMatchMemo.size > 200) {
    dimensionMatchMemo.clear()
  }
  dimensionMatchMemo.set(memoKey, list)

  return list
}

/** 加载素材历史发布绑定记录（带并发去重与 30s 缓存） */
export async function getCachedPublishBindings(stickerId: string): Promise<PublishBindingRecord[]> {
  const key = String(stickerId || '')
  if (!key) return []

  const hit = bindingsCache.get(key)
  if (hit && Date.now() - hit.at < BINDINGS_CACHE_TTL) {
    return hit.data
  }

  const pending = bindingLoadPromises.get(key)
  if (pending) {
    return pending
  }

  const promise = (async () => {
    try {
      const res: any = await stickerPsdSetApi.getPublishUsageRecords({ stickerId: key })
      const list: any[] = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : Array.isArray(res?.list) ? res.list : []
      const records = list.map((item: any) => ({
        ...item,
        id: String(item.id || ''),
        publishConfigId: String(item.publishConfigId || item.publishConfig?.id || '')
      }))
      bindingsCache.set(key, { at: Date.now(), data: records })
      return records
    } catch (err) {
      console.warn('加载素材发布绑定失败:', err)
      return []
    } finally {
      bindingLoadPromises.delete(key)
    }
  })()

  bindingLoadPromises.set(key, promise)
  return promise
}

/** 预热素材绑定记录 */
export function preloadMaterialBindings(stickerId: string): void {
  if (stickerId) {
    getCachedPublishBindings(stickerId).catch(() => {})
  }
}

/**
 * 评估素材的所有发布配置：
 * 查出全部配置，按最匹配向下排序，区分未发布与已发布。
 */
export async function evaluatePublishConfigsForSticker(row: any, useFastSyncOnly = false): Promise<QuickPublishMatchResult> {
  const stickerId = String(row?.id || '')
  const { width, height, targetRatio, ratioLabel } = extractDimensions(row)

  const [allConfigs, bindings] = await Promise.all([
    getCachedActivePublishConfigs(),
    !useFastSyncOnly && stickerId ? getCachedPublishBindings(stickerId) : Promise.resolve([])
  ])

  const isCutout =
    row?.isCutout === undefined || row?.isCutout === null
      ? undefined
      : row.isCutout === true || row.isCutout === 1 || String(row.isCutout) === 'true' || String(row.isCutout) === '1'

  const canCrop =
    row?.canCrop === false || row?.canCrop === 0 || String(row?.canCrop) === 'false' || String(row?.canCrop) === '0'
      ? false
      : true

  // 执行全量匹配与降序排序
  const evaluatedConfigs = findMatchingConfigsSync(width, height, targetRatio, allConfigs, isCutout, canCrop)

  const boundMap = new Map<string, PublishBindingRecord>()
  bindings.forEach((b) => {
    if (b.publishConfigId) {
      boundMap.set(String(b.publishConfigId), b)
    }
  })

  const fullConfigs: MatchedPublishConfigItem[] = []
  const unpublishedMatches: MatchedPublishConfigItem[] = []
  const publishedMatches: MatchedPublishConfigItem[] = []

  evaluatedConfigs.forEach((item) => {
    const isPublished = boundMap.has(item.id)
    const enrichedItem: MatchedPublishConfigItem = {
      ...item,
      isPublished,
      bindingRecord: boundMap.get(item.id)
    }

    fullConfigs.push(enrichedItem)

    if (isPublished) {
      publishedMatches.push(enrichedItem)
    } else if (item.isMatched) {
      unpublishedMatches.push(enrichedItem)
    }
  })

  // 找出现有绑定中不属于常规配置列表的其余历史记录
  const knownConfigIds = new Set(evaluatedConfigs.map((m) => m.id))
  const otherBindings = bindings.filter((b) => !knownConfigIds.has(String(b.publishConfigId)))

  return {
    imageWidth: width,
    imageHeight: height,
    targetRatio,
    ratioLabel,
    allConfigs: fullConfigs,
    unpublishedMatches,
    publishedMatches,
    otherBindings,
    errors: []
  }
}

export type RatioKind = 'square' | 'portrait' | 'landscape' | 'generic'

/**
 * 判断比例类型：
 * - square: 正方形（1:1，天蓝色）
 * - portrait: 纵向竖版（3:4、9:16、2:3 等，紫罗兰色）
 * - landscape: 横向横版（4:3、16:9、2:1 等，青碧色）
 * - generic: 通用/不限比例（暖琥珀色）
 */
export function getRatioBadgeKind(itemOrRatio: any): RatioKind {
  let ratio = 0
  let label = ''

  if (typeof itemOrRatio === 'number') {
    ratio = itemOrRatio
  } else if (itemOrRatio && typeof itemOrRatio === 'object') {
    if (itemOrRatio.ratioMode === 'range') {
      const minR = Number(itemOrRatio.aspectRatioMin || 0)
      const maxR = Number(itemOrRatio.aspectRatioMax || 0)
      if (minR > 0 && maxR > 0) {
        if (minR > 1.04) return 'landscape'
        if (maxR < 0.96) return 'portrait'
        return 'generic'
      }
    }
    ratio = Number(
      itemOrRatio.targetAspectRatio ??
      itemOrRatio.targetRatio ??
      itemOrRatio.aspectRatio ??
      itemOrRatio.ratio ??
      0
    )
    label = String(
      itemOrRatio.aspectRatioLabel ??
      itemOrRatio.ratioLabel ??
      itemOrRatio.label ??
      ''
    ).trim()
  }

  if (label.includes('通用') || label.includes('不限') || label.includes('自由') || (ratio <= 0 && !label)) {
    return 'generic'
  }
  if (Math.abs(ratio - 1) <= 0.04 || label.includes('1:1') || label.includes('正方') || label.includes('方版')) {
    return 'square'
  }
  if (ratio > 1.04 || label.includes('横') || label.includes('宽')) {
    return 'landscape'
  }
  return 'portrait'
}

