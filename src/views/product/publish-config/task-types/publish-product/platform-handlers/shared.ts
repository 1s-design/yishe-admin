export function normalizeHttpUrlList(input: unknown): string[] {
  const values = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/\r?\n/)
      : []

  // 保留 urlA|urlB 随机语法，仅过滤掉无效行
  return Array.from(
    new Set(
      values
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .filter((item) => {
          // 支持 urlA|urlB 格式：只要其中至少一个片段是有效 URL 即可
          const parts = item.split('|').map((s) => s.trim()).filter(Boolean)
          return parts.some((p) => /^https?:\/\//i.test(p))
        })
    )
  )
}

export function normalizePsdImageIndexes(input: unknown): string {
  if (Array.isArray(input)) {
    return input.map((item) => String(item || '').trim()).filter(Boolean).join(',')
  }

  return String(input || '')
    .trim()
    .replace(/，/g, ',')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/：/g, ':')
    .replace(/\s+/g, '')
}

export function splitPsdImageIndexSegments(normalized: string): string[] | null {
  if (!normalized) {
    return []
  }

  const segments: string[] = []
  let current = ''
  let depth = 0

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i]
    if (ch === '(') {
      depth += 1
      current += ch
    } else if (ch === ')') {
      depth -= 1
      if (depth < 0) {
        return null
      }
      current += ch
    } else if (ch === ',' && depth === 0) {
      if (!current) {
        return null
      }
      segments.push(current)
      current = ''
    } else {
      current += ch
    }
  }

  if (depth !== 0 || !current) {
    return null
  }
  segments.push(current)
  return segments
}

export function expandPsdImageIndexPool(poolRaw: string): number[] | null {
  const tokens = poolRaw.split(',')
  if (!tokens.length) {
    return null
  }

  const pool: number[] = []
  for (const token of tokens) {
    if (!token) {
      return null
    }
    if (/^\d+$/.test(token)) {
      const value = Number(token)
      if (value <= 0) {
        return null
      }
      pool.push(value)
      continue
    }
    const rangeMatch = token.match(/^(\d+)-(\d+)$/)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      if (start <= 0 || end < start || end - start > 100) {
        return null
      }
      for (let idx = start; idx <= end; idx += 1) {
        pool.push(idx)
      }
      continue
    }
    return null
  }

  return pool.length > 0 ? pool : null
}

export function parseShufflePsdImageSegment(
  raw: string
): { poolRaw: string; pool: number[]; count: number | null } | null {
  const parts = raw.split(':')
  if (parts.length !== 1 && parts.length !== 2) {
    return null
  }

  const poolRaw = parts[0]
  const pool = expandPsdImageIndexPool(poolRaw)
  if (!pool || pool.length === 0) {
    return null
  }
  const uniquePool = Array.from(new Set(pool))

  if (parts.length === 1) {
    return { poolRaw, pool: uniquePool, count: null }
  }

  const countRaw = parts[1]
  if (!/^\d+$/.test(countRaw)) {
    return null
  }
  const count = Number(countRaw)
  if (count < 1 || count > uniquePool.length) {
    return null
  }

  return { poolRaw, pool: uniquePool, count }
}

/** 将有序或无序正整数列表压缩为紧凑表达式，例如 [1,2,3] -> "1-3"，[1,3,5] -> "1,3,5" */
export function compactPsdImageIndexNumbers(numbers: number[]): string {
  const uniqueSorted = Array.from(
    new Set(numbers.filter((n) => Number.isInteger(n) && n > 0))
  ).sort((a, b) => a - b)

  if (!uniqueSorted.length) return ''

  const parts: string[] = []
  let start = uniqueSorted[0]
  let prev = uniqueSorted[0]

  for (let i = 1; i <= uniqueSorted.length; i += 1) {
    const curr = uniqueSorted[i]
    if (curr === prev + 1) {
      prev = curr
      continue
    }
    if (prev - start >= 2) {
      parts.push(`${start}-${prev}`)
    } else if (prev === start + 1) {
      parts.push(`${start},${prev}`)
    } else {
      parts.push(`${start}`)
    }
    start = curr
    prev = curr
  }

  return parts.join(',')
}

export type ParsedPsdImageIndexSegment = {
  raw: string
  type: 'single' | 'range' | 'random' | 'shuffle'
  label: string
  pool: number[]
  count?: number
}

