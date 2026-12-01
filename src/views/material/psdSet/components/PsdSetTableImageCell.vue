<template>
  <div ref="rootEl" class="psd-set-table-image-cell">
    <div v-if="imageCount > 0 && isLocalOnly" class="psd-set-table-image-cell__local-card">
      <el-icon class="psd-set-table-image-cell__local-icon"><FolderOpened /></el-icon>
      <span class="psd-set-table-image-cell__local-text">用户本地图片</span>
      <a
        class="psd-set-table-image-cell__local-link"
        :href="localFileUrl"
        target="_blank"
        rel="noopener noreferrer"
        :title="`点击打开：${currentUrl}`"
        @click.stop
      >
        {{ localFileName }}
      </a>
      <div class="psd-set-table-image-cell__local-actions">
        <span class="psd-set-table-image-cell__local-count">{{ imageCount }} 张</span>
        <el-button link size="small" class="psd-set-table-image-cell__local-copy" @click.stop="handleCopyLocalPath">
          复制路径
        </el-button>
      </div>
    </div>

    <div v-else-if="imageCount > 0" class="psd-set-table-image-cell__card">
      <img
        v-if="shouldRenderImage && renderedUrl"
        :src="renderedUrl"
        :alt="name || '套图图片'"
        loading="lazy"
        decoding="async"
        fetchpriority="low"
        draggable="false"
        class="psd-set-table-image-cell__image"
        @load="handleRenderedImageLoad"
        @click.stop="emit('preview', safeIndex)"
        @error="handleImageError"
      />
      <div v-else class="psd-set-table-image-cell__image psd-set-table-image-cell__image--placeholder"></div>

      <button
        v-if="imageCount > 1"
        type="button"
        aria-label="上一张套图图片"
        title="上一张"
        class="psd-set-table-image-cell__nav psd-set-table-image-cell__nav--left"
        @click.stop="emit('shift', -1)"
      >
        <el-icon>
          <ArrowLeft />
        </el-icon>
      </button>
      <button
        v-if="imageCount > 1"
        type="button"
        aria-label="下一张套图图片"
        title="下一张"
        class="psd-set-table-image-cell__nav psd-set-table-image-cell__nav--right"
        @click.stop="emit('shift', 1)"
      >
        <el-icon>
          <ArrowRight />
        </el-icon>
      </button>

      <div class="psd-set-table-image-cell__badge">{{ safeIndex + 1 }}/{{ imageCount }}</div>
      <div v-if="imageCount > 1" class="psd-set-table-image-cell__count">共 {{ imageCount }} 张</div>
      <div v-if="dimensionText" class="psd-set-table-image-cell__dimensions">{{ dimensionText }}</div>
    </div>

    <span v-else class="psd-set-table-image-cell__empty">无</span>

    <el-tooltip v-if="imageCount > 0 && !isLocalOnly" content="批量下载该套图的所有图片" placement="top">
      <el-button
        type="primary"
        link
        size="small"
        class="psd-set-table-image-cell__action"
        @click.stop="emit('download')"
      >
        全部下载
      </el-button>
    </el-tooltip>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { ArrowLeft, ArrowRight, FolderOpened } from "@element-plus/icons-vue";
import {
  copyTextToClipboard,
  getFastPreviewImageUrl,
  getLocalFileName,
  isLocalFilePath,
  toLocalFileUrl,
} from "@/utils/image";

const props = withDefaults(
  defineProps<{
    rowId?: string | number | null;
    name?: string;
    images?: unknown[];
    currentIndex?: number;
  }>(),
  {
    rowId: null,
    name: "",
    images: () => [],
    currentIndex: 0,
  },
);

const emit = defineEmits<{
  (event: "shift", delta: number): void;
  (event: "preview", index: number): void;
  (event: "download"): void;
}>();

const rootEl = ref<HTMLElement | null>(null);
const hasEnteredViewport = ref(false);
const fastImageFailed = ref(false);
const imageDimensions = ref<Record<string, { width: number; height: number }>>({});
let intersectionObserver: IntersectionObserver | null = null;

const imageList = computed(() =>
  Array.isArray(props.images)
    ? props.images.filter((url): url is string => typeof url === "string" && url.trim().length > 0)
    : [],
);

const imageCount = computed(() => imageList.value.length);
const isLocalOnly = computed(
  () => imageCount.value > 0 && imageList.value.every((url) => isLocalFilePath(url)),
);
const localFileUrl = computed(() => toLocalFileUrl(currentUrl.value));

