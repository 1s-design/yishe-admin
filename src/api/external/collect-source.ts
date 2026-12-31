import request from '@/config/axios'

export type CollectSourceDriverMode = 'rule' | 'cdp_smart' | 'api_script'
export type CollectSourceStatus = 'active' | 'cooldown' | 'disabled'

export interface CollectSourceDriverConfig {
  urlTemplate?: string
  referer?: string
  headers?: Record<string, string>
  timeoutMs?: number
  delayMs?: number
  pageStart?: number
  maxPagesPerRun?: number
  excludePatterns?: string[]

  // rule
  useCdp?: boolean
  cdpPort?: number
  listSelector?: string
  imageAttr?: string
  detailLinkSelector?: string
  detailImageSelector?: string
  urlReplacePattern?: string
  urlReplaceTarget?: string
  titleSelector?: string

  // cdp_smart
  scrollCount?: number
  scrollDelayMs?: number
  waitSelector?: string
  captureMode?: 'dom' | 'network' | 'both'
  minNaturalWidth?: number
  minNaturalHeight?: number
  includeUrlPatterns?: string[]
  skipUrlPatterns?: string[]

  // api_script
  apiUrlTemplate?: string
  method?: 'GET' | 'POST'
  bodyTemplate?: string
  itemsPath?: string
  imageUrlField?: string
  originUrlField?: string
  titleField?: string
  nextCursorField?: string
  extractScript?: string
}

export interface CollectSourceQueueItem {
  id: string
  value: string
  label?: string
  page: number
  lastOriginUrl?: string | null
  cursor?: string | null
  exhausted?: boolean
  totalCollected?: number
  lastRunAt?: string | null
}

export interface CollectSourceQualityConfig {
  minWidth?: number
  minHeight?: number
  blacklistKeywords?: string[]
  maxItemsPerRun?: number
  dedupEnabled?: boolean
}

export interface CollectSourceCircuitBreakerConfig {
  failureThreshold?: number
  zeroOutputThreshold?: number
  backoffHours?: number[]
}

export interface CollectSourceRunSummary {
  status: 'success' | 'zero_output' | 'failed' | 'skipped_cooldown'
  collectedCount: number
  rejectedCount: number
  duplicateCount: number
  candidateCount: number
  elapsedMs: number
  queueValue?: string
  page?: number
  error?: string
  executedAt: string
}

export interface CollectSourceItem {
  id: string
  userId?: number | null
  name: string
  siteKey: string
  description?: string | null
  driverMode: CollectSourceDriverMode
  config: CollectSourceDriverConfig
  queue: CollectSourceQueueItem[]
  qualityConfig?: CollectSourceQualityConfig | null
  circuitBreakerConfig?: CollectSourceCircuitBreakerConfig | null
  enabled: boolean
  status: CollectSourceStatus
  cooldownUntil?: string | null
  lastRunAt?: string | null
  lastSuccessAt?: string | null
  totalCollected: number
  lastYieldCount: number
  consecutiveFailures: number
  consecutiveZeroCount: number
  tripCount: number
  lastError?: string | null
  lastRunSummary?: CollectSourceRunSummary | null
  createTime?: string
  updateTime?: string
}

export interface CollectSourceStats {
  total: number
  active: number
  cooldown: number
  disabled: number
  totalCollected: number
}

export interface CollectSourceListResponse {
  list: CollectSourceItem[]
  total: number
  stats: CollectSourceStats
}

export interface TestCollectPreviewItem {
  url: string
  originUrl: string
  title: string
  width: number | null
  height: number | null
  fileSize: number | null
  format: string | null
  passedQuality: boolean
  rejectReason: string | null
  ingestStatus?: 'imported' | 'rejected'
  materialId?: string | null
  cosUrl?: string | null
}

export interface TestCollectResponse {
  success: boolean
  dryRun: boolean
  elapsedMs: number
  targetUrl: string
  keyword: string
  page: number
  candidateCount: number
  passedCount?: number
  importedCount?: number
  rejectedCount?: number
  previews: TestCollectPreviewItem[]
}

