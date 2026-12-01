/**
 * 图片URL处理工具函数
 * 用于处理腾讯云COS图片，生成压缩、缩略图等优化后的URL
 */

/** 是否为用户本机绝对路径（本地套图图片不上传 COS，后台只展示状态） */
export function isLocalFilePath(value: string | null | undefined): boolean {
  const raw = String(value || "").trim()
  if (!raw || /^https?:\/\//i.test(raw) || /^data:image\//i.test(raw)) {
    return false
  }
  if (raw.startsWith("file://")) return true
  // COS object key 也可能带前导斜杠（如 /users/...），不能误判成本机路径
  if (/^\/+users\//.test(raw)) return false
  // Windows 盘符路径 / UNC 路径，以及 POSIX 绝对路径
  return /^[a-zA-Z]:[\\/]/.test(raw) || /^\\\\[^\\]+/.test(raw) || raw.startsWith("/")
}

/**
 * 把用户本机绝对路径转成可在浏览器打开的 file:// URL。
 * - Windows:  D:\psd-test\a.png      -> file:///D:/psd-test/a.png
 * - UNC:      \\server\share\a.png   -> file://server/share/a.png
 * - POSIX:    /home/u/a.png          -> file:///home/u/a.png
 * 非本地路径（http(s)/data/COS key）原样返回。
 * 注意：Chrome/Edge 会拦截从 http(s) 页面跳转到 file://，此时可复制路径在资源管理器打开。
 */
export function toLocalFileUrl(value: string | null | undefined): string {
  const raw = String(value || "").trim()
  if (!raw || /^file:\/\//i.test(raw) || /^(https?:\/\/|data:)/i.test(raw)) {
    return raw
  }
  const escapeReserved = (s: string) => encodeURI(s).replace(/#/g, "%23").replace(/\?/g, "%3F")
  // UNC: \\server\share\a.png -> file://server/share/a.png
  if (/^\\\\/.test(raw)) {
    return "file://" + escapeReserved(raw.replace(/^\\\\/, "").replace(/\\/g, "/"))
  }
  // Windows: D:\psd-test\a.png -> file:///D:/psd-test/a.png
  if (/^[a-zA-Z]:[\\/]/.test(raw)) {
    return "file:///" + escapeReserved(raw.replace(/\\/g, "/"))
  }
  if (raw.startsWith("/")) {
    return "file://" + escapeReserved(raw)
  }
  return raw
}

/** 取本地路径的文件名，用于表格窄空间展示 */
export function getLocalFileName(value: string | null | undefined): string {
  const raw = String(value || "").trim().replace(/[\\/]+$/, "")
  if (!raw) return ""
  const parts = raw.split(/[\\/]/)
  return parts[parts.length - 1] || raw
}

/** 复制文本到剪贴板，带旧浏览器降级 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 降级到 execCommand
  }
  try {
    const textarea = document.createElement("textarea")
    textarea.value = text
    textarea.style.position = "fixed"
    textarea.style.left = "-9999px"
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export interface ImageUrlOptions {
  /** 图片宽度（像素），默认不设置 */
  width?: number
  /** 图片高度（像素），默认不设置 */
  height?: number
  /** 图片质量（1-100） */
  quality?: number
  /** 图片格式 */
  format?: 'webp' | 'jpg' | 'jpeg' | 'png' | 'gif'
  /** 图片体积限制，例如 200k!、500k! */
  sizeLimit?: string
  /** 是否忽略 COS 处理错误，默认 false */
  ignoreError?: boolean
  /** 是否使用缩略图模式（保持宽高比），默认 true */
  thumbnail?: boolean
}

/**
 * 获取预览/缩略图优化后的图片URL
 * 使用腾讯云COS的 imageMogr2 接口进行图片处理
 *
 * 注意：SVG 格式的图片不会被处理，直接返回原 URL
 */
export function getPreviewImageUrl(url: string | null | undefined, options: ImageUrlOptions = {}): string | null {
  if (!url || typeof url !== 'string' || url.trim() === '') {
    return null
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url
  }

  try {
    const urlObj = new URL(url)
    if (urlObj.pathname.toLowerCase().endsWith('.svg')) {
      return url
    }
  } catch {
    const pathPart = url.toLowerCase().split('?')[0].split('#')[0]
    if (pathPart.endsWith('.svg')) {
      return url
    }
  }

  const {
    width,
    height,
    quality,
    format,
    sizeLimit,
    ignoreError = false,
    thumbnail = true
  } = options

  const params: string[] = []

  if (width || height) {
    if (thumbnail) {
      if (width && height) {
        params.push(`thumbnail/${width}x${height}`)
      } else if (width) {
        params.push(`thumbnail/${width}x`)
      } else if (height) {
        params.push(`thumbnail/x${height}`)
      }
    } else {
      if (width && height) {
        params.push(`scrop/${width}x${height}`)
      } else if (width) {
        params.push(`resize/w_${width}`)
      } else if (height) {
        params.push(`resize/h_${height}`)
      }
    }
  }

  if (quality !== undefined && quality > 0 && quality <= 100) {
    params.push(`quality/${quality}`)
  }

  if (format) {
    params.push(`format/${format}`)
  }

  if (sizeLimit) {
    params.push(`size-limit/${sizeLimit}`)
  }

  if (ignoreError) {
    params.push('ignore-error/1')
  }

  if (params.length === 0) {
    return url
  }

  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}imageMogr2/${params.join('/')}`
}

/**
 * 获取旋转后的图片URL（使用腾讯云COS imageMogr2 接口）
 * 旋转后画布尺寸保持不变，内容旋转
 *
 * @param url 原始图片URL
 * @param degrees 旋转角度，支持 90/180/270，默认 90
 */
export function getRotatedImageUrl(url: string | null | undefined, degrees: 90 | 180 | 270 = 90): string | null {
  if (!url || typeof url !== 'string' || url.trim() === '') {
    return null
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url
  }

  // SVG 不支持旋转处理
  try {
    const urlObj = new URL(url)
    if (urlObj.pathname.toLowerCase().endsWith('.svg')) {
      return url
    }
  } catch {
    const pathPart = url.toLowerCase().split('?')[0].split('#')[0]
    if (pathPart.endsWith('.svg')) {
      return url
    }
  }

  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}imageMogr2/rotate/${degrees}`
}

