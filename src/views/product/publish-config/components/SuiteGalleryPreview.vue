<template>
  <div v-if="cards.length > 0" class="suite-gallery">
    <div class="suite-gallery__header">
      <div class="suite-gallery__title">
        <span>套图预览</span>
        <span class="suite-gallery__count">共 {{ cards.length }} 张</span>
        <span v-if="hasShuffle" class="suite-gallery__tag">随机排序</span>
        <span v-if="hasRandomPreset" class="suite-gallery__tag">预定义方案随机（示例展示首套）</span>
      </div>
    </div>

    <div class="suite-gallery__grid">
      <div
        v-for="(card, idx) in cards"
        :key="card.key"
        class="suite-gallery__card"
        @click="openLightbox(idx)"
      >
        <div class="suite-gallery__stage">
          <img
            v-if="card.baseUrl"
            :src="card.baseUrl"
            class="suite-gallery__base"
            loading="lazy"
          />
          <div v-else class="suite-gallery__empty">无底图</div>
          <img
            v-for="(ov, oIdx) in card.overlays"
            :key="oIdx"
            :src="ov.url"
            class="suite-gallery__overlay"
            :style="ov.style"
            loading="lazy"
          />
          <span
            class="suite-gallery__badge"
            :class="`is-${card.kind}`"
          >
            {{ card.badge }}
          </span>
        </div>
      </div>
    </div>

    <el-dialog
      v-model="lightboxVisible"
      :title="activeCard ? `${activeCard.badge}${activeCard.subtitle ? ` · ${activeCard.subtitle}` : ''}` : '套图预览'"
      width="580px"
      append-to-body
      destroy-on-close
      class="suite-gallery-lightbox"
    >
      <div v-if="activeCard" class="suite-gallery-lightbox__body">
        <div class="suite-gallery-lightbox__stage">
          <img
            v-if="activeCard.baseUrl"
            :src="activeCard.baseUrl"
            class="suite-gallery__base"
          />
          <div v-else class="suite-gallery__empty">无底图</div>
          <img
            v-for="(ov, oIdx) in activeCard.overlays"
            :key="oIdx"
            :src="ov.url"
            class="suite-gallery__overlay"
            :style="ov.style"
          />
        </div>
        <div v-if="cards.length > 1" class="suite-gallery-lightbox__nav">
          <el-button
            size="small"
            plain
            :disabled="lightboxIndex <= 0"
            @click="lightboxIndex -= 1"
          >
            上一张
          </el-button>
          <span class="suite-gallery-lightbox__pager">
            {{ lightboxIndex + 1 }} / {{ cards.length }}
          </span>
          <el-button
            size="small"
            plain
            :disabled="lightboxIndex >= cards.length - 1"
            @click="lightboxIndex += 1"
          >
            下一张
          </el-button>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

export interface SuiteGallerySlotInput {
  id: string;
  name?: string;
  thumbnails: string[];
  config: Record<string, any> | null;
  psdImageIndexes?: string;
  isRandomPreset?: boolean;
}

interface OverlayLayer {
  url: string;
  style: Record<string, string>;
}

interface GalleryCard {
  key: string;
  kind: "artboard" | "background" | "append";
  badge: string;
  subtitle?: string;
  baseUrl: string;
  overlays: OverlayLayer[];
}

const props = withDefaults(
  defineProps<{
    slots: SuiteGallerySlotInput[];
    appendImageUrls?: string[];
  }>(),
  {
    slots: () => [],
    appendImageUrls: () => [],
  },
);

const lightboxVisible = ref(false);
const lightboxIndex = ref(0);

function isHttpLikeUrl(val: unknown): boolean {
  const s = String(val || "").trim();
  return /^https?:\/\//i.test(s) || /^data:image\//i.test(s) || s.startsWith("/");
}

function parseArtboardNumbersFromIndexes(raw?: string): { numbers: number[]; shuffled: boolean } {
  const text = String(raw || "").trim();
  if (!text) return { numbers: [], shuffled: false };
  const shuffled = /shuffle\s*\(/i.test(text);
  const inner = text.replace(/shuffle\s*\(([^)]*)\)/gi, "$1");
  const tokens = inner.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
  const out: number[] = [];
  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)\s*[-~～]\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.min(30, Number(rangeMatch[2]));
      const step = start <= end ? 1 : -1;
      for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
        out.push(n);
        if (out.length >= 20) break;
      }
    } else if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n >= 1 && n <= 30) out.push(n);
    }
    if (out.length >= 20) break;
  }
  return { numbers: out, shuffled };
}