export function inspectPsdImageIndexSegments(input: unknown): ParsedPsdImageIndexSegment[] {
  const normalized = normalizePsdImageIndexes(input)
  const segments = splitPsdImageIndexSegments(normalized)
  if (!segments) return []

  const items: ParsedPsdImageIndexSegment[] = []
  for (const segment of segments) {
    if (/^\d+$/.test(segment)) {
      const idx = Number(segment)
      if (idx > 0) {
        items.push({ raw: segment, type: 'single', label: `固定 第${idx}张`, pool: [idx] })
      }
      continue
    }

    const rangeMatch = segment.match(/^(\d+)-(\d+)$/)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      if (start > 0 && end >= start && end - start <= 100) {
        const pool: number[] = []
        for (let i = start; i <= end; i += 1) pool.push(i)
        items.push({ raw: segment, type: 'range', label: `按序 第${start}~${end}张`, pool })
      }
      continue
    }

    const randomMatch = segment.match(/^random\(([^()]+)\)$/i)
    if (randomMatch) {
      const pool = expandPsdImageIndexPool(randomMatch[1])
      if (pool && pool.length > 0) {
        items.push({
          raw: segment,
          type: 'random',
          label: `随机抽1张 (${randomMatch[1]})`,
          pool,
        })
      }
      continue
    }

    const shuffleMatch = segment.match(/^shuffle\(([^()]+)\)$/i)
    if (shuffleMatch) {
      const parsed = parseShufflePsdImageSegment(shuffleMatch[1])
      if (parsed) {
        items.push({
          raw: segment,
          type: 'shuffle',
          label:
            parsed.count !== null
              ? `随机取${parsed.count}张 (${parsed.poolRaw})`
              : `随机打乱 (${parsed.poolRaw})`,
          pool: parsed.pool,
          ...(parsed.count !== null ? { count: parsed.count } : {}),
        })
      }
    }
  }

  return items
}

export function validatePsdImageIndexes(input: unknown): boolean {
  const normalized = normalizePsdImageIndexes(input)
  if (!normalized) {
    return true
  }

  const segments = splitPsdImageIndexSegments(normalized)
  if (!segments || segments.length === 0) {
    return false
  }

  return segments.every((segment) => {
    if (/^\d+$/.test(segment)) {
      return Number(segment) > 0
    }

    const rangeMatch = segment.match(/^(\d+)-(\d+)$/)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      return start > 0 && end >= start && end - start <= 100
    }

    const randomMatch = segment.match(/^random\(([^()]+)\)$/i)
    if (randomMatch) {
      return expandPsdImageIndexPool(randomMatch[1]) !== null
    }

    const shuffleMatch = segment.match(/^shuffle\(([^()]+)\)$/i)
    if (shuffleMatch) {
      return parseShufflePsdImageSegment(shuffleMatch[1]) !== null
    }

    return false
  })
}

export function parsePsdImageIndexes(input: unknown): number[] {
  const normalized = normalizePsdImageIndexes(input)
  if (!normalized) {
    return []
  }

  const segments = splitPsdImageIndexSegments(normalized)
  if (!segments) {
    return []
  }

  const indexes: number[] = []
  segments.forEach((segment) => {
    if (/^\d+$/.test(segment)) {
      const index = Number(segment)
      if (index > 0) {
        indexes.push(index)
      }
      return
    }

    const rangeMatch = segment.match(/^(\d+)-(\d+)$/)
    if (rangeMatch) {
      const start = Number(rangeMatch[1])
      const end = Number(rangeMatch[2])
      if (start <= 0 || end < start || end - start > 100) {
        return
      }
      for (let index = start; index <= end; index += 1) {
        indexes.push(index)
      }
      return
    }

    const randomMatch = segment.match(/^random\(([^()]+)\)$/i)
    if (randomMatch) {
      const pool = expandPsdImageIndexPool(randomMatch[1])
      if (pool && pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)]
        indexes.push(picked)
      }
      return
    }

    const shuffleMatch = segment.match(/^shuffle\(([^()]+)\)$/i)
    if (shuffleMatch) {
      const parsed = parseShufflePsdImageSegment(shuffleMatch[1])
      if (parsed) {
        const uniquePool = [...parsed.pool]
        for (let i = uniquePool.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[uniquePool[i], uniquePool[j]] = [uniquePool[j], uniquePool[i]]
        }
        indexes.push(
          ...(parsed.count !== null ? uniquePool.slice(0, parsed.count) : uniquePool)
        )
      }
    }
  })

  return indexes
}