export interface RunCollectSourcesResponse {
  success: boolean
  totalSources: number
  executedSources: number
  skippedCooldownSources: number
  totalCollected: number
  totalRejected: number
  totalDuplicate: number
  sourceResults: Array<{
    sourceId: string
    name: string
    siteKey: string
    driverMode: CollectSourceDriverMode
    status: 'success' | 'zero_output' | 'failed' | 'skipped_cooldown'
    collectedCount: number
    rejectedCount: number
    duplicateCount: number
    candidateCount: number
    elapsedMs: number
    tripped: boolean
    cooldownUntil: string | null
    queueValue?: string
    page?: number
    error?: string
  }>
  trippedSources: Array<{
    sourceId: string
    name: string
    siteKey: string
    reason: string
    cooldownUntil: string
  }>
  zeroOutputSources: Array<{
    sourceId: string
    name: string
    siteKey: string
    consecutiveZeroCount: number
  }>
  hasAlert: boolean
  summary: string
  reportMarkdown: string
}

export function listCollectSources(params?: {
  keyword?: string
  driverMode?: string
  status?: string
  onlyAvailable?: boolean
}): Promise<CollectSourceListResponse> {
  return request.get({
    url: '/collect-source/list',
    params,
  })
}

export function getCollectSource(id: string): Promise<CollectSourceItem> {
  return request.get({
    url: `/collect-source/${id}`,
  })
}

export function createCollectSource(data: Partial<CollectSourceItem>): Promise<CollectSourceItem> {
  return request.post({
    url: '/collect-source',
    data,
  })
}

export function updateCollectSource(
  id: string,
  data: Partial<CollectSourceItem>,
): Promise<CollectSourceItem> {
  return request.put({
    url: `/collect-source/${id}`,
    data,
  })
}

export function deleteCollectSource(id: string): Promise<{ success: boolean; id: string }> {
  return request.delete({
    url: `/collect-source/${id}`,
  })
}

export function toggleCollectSource(id: string, enabled: boolean): Promise<CollectSourceItem> {
  return request.post({
    url: `/collect-source/${id}/toggle`,
    data: { enabled },
  })
}

export function resetCollectSource(
  id: string,
  data?: { resetCursor?: boolean; clearCooldown?: boolean; queueItemId?: string },
): Promise<CollectSourceItem> {
  return request.post({
    url: `/collect-source/${id}/reset`,
    data: data || {},
  })
}

export function testPreviewCollectSource(data: {
  keyword?: string
  page?: number
  limit?: number
  dryRun?: boolean
  override: {
    name?: string
    siteKey?: string
    driverMode: CollectSourceDriverMode
    config: CollectSourceDriverConfig
    qualityConfig?: CollectSourceQualityConfig
  }
}): Promise<TestCollectResponse> {
  return request.post({
    url: '/collect-source/test-preview',
    data,
    timeout: 90000,
  })
}

export function testCollectSource(
  id: string,
  data?: { keyword?: string; page?: number; limit?: number; dryRun?: boolean },
): Promise<TestCollectResponse> {
  return request.post({
    url: `/collect-source/${id}/test`,
    data: data || {},
    timeout: 90000,
  })
}

export function runSingleCollectSource(
  id: string,
  data?: {
    keyword?: string
    url?: string
    page?: number
    label?: string
    maxItemsPerSource?: number
    force?: boolean
  },
): Promise<RunCollectSourcesResponse> {
  return request.post({
    url: `/collect-source/${id}/run`,
    data: data || {},
    timeout: 180000,
  })
}

export function runBatchCollectSources(data?: {
  collectSourceIds?: string[]
  keyword?: string
  url?: string
  page?: number
  label?: string
  maxItemsPerSource?: number
  force?: boolean
}): Promise<RunCollectSourcesResponse> {
  return request.post({
    url: '/collect-source/run-batch',
    data: data || {},
    timeout: 300000,
  })
}

export interface CollectBookmarkItem {
  id: string
  userId?: number | null
  name: string
  url: string
  description?: string | null
  createTime?: string
  updateTime?: string
}

export function listCollectBookmarks(params?: {
  keyword?: string
}): Promise<{ list: CollectBookmarkItem[]; total: number }> {
  return request.get({
    url: '/collect-source/bookmarks',
    params,
  })
}

export function createCollectBookmark(data: {
  name: string
  url: string
  description?: string
}): Promise<CollectBookmarkItem> {
  return request.post({
    url: '/collect-source/bookmarks',
    data,
  })
}

export function updateCollectBookmark(
  id: string,
  data: { name?: string; url?: string; description?: string },
): Promise<CollectBookmarkItem> {
  return request.put({
    url: `/collect-source/bookmarks/${id}`,
    data,
  })
}

export function deleteCollectBookmark(id: string): Promise<{ success: boolean; id: string }> {
  return request.delete({
    url: `/collect-source/bookmarks/${id}`,
  })
}
