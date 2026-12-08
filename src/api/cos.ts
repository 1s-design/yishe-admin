/*
 * @Author: chan-max jackieontheway666@gmail.com
 * @Date: 2025-05-24 15:47:05
 * @LastEditors: chan-max jackieontheway666@gmail.com
 * @LastEditTime: 2025-11-20 07:30:07
 * @FilePath: /yishe-admin/src/api/cos.ts
 * @Description: 这是默认设置,请设置`customMade`, 打开koroFileHeader查看配置 进行设置: https://github.com/OBKoro1/koro1FileHeader/wiki/%E9%85%8D%E7%BD%AE
 */

import { generateUUID } from '@/utils'
import {
  buildCOSKey,
  buildCOSTemporaryKey,
  type CosObjectTtl,
  extractCOSFilename,
  extractCOSObjectKey,
  normalizeCosObjectTtl,
} from '@/utils/cosPath'
import request from '@/config/axios'
import COS from 'cos-js-sdk-v5'
import CryptoJS from 'crypto-js'
import { saveAs } from 'file-saver'

const COS_CONFIG_SECRET = import.meta.env.VITE_COS_CONFIG_SECRET || '1s'
const COS_TTL_MS = 30 * 60 * 1000 // 30分钟缓存有效期，支持定时轮换
let _cos = null
let _cosInitTime = 0

type BackendCOSConfig = {
  SecretId: string
  SecretKey: string
  Bucket: string
  Region: string
}

// ─── STS 临时凭据（优先），失败回退永久密钥 ───────────────────
type StsCredential = {
  TmpSecretId: string
  TmpSecretKey: string
  SecurityToken: string
  ExpiredTime: number
  Bucket: string
  Region: string
}

let _sts: StsCredential | null = null
const STS_REFRESH_AHEAD_MS = 5 * 60 * 1000

export const invalidateSTS = () => {
  _sts = null
}

const fetchStsCredential = async (): Promise<StsCredential | null> => {
  try {
    const now = Date.now()
    if (_sts && (_sts.ExpiredTime || 0) * 1000 - now > STS_REFRESH_AHEAD_MS) {
      return _sts
    }
    const data = await request.get<any>({
      url: '/cos/sts',
      params: { expireSeconds: 7200 },
    })
    const d = data?.data ?? data
    if (d?.TmpSecretId && d?.TmpSecretKey && d?.SecurityToken && d?.ExpiredTime) {
      _sts = {
        TmpSecretId: d.TmpSecretId,
        TmpSecretKey: d.TmpSecretKey,
        SecurityToken: d.SecurityToken,
        // COS SDK 要求 10 位秒级时间戳
        ExpiredTime: Math.floor(Number(d.ExpiredTime) || 0),
        Bucket: d.Bucket || d.bucket || '',
        Region: d.Region || d.region || '',
      }
      return _sts
    }
    return null
  } catch (e: any) {
    console.warn('[COS] STS 凭据获取失败（回退永久密钥）:', e?.message || e)
    return null
  }
}

const decryptBackendCOSConfig = (encryptedConfig: unknown): BackendCOSConfig => {
  const encryptedText = String(encryptedConfig || '').trim()
  if (!encryptedText) {
    throw new Error('后端 COS 配置为空')
  }

  const decrypted = CryptoJS.AES.decrypt(encryptedText, COS_CONFIG_SECRET).toString(CryptoJS.enc.Utf8)
  if (!decrypted) {
    throw new Error('后端 COS 配置解密失败')
  }

  const config = JSON.parse(decrypted) as Partial<BackendCOSConfig>
  if (!config.SecretId || !config.SecretKey || !config.Bucket || !config.Region) {
    throw new Error('后端 COS 配置不完整')
  }

  return {
    SecretId: config.SecretId,
    SecretKey: config.SecretKey,
    Bucket: config.Bucket,
    Region: config.Region
  }
}

const fetchBackendCOSConfig = async () => {
  const encryptedConfig = await request.post<string>({
    url: '/getBasicConfig',
    data: {}
  })
  return decryptBackendCOSConfig(encryptedConfig)
}

/** 手动重置/失效 COS 缓存 */
export const invalidateCOS = () => {
  _cos = null
  _cosInitTime = 0
  invalidateSTS()
}