async function handleCopyLocalPath() {
  const ok = await copyTextToClipboard(currentUrl.value);
  ElMessage[ok ? "success" : "error"](ok ? "已复制本地路径" : "复制失败，请手动选择路径");
}

const safeIndex = computed(() => {
  if (imageCount.value <= 0) {
    return 0;
  }
  const rawIndex = Number.isFinite(props.currentIndex) ? Math.trunc(props.currentIndex || 0) : 0;
  return Math.min(Math.max(rawIndex, 0), imageCount.value - 1);
});

const currentUrl = computed(() => imageList.value[safeIndex.value] || imageList.value[0] || "");
const localFileName = computed(
  () => getLocalFileName(currentUrl.value) || `第 ${safeIndex.value + 1} 张`,
);

const fastPreviewUrl = computed(() =>
  getFastPreviewImageUrl(currentUrl.value, {
    width: 240,
    height: 180,
    quality: 68,
    sizeLimit: "100k!",
  }) || currentUrl.value,
);

const renderedUrl = computed(() => (fastImageFailed.value ? currentUrl.value : fastPreviewUrl.value));
const shouldRenderImage = computed(() => hasEnteredViewport.value && imageCount.value > 0);
const currentDimensions = computed(() => imageDimensions.value[currentUrl.value] || null);
const dimensionText = computed(() =>
  currentDimensions.value ? `${currentDimensions.value.width} × ${currentDimensions.value.height}` : "",
);

function recordImageDimensions(url: string, image: HTMLImageElement | null) {
  const width = Number(image?.naturalWidth || 0);
  const height = Number(image?.naturalHeight || 0);
  if (!url || width <= 0 || height <= 0) {
    return;
  }

  imageDimensions.value = {
    ...imageDimensions.value,
    [url]: { width, height },
  };
}

function markVisibleIfNearViewport() {
  if (hasEnteredViewport.value || typeof window === "undefined") {
    return;
  }

  const element = rootEl.value;
  if (!element) {
    return;
  }

  const rect = element.getBoundingClientRect();
  const preloadDistance = 320;
  if (rect.bottom >= -preloadDistance && rect.top <= window.innerHeight + preloadDistance) {
    hasEnteredViewport.value = true;
  }
}

function setupIntersectionObserver() {
  if (typeof window === "undefined") {
    hasEnteredViewport.value = true;
    return;
  }

  if (!("IntersectionObserver" in window)) {
    hasEnteredViewport.value = true;
    return;
  }

  const element = rootEl.value;
  if (!element) {
    return;
  }

  intersectionObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) {
        hasEnteredViewport.value = true;
      }
    },
    { root: null, rootMargin: "320px 0px", threshold: 0.01 },
  );
  intersectionObserver.observe(element);
}

function handleImageError() {
  if (!fastImageFailed.value && renderedUrl.value !== currentUrl.value) {
    fastImageFailed.value = true;
  }
}

function handleRenderedImageLoad(event: Event) {
  const image = event.target as HTMLImageElement | null;
  if (renderedUrl.value === currentUrl.value) {
    recordImageDimensions(currentUrl.value, image);
  }
}

function loadOriginalDimensions(url: string) {
  if (!url || imageDimensions.value[url] || typeof window === "undefined") {
    return;
  }

  const image = new Image();
  image.decoding = "async";
  image.onload = () => recordImageDimensions(url, image);
  image.src = url;
}

watch(
  () => [props.rowId, currentUrl.value],
  () => {
    fastImageFailed.value = false;
    loadOriginalDimensions(currentUrl.value);
    requestAnimationFrame(markVisibleIfNearViewport);
  },
);

onMounted(() => {
  markVisibleIfNearViewport();
  loadOriginalDimensions(currentUrl.value);
  setupIntersectionObserver();
});

onBeforeUnmount(() => {
  if (intersectionObserver) {
    intersectionObserver.disconnect();
    intersectionObserver = null;
  }
});
</script>

<style scoped>
.psd-set-table-image-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  content-visibility: auto;
  contain-intrinsic-size: 140px 180px;
}

.psd-set-table-image-cell__card {
  position: relative;
  display: flex;
  width: 160px;
  height: 112px;
  max-width: 100%;
  overflow: hidden;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  align-items: center;
  justify-content: center;
  contain: layout paint;
}