export function normalizeIndexList(input: unknown): string {
  if (Array.isArray(input)) {
    return input.map((item) => String(item || '').trim()).filter(Boolean).join(',')
  }

  return String(input || '')
    .trim()
    .replace(/，/g, ',')
    .replace(/\s+/g, '')
}

export function validatePositiveIndexList(input: unknown): boolean {
  const normalized = normalizeIndexList(input)
  if (!normalized) {
    return true
  }

  return normalized
    .split(',')
    .filter(Boolean)
    .every((segment) => /^\d+$/.test(segment) && Number(segment) > 0)
}

export function normalizeVendorProductMappings(input: unknown): Array<{
  vendorProductId?: number
  code: string
  name: string
  model: string
  sort: number
}> {
  if (!Array.isArray(input)) return []
  return input
    .map((item: any, index: number) => ({
      vendorProductId: item?.vendorProductId ? Number(item.vendorProductId) : undefined,
      code: String(item?.code || '').trim(),
      name: String(item?.name || '').trim(),
      model: String(item?.model || '').trim(),
      sort: Number(item?.sort) || index + 1,
    }))
    .filter((item) => item.vendorProductId !== undefined || item.code)
}

export function normalizeTemuCategoryPath(input: unknown): string[] {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(
        input
          .map((item) => String(item || '').trim())
          .filter(Boolean)
      )
    )
  }

  const raw = String(input || '').trim()
  if (!raw) {
    return []
  }

  const tryParseJsonArray = (value: string) => {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed)
        ? parsed.map((item) => String(item || '').trim()).filter(Boolean)
        : []
    } catch {
      return []
    }
  }

  const parsedJsonArray = tryParseJsonArray(raw)
  const jsonArray = parsedJsonArray.length > 0
    ? parsedJsonArray
    : tryParseJsonArray(raw.replace(/'/g, '"'))
  if (jsonArray.length > 0) {
    return Array.from(new Set(jsonArray))
  }

  return Array.from(
    new Set(
      raw
        .split(/\r?\n|,|，|>|\/|\\|\|/g)
        .map((item) => item.trim())
        .filter(Boolean)
    )
  )
}

/** 解析 urlA|urlB 随机语法，返回选中的单个 URL */
export function resolveRandomUrl(input: string): string {
  const raw = String(input || '').trim()
  if (!raw) return ''
  const parts = raw.split('|').map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return parts[Math.floor(Math.random() * parts.length)]
}

/** 常用价格尾数，可随机选取 */
export const DEFAULT_PRICE_DECIMALS = [0.19, 0.5, 0.88, 0.99, 0.69, 0, 0.08, 0.66, 0.89, 0.9]

/**
 * 根据范围和尾数列表生成随机价格
 * @param min 最小值（元）
 * @param max 最大值（元）
 * @param decimals 可选尾数数组，默认使用 DEFAULT_PRICE_DECIMALS
 * @returns 形如 34.99 的价格
 */
export function generateRandomPrice(
  min: number,
  max: number,
  decimals: number[] = DEFAULT_PRICE_DECIMALS
): number {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) {
    return 0
  }
  const validDecimals = Array.isArray(decimals)
    ? decimals.filter((d) => Number.isFinite(d) && d >= 0 && d < 1)
    : []
  const pool = validDecimals.length > 0 ? validDecimals : [0]
  const integerPart = Math.floor(Math.random() * (Math.floor(max) - Math.ceil(min) + 1)) + Math.ceil(min)
  const decimal = pool[Math.floor(Math.random() * pool.length)]
  return Number((integerPart + decimal).toFixed(2))
}