function collectOverlayArtboards(config: Record<string, any> | null): number[] {
  const overlays = config?.overlays;
  if (!Array.isArray(overlays)) return [];
  const nums = new Set<number>();
  for (const entry of overlays) {
    if (!entry || typeof entry !== "object") continue;
    if (Array.isArray(entry.artboards)) {
      entry.artboards.forEach((a: any) => {
        const n = Number(a);
        if (Number.isFinite(n) && n >= 1) nums.add(n);
      });
    } else if (entry.artboard !== undefined && entry.artboard !== null && entry.artboard !== "") {
      const n = Number(entry.artboard);
      if (Number.isFinite(n) && n >= 1) nums.add(n);
    } else {
      nums.add(1);
    }
  }
  return Array.from(nums).sort((a, b) => a - b);
}

function extractOverlaysForArtboard(
  config: Record<string, any> | null,
  artboardNum: number,
): OverlayLayer[] {
  const overlays = config?.overlays;
  if (!Array.isArray(overlays)) return [];
  const result: OverlayLayer[] = [];

  for (const entry of overlays) {
    if (!entry || typeof entry !== "object") continue;
    let matches = false;
    if (Array.isArray(entry.artboards)) {
      matches = entry.artboards.some((a: any) => Number(a) === artboardNum);
    } else if (entry.artboard !== undefined && entry.artboard !== null && entry.artboard !== "") {
      matches = Number(entry.artboard) === artboardNum;
    } else {
      matches = artboardNum === 1;
    }
    if (!matches) continue;

    const items = Array.isArray(entry.images) ? entry.images : [entry];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const url = String(item.image_path || item.imageUrl || item.url || "").trim();
      if (!isHttpLikeUrl(url)) continue;

      const pos = item.position || {};
      const size = item.size || {};
      const posUnit = pos.unit === "px" ? "px" : "%";
      const sizeUnit = size.unit === "px" ? "px" : "%";
      const x = Number.isFinite(Number(pos.x)) ? Number(pos.x) : 0;
      const y = Number.isFinite(Number(pos.y)) ? Number(pos.y) : 0;
      const width = Number.isFinite(Number(size.width)) ? Number(size.width) : 100;
      const height = size.height !== undefined && Number.isFinite(Number(size.height))
        ? Number(size.height)
        : undefined;
      const rawOpacity = item.opacity !== undefined ? Number(item.opacity) : 100;
      const opacity = rawOpacity > 1 ? Math.max(0, Math.min(1, rawOpacity / 100)) : Math.max(0, Math.min(1, rawOpacity));
      const rotation = Number.isFinite(Number(item.rotation)) ? Number(item.rotation) : 0;

      const style: Record<string, string> = {
        left: posUnit === "%" ? `${x}%` : `${x}px`,
        top: posUnit === "%" ? `${y}%` : `${y}px`,
        width: sizeUnit === "%" ? `${width}%` : `${width}px`,
        opacity: String(opacity),
      };
      if (height !== undefined) {
        style.height = sizeUnit === "%" ? `${height}%` : `${height}px`;
      }
      if (rotation) {
        style.transform = `rotate(${rotation}deg)`;
      }
      result.push({ url, style });
    }
  }

  return result;
}

function extractBackgroundUrls(config: Record<string, any> | null): string[] {
  const smartObjects = config?.smart_objects;
  if (!Array.isArray(smartObjects)) return [];
  const urls: string[] = [];
  for (const so of smartObjects) {
    if (!so || typeof so !== "object") continue;
    const layerName = String(so.layer_name || so.name || "").toLowerCase();
    const isBg =
      Boolean(so.is_background) ||
      layerName.includes("背景") ||
      layerName.includes("bg") ||
      layerName.includes("background") ||
      layerName.includes("桌面");
    const url = String(so.image_path || so.imageUrl || so.url || "").trim();
    if (isBg && isHttpLikeUrl(url) && !urls.includes(url)) {
      urls.push(url);
    }
  }
  return urls;
}

const hasShuffle = computed(() =>
  props.slots.some((slot) => parseArtboardNumbersFromIndexes(slot.psdImageIndexes).shuffled),
);

const hasRandomPreset = computed(() =>
  props.slots.some((slot) => Boolean(slot.isRandomPreset)),
);