.psd-set-table-image-cell__local-card {
  display: flex;
  width: 160px;
  min-height: 112px;
  max-width: 100%;
  padding: 8px 6px;
  flex-direction: column;
  gap: 5px;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border: 1px dashed var(--el-color-primary-light-5);
  border-radius: 8px;
  box-sizing: border-box;
}

.psd-set-table-image-cell__local-icon {
  font-size: 22px;
  color: var(--el-color-primary);
}

.psd-set-table-image-cell__local-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.psd-set-table-image-cell__local-link {
  display: block;
  max-width: 100%;
  overflow: hidden;
  font-size: 10px;
  line-height: 1.4;
  color: var(--el-color-primary);
  text-align: center;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.psd-set-table-image-cell__local-link:hover {
  text-decoration: underline;
}

.psd-set-table-image-cell__local-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.psd-set-table-image-cell__local-count {
  font-size: 10px;
}

.psd-set-table-image-cell__local-copy {
  height: 18px;
  padding: 0 2px;
  font-size: 10px;
}

.psd-set-table-image-cell__card:hover {
  border-color: color-mix(in srgb, var(--el-color-primary) 45%, transparent);
}

.psd-set-table-image-cell__image {
  display: block;
  width: 100%;
  height: 100%;
  padding: 8px;
  cursor: zoom-in;
  border-radius: 8px;
  box-sizing: border-box;
  user-select: none;
  object-fit: contain;
}

.psd-set-table-image-cell__image--placeholder {
  cursor: default;
  background:
    linear-gradient(90deg, transparent, rgb(255 255 255 / 55%), transparent),
    var(--el-fill-color-light);
  background-size: 180px 100%, 100% 100%;
}

.psd-set-table-image-cell__nav {
  position: absolute;
  top: 50%;
  z-index: 3;
  display: inline-flex;
  width: 26px;
  height: 26px;
  padding: 0;
  color: #fff;
  cursor: pointer;
  background: rgb(15 23 42 / 58%);
  border: 0;
  border-radius: 50%;
  opacity: 0;
  transform: translateY(-50%);
  transition:
    opacity 0.15s ease,
    background-color 0.15s ease;
  align-items: center;
  justify-content: center;
}

.psd-set-table-image-cell__card:hover .psd-set-table-image-cell__nav,
.psd-set-table-image-cell__nav:focus-visible {
  opacity: 1;
}

.psd-set-table-image-cell__nav:hover {
  background: rgb(15 23 42 / 78%);
}

.psd-set-table-image-cell__nav:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--el-color-primary) 72%, transparent);
  outline-offset: 1px;
}

.psd-set-table-image-cell__nav--left {
  left: 6px;
}

.psd-set-table-image-cell__nav--right {
  right: 6px;
}

.psd-set-table-image-cell__nav .el-icon {
  font-size: 14px;
}

@media (hover: none) {
  .psd-set-table-image-cell__nav {
    opacity: 0.88;
  }
}

.psd-set-table-image-cell__badge {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  height: 16px;
  min-width: 24px;
  padding: 0 5px;
  font-size: 9px;
  line-height: 16px;
  color: #fff;
  text-align: center;
  background: rgb(15 23 42 / 58%);
  border-radius: 999px;
}

.psd-set-table-image-cell__count {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
  height: 16px;
  padding: 0 6px;
  font-size: 9px;
  line-height: 16px;
  color: #fff;
  background: color-mix(in srgb, var(--el-color-primary) 72%, transparent);
  border-radius: 999px;
}

.psd-set-table-image-cell__dimensions {
  position: absolute;
  bottom: 6px;
  left: 50%;
  z-index: 2;
  height: 16px;
  max-width: calc(100% - 16px);
  padding: 0 7px;
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  color: #1f2937;
  letter-spacing: 0.2px;
  white-space: nowrap;
  background: rgb(255 255 255 / 95%);
  border: 1px solid rgb(15 23 42 / 12%);
  border-radius: 999px;
  box-shadow: 0 1px 4px rgb(15 23 42 / 24%);
  transform: translateX(-50%);
}

.psd-set-table-image-cell__empty {
  display: inline-flex;
  width: 160px;
  height: 112px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-lighter);
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  align-items: center;
  justify-content: center;
}

.psd-set-table-image-cell__action {
  height: 22px;
  padding: 0 8px;
  background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);
  border-radius: 999px;
}
</style>