// 初始化COS配置：优先 STS 临时凭据，失败回退 getBasicConfig 永久密钥
export const initCOS = async (force = false) => {
  const now = Date.now()
  if (_cos && !force && now - _cosInitTime < COS_TTL_MS) {
    return _cos
  }

  const sts = await fetchStsCredential()
  if (sts) {
    _cos = new COS({
      getAuthorization: (_options: any, callback: (auth: any) => void) => {
        void fetchStsCredential().then((fresh) => {
          if (!fresh) {
            callback({})
            return
          }
          callback({
            TmpSecretId: fresh.TmpSecretId,
            TmpSecretKey: fresh.TmpSecretKey,
            SecurityToken: fresh.SecurityToken,
            ExpiredTime: fresh.ExpiredTime,
          })
        })
      },
      Bucket: sts.Bucket,
      Region: sts.Region,
      Timeout: 300000,
    } as any)
    _cosInitTime = now
    console.log('[COS] 已使用 STS 临时凭据模式')
    return _cos
  }

  const cosConfig = await fetchBackendCOSConfig()
  _cos = new COS({
    SecretId: cosConfig.SecretId,
    SecretKey: cosConfig.SecretKey,
    Bucket: cosConfig.Bucket,
    Region: cosConfig.Region,
    Timeout: 300000
  } as any)
  _cosInitTime = now

  return _cos
}

export const getCOS = () => {
  if (!_cos) {
    throw new Error('COS未初始化，请先调用initCOS()')
  }
  return _cos
}

/**
 * 上传成功后异步登记文件存储记录；登记失败不影响原有上传结果。
 */
const registerFileAssetBestEffort = (payload: Record<string, any>) => {
  void request.post({
    url: "/file-asset/register",
    data: { provider: "tencent-cos", sourceApp: "yishe-admin", ...payload },
  }).catch((error: any) => {
    console.warn("[file-asset] 登记失败，不影响 COS 上传", error?.message || error)
  })
}

/**
 * 上传文件到 COS
 * @param file 文件对象
 * @param key 文件在 COS 中的存储路径（可选，如果提供则直接使用）
 * @param category 文件分类（如 sticker, product, psd-template 等，应与实体名称一致）
 * @param account 用户账号（可选，默认从 userStore 获取）
 * @param userId 用户 ID（可选，默认从登录态获取）
 * @param entityId 实体ID（可选，如 PSD 模板 ID、字体模板 ID 等）
 * @param isThumbnail 是否为缩略图（可选）
 * @param onProgress 上传进度回调（可选）
 */
export async function uploadToCOS({
  file,
  key,
  category,
  account,
  userId,
  entityId,
  isThumbnail,
  bucket,
  region,
  ttl,
  temporary,
  onProgress
}: {
  file: File
  key?: string
  category?: string
  account?: string
  userId?: string | number
  entityId?: string | number
  isThumbnail?: boolean
  bucket?: string
  region?: string
  ttl?: CosObjectTtl
  temporary?: boolean
  onProgress?: (progressData: any) => void
}) {
  console.log(`[COS上传] 开始: file.name=${file?.name}, file.size=${file?.size}, file.type=${file?.type}, category=${category}, account=${account}, userId=${userId}, ttl=${ttl}, temporary=${temporary}`);

  // 确保 COS 已初始化
  console.log("[COS上传] 检查 COS 初始化状态...");
  if (!_cos) {
    console.log("[COS上传] COS 未初始化，开始初始化...");
    try {
      await initCOS()
      console.log("[COS上传] COS 初始化成功");
    } catch (e: any) {
      console.error("[COS上传] COS 初始化失败:", e?.message || e);
      throw new Error('COS未初始化，无法上传文件')
    }
  } else {
    console.log("[COS上传] COS 已初始化，跳过初始化");
  }

  const cos = getCOS()
  console.log("[COS上传] 获取 COS 实例成功");

  // 验证文件对象
  if (!file) {
    throw new Error('文件对象不能为空')
  }

  if (typeof file !== 'object' || typeof (file as Blob).size !== 'number') {
    throw new Error('文件对象类型不正确')
  }

  console.log("[COS上传] 开始构建 key...");
  // 如果没有提供 key，根据 temporary / category 生成目标 key
  let finalKey = key
  if (!finalKey && temporary) {
    finalKey = buildCOSTemporaryKey({
      filename: file.name || generateUUID(),
      account,
      userId,
    })
  } else if (!finalKey && category) {
    finalKey = buildCOSKey({
      filename: file.name || 'file',
      category,
      account,
      userId,
      entityId,
      isThumbnail,
    })
  } else if (!finalKey) {
    finalKey = buildCOSKey({
      filename: file.name || generateUUID(),
      category: 'uncategorized',
      account,
      userId,
    })
  }

  const normalizedTtl = normalizeCosObjectTtl(ttl)
  const headers = normalizedTtl
    ? { 'x-cos-tagging': `ttl=${normalizedTtl}` }
    : undefined

  console.log(`[COS上传] 准备上传: key=${finalKey}, bucket=${bucket || cos.options.Bucket}, region=${region || cos.options.Region}, ttl=${normalizedTtl || 'permanent'}`);

  console.log("[COS上传] 即将调用 cos.uploadFile...");
  try {
    const uploadPromise = cos.uploadFile({
      Key: String(finalKey),
      Body: file,
      Bucket: bucket || cos.options.Bucket,
      Region: region || cos.options.Region,
      ...(headers ? { Headers: headers } : {}),
      onProgress: (progressData: any) => {
        console.log(`[COS上传] 进度:`, progressData);
        onProgress?.(progressData);
      }
    })
    // 超时检测：5分钟无响应则抛出错误
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('COS上传超时（5分钟），可能是网络问题或文件过大')), 300000)
    })
    const res = await Promise.race([uploadPromise, timeoutPromise])
    console.log("[COS上传] cos.uploadFile 返回结果:", JSON.stringify(res));
    const url = `https://${res.Location}`
    console.log(`[COS上传] 上传成功: url=${url}`);
    registerFileAssetBestEffort({
      bucket: bucket || cos.options.Bucket || "",
      region: region || cos.options.Region || "",
      objectKey: String(finalKey),
      url,
      fileName: file.name || "file",
      contentType: file.type || "",
      size: file.size,
      sourceModule: category || "uncategorized",
      category: category || "uncategorized",
      metadata: {
        uploadMode: "browser-direct",
        ...(normalizedTtl ? { ttl: normalizedTtl } : {}),
        ...(temporary ? { temporary: true } : {}),
      },
    })
    return { url, key: finalKey }
  } catch (e: any) {
    const errorMessage = e?.message || e?.toString() || '未知错误'
    console.error(`[COS上传] 上传失败: ${errorMessage}`, e);
    if (
      e?.statusCode === 403 ||
      e?.code === 'SignatureDoesNotMatch' ||
      e?.code === 'AccessDenied' ||
      e?.code === 'RequestTimeTooSkewed'
    ) {
      console.warn('[COS上传] 凭据已失效或过期，清除本地 COS 实例准备重新拉取')
      invalidateCOS()
    }
    console.error(`[COS上传] 错误详情:`, JSON.stringify({
      statusCode: e?.statusCode,
      headers: e?.headers,
      error: e?.error,
      code: e?.code,
      name: e?.name,
    }));
    // 输出当前时间，排查签名过期问题
    console.error(`[COS上传] 当前设备时间:`, new Date().toISOString());
    throw new Error(`COS上传失败: ${errorMessage}`)
  }
}