/**
 * 是否支持 imageMogr2 在线处理：目前只有自家腾讯云 COS 的默认域名。
 * 第三方域名（来源站直链、未回源的 CDN）加上处理参数可能被直接拒成 404，
 * 所以调用方要先过这道判断，不满足就原样返回。
 */
export function isImageProcessableUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') {
    return false
  }
  try {
    return /(^|\.)myqcloud\.com$/i.test(new URL(url).hostname)
  } catch {
    return false
  }
}

// 同时限制宽高，避免超宽或超长图超出预览所需的解码尺寸。
export function getReviewImageUrl(url: string | null | undefined, width = 1600): string {
  if (!url || typeof url !== 'string') {
    return ''
  }
  if (!isImageProcessableUrl(url)) {
    return url
  }

  const keepAnimation = /\.gif(\?|#|$)/i.test(url)
  const processed = getPreviewImageUrl(url, {
    width,
    height: width,
    quality: keepAnimation ? undefined : 85,
    format: keepAnimation ? undefined : 'webp',
    ignoreError: true,
    thumbnail: true
  })

  return processed || url
}

/**
 * 获取更激进压缩的快速预览图 URL，适合列表、弹窗缩略图等场景。
 * 默认产出类似：?imageMogr2/thumbnail/200x/quality/80/format/webp/size-limit/200k!/ignore-error/1
 */
export function getFastPreviewImageUrl(
  url: string | null | undefined,
  options: {
    width?: number
    height?: number
    quality?: number
    format?: 'webp' | 'jpg' | 'jpeg' | 'png' | 'gif'
    sizeLimit?: string
  } = {}
): string | null {
  const {
    width,
    height,
    quality = 80,
    format = 'webp',
    sizeLimit = '200k!'
  } = options

  return getPreviewImageUrl(url, {
    width,
    height,
    quality,
    format,
    sizeLimit,
    ignoreError: true,
    thumbnail: true
  })
}