export function normalizeSkuConfig(input: unknown): Array<{
  remark?: string
  imageIndex?: number
  stockMode?: 'fixed' | 'random'
  stock?: number
  stockMin?: number
  stockMax?: number
  priceMode?: 'fixed' | 'random'
  price?: number
  priceMin?: number
  priceMax?: number
  priceDecimals?: number[]
  pddGroupPriceMode?: 'fixed' | 'random'
  pddGroupPrice?: number
  pddGroupPriceMin?: number
  pddGroupPriceMax?: number
  vendorProductId?: number
  vendorProductCode?: string
  skuSearchTitle?: string
}> {
  if (!Array.isArray(input)) return []
  return input
    .map((item: any) => {
      if (!item || typeof item !== 'object') return null
      const result: {
        remark?: string
        imageIndex?: number
        stockMode?: 'fixed' | 'random'
        stock?: number
        stockMin?: number
        stockMax?: number
        priceMode?: 'fixed' | 'random'
        price?: number
        priceMin?: number
        priceMax?: number
        priceDecimals?: number[]
        pddGroupPriceMode?: 'fixed' | 'random'
        pddGroupPrice?: number
        pddGroupPriceMin?: number
        pddGroupPriceMax?: number
        vendorProductId?: number
        vendorProductCode?: string
        skuSearchTitle?: string
      } = {}
      // 保留备注
      if (typeof item.remark === 'string' && item.remark.trim()) {
        result.remark = item.remark.trim()
      }
      // SKU 图片索引
      if (Number.isFinite(Number(item.imageIndex)) && Number(item.imageIndex) > 0) {
        result.imageIndex = Number(item.imageIndex)
      }
      // 保留模式字段
      if (item.stockMode === 'random' || item.stockMode === 'fixed') {
        result.stockMode = item.stockMode
      }
      if (item.priceMode === 'random' || item.priceMode === 'fixed') {
        result.priceMode = item.priceMode
      }
      if (item.stockMode === 'random') {
        const min = Number(item.stockMin)
        const max = Number(item.stockMax)
        if (Number.isFinite(min) && min >= 0 && Number.isFinite(max) && max >= min) {
          result.stockMin = min
          result.stockMax = max
        }
      } else {
        if (Number.isFinite(Number(item.stock)) && Number(item.stock) >= 0) {
          result.stock = Number(item.stock)
        }
      }
      if (item.priceMode === 'random') {
        const pMin = Number(item.priceMin)
        const pMax = Number(item.priceMax)
        if (Number.isFinite(pMin) && pMin >= 0 && Number.isFinite(pMax) && pMax >= pMin) {
          result.priceMin = pMin
          result.priceMax = pMax
          if (Array.isArray(item.priceDecimals)) {
            const validDecimals = item.priceDecimals
              .filter((d: any) => Number.isFinite(Number(d)) && Number(d) >= 0 && Number(d) < 1)
              .map((d: any) => Number(d))
            if (validDecimals.length > 0) {
              result.priceDecimals = validDecimals
            }
          }
        }
      } else {
        if (Number.isFinite(Number(item.price)) && Number(item.price) >= 0) {
          result.price = Number(item.price)
        }
      }
      // 拼多多拼单价
      if (item.pddGroupPriceMode === 'random' || item.pddGroupPriceMode === 'fixed') {
        result.pddGroupPriceMode = item.pddGroupPriceMode
      }
      if (item.pddGroupPriceMode === 'random') {
        const gMin = Number(item.pddGroupPriceMin)
        const gMax = Number(item.pddGroupPriceMax)
        if (Number.isFinite(gMin) && gMin >= 0 && Number.isFinite(gMax) && gMax >= gMin) {
          result.pddGroupPriceMin = gMin
          result.pddGroupPriceMax = gMax
        }
        if (Array.isArray(item.priceDecimals) && item.priceDecimals.length > 0) {
          result.priceDecimals = item.priceDecimals
            .map((d: any) => Number(d))
            .filter((d: number) => Number.isFinite(d) && d >= 0 && d < 1)
        }
      } else if (item.pddGroupPriceMode === 'fixed') {
        if (Number.isFinite(Number(item.pddGroupPrice)) && Number(item.pddGroupPrice) >= 0) {
          result.pddGroupPrice = Number(item.pddGroupPrice)
        }
      }
      if (Number.isFinite(Number(item.vendorProductId)) && Number(item.vendorProductId) > 0) {
        result.vendorProductId = Number(item.vendorProductId)
      }
      if (typeof item.vendorProductCode === 'string' && item.vendorProductCode.trim()) {
        result.vendorProductCode = item.vendorProductCode.trim()
      }
      // SKU 搜索标题
      if (typeof item.skuSearchTitle === 'string' && item.skuSearchTitle.trim()) {
        result.skuSearchTitle = item.skuSearchTitle.trim()
      }
      return result
    })
    .filter(Boolean)
}

/** 从 skuConfig 中提取 skuImageIndexes 字符串（兼容旧版拼多多） */
export function extractSkuImageIndexes(skuConfig: unknown): string {
  if (!Array.isArray(skuConfig)) return ''
  return skuConfig
    .map((item: any) => Number(item?.imageIndex))
    .filter((n: number) => Number.isFinite(n) && n > 0)
    .join(',')
}
