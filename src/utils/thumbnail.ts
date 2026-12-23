/**
 * 缩略图字段归一化工具
 *
 * 兼容 `string[]`（如 psd_template.thumbnail 多图数组）、JSON 字符串、单字符串 URL 或对象列表。
 */

function extractSingleThumbnailUrl(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (value && typeof value === "object") {
    const candidate =
      (value as any).thumbnail ??
      (value as any).url ??
      (value as any).src ??
      "";
    if (typeof candidate === "string") {
      return candidate.trim();
    }
  }
  return "";
}

export function normalizeThumbnailList(value: unknown): string[] {
  if (value === undefined || value === null) {
    return [];
  }

  let rawList: unknown[] = [];

  if (Array.isArray(value)) {
    rawList = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) {
      return [];
    }
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        rawList = Array.isArray(parsed) ? parsed : [trimmed];
      } catch {
        rawList = [trimmed];
      }
    } else {
      rawList = [trimmed];
    }
  } else if (typeof value === "object") {
    rawList = [value];
  } else {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of rawList) {
    const url = extractSingleThumbnailUrl(item);
    if (!url || seen.has(url)) {
      continue;
    }
    seen.add(url);
    result.push(url);
  }

  return result;
}

export function getPrimaryThumbnail(value: unknown): string {
  return normalizeThumbnailList(value)[0] || "";
}