/** 清除对象过期标签，将带 ttl 的临时直传文件转为永久保留（路径和 URL 不变） */
export async function persistCOSObject(keyOrUrl: string) {
  if (!_cos) {
    await initCOS()
  }
  const cos = getCOS()
  const key = extractCOSObjectKey(String(keyOrUrl || ''))
  if (!key) {
    throw new Error('COS 对象路径不能为空')
  }
  return new Promise((resolve, reject) => {
    cos.deleteObjectTagging(
      {
        Bucket: cos.options.Bucket,
        Region: cos.options.Region,
        Key: key,
      },
      function (err: any, data: any) {
        if (err) {
          reject(err)
        } else {
          resolve(data)
        }
      }
    )
  })
}

export async function deleteCOSFile(key) {
  return new Promise((resolve, reject) => {
    const cos = getCOS()
    key = extractCOSObjectKey(String(key))
    cos.deleteObject(
      {
        Bucket: cos.options.Bucket,
        Region: cos.options.Region,
        Key: key
      },
      function (err, data) {
        if (err) {
          reject(err)
        } else {
          resolve(data)
        }
      }
    )
  })
}

// 复制COS对象
export async function copyCOSObject(sourceUrl, targetKey = null) {
  return new Promise((resolve, reject) => {
    const cos = getCOS()

    const sourceKey = extractCOSObjectKey(sourceUrl)
    if (!targetKey) {
      targetKey = buildCOSKey({
        filename: extractCOSFilename(sourceKey) || generateUUID(),
        category: 'copied'
      })
    }

    cos.copyObject(
      {
        Bucket: cos.options.Bucket,
        Region: cos.options.Region,
        Key: targetKey,
        CopySource: `${cos.options.Bucket}.cos.${cos.options.Region}.myqcloud.com/${sourceKey}`
      },
      function (err, data) {
        if (err) {
          reject(err)
        } else {
          resolve({
            url: `https://${data.Location}`,
            key: targetKey
          })
        }
      }
    )
  })
}

export function downloadCOSFile(key) {
  const filename = extractCOSFilename(key)
  if (!filename) {
    return
  }
  return saveAs(key, filename)
}