const cards = computed<GalleryCard[]>(() => {
  const list: GalleryCard[] = [];
  let imageSeq = 0;

  props.slots.forEach((slot, slotIdx) => {
    const thumbs = Array.isArray(slot.thumbnails) ? slot.thumbnails.filter(Boolean) : [];
    const parsedIdx = parseArtboardNumbersFromIndexes(slot.psdImageIndexes);
    const overlayArtboards = collectOverlayArtboards(slot.config);

    let artboardNums: number[] = [];
    if (parsedIdx.numbers.length > 0) {
      artboardNums = parsedIdx.numbers;
    } else {
      const maxCount = Math.max(thumbs.length, overlayArtboards[overlayArtboards.length - 1] || 1, 1);
      artboardNums = Array.from({ length: Math.min(maxCount, 12) }, (_, i) => i + 1);
    }

    artboardNums.forEach((abNum, idxInSlot) => {
      imageSeq += 1;
      const baseUrl = thumbs[abNum - 1] || thumbs[0] || "";
      const overlays = extractOverlaysForArtboard(slot.config, abNum);
      list.push({
        key: `slot-${slot.id}-${slotIdx}-ab-${abNum}-${idxInSlot}`,
        kind: "artboard",
        badge: `图 ${imageSeq}`,
        subtitle: slot.name ? `${slot.name} · 画板 ${abNum}` : `画板 ${abNum}`,
        baseUrl,
        overlays,
      });
    });

    // Surface explicit desk/scene background replacements if configured on smart_objects
    const bgUrls = extractBackgroundUrls(slot.config);
    bgUrls.forEach((bgUrl, bIdx) => {
      list.push({
        key: `slot-${slot.id}-bg-${bIdx}`,
        kind: "background",
        badge: bgUrls.length > 1 ? `背景 ${bIdx + 1}` : "背景图",
        subtitle: slot.name || "场景底图",
        baseUrl: bgUrl,
        overlays: [],
      });
    });
  });

  (props.appendImageUrls || []).forEach((url, idx) => {
    if (!isHttpLikeUrl(url)) return;
    list.push({
      key: `append-${idx}-${url}`,
      kind: "append",
      badge: `附加图 ${idx + 1}`,
      subtitle: "套图附加图片",
      baseUrl: url,
      overlays: [],
    });
  });

  return list;
});

const activeCard = computed(() => cards.value[lightboxIndex.value] || null);

function openLightbox(index: number) {
  lightboxIndex.value = index;
  lightboxVisible.value = true;
}
</script>

<style scoped lang="scss">
.suite-gallery {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-extra-light);

  :global(html.dark) & {
    background: rgba(255, 255, 255, 0.025);
    border-color: rgba(255, 255, 255, 0.08);
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  &__title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  &__count {
    font-size: 11.5px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__tag {
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 6px;
    border-radius: 4px;
    background: var(--el-fill-color-light);
    font-size: 11px;
    font-weight: 400;
    color: var(--el-text-color-secondary);

    :global(html.dark) & {
      background: rgba(255, 255, 255, 0.07);
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 8px;
  }

  &__card {
    cursor: pointer;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);
    transition: border-color 0.12s ease;

    :global(html.dark) & {
      background: #141417;
      border-color: rgba(255, 255, 255, 0.1);
    }

    &:hover {
      border-color: var(--el-color-primary);
    }
  }

  &__stage {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    overflow: hidden;
    background: var(--el-fill-color-light);

    :global(html.dark) & {
      background: #1c1c21;
    }
  }

  &__base {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &__overlay {
    position: absolute;
    height: auto;
    pointer-events: none;
    display: block;
  }

  &__empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }

  &__badge {
    position: absolute;
    left: 5px;
    top: 5px;
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 5px;
    border-radius: 4px;
    background: rgba(15, 17, 21, 0.68);
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 500;
    line-height: 1;
    backdrop-filter: blur(4px);

    &.is-append {
      background: rgba(22, 119, 255, 0.82);
    }

    &.is-background {
      background: rgba(16, 185, 129, 0.82);
    }
  }
}

.suite-gallery-lightbox {
  &__body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  &__stage {
    position: relative;
    width: 100%;
    max-width: 520px;
    aspect-ratio: 1 / 1;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--el-border-color-lighter);
    background: var(--el-fill-color-light);
  }

  &__nav {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  &__pager {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }
}
</style>
