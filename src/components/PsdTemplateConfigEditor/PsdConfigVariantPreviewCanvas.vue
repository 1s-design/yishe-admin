<template>
  <div class="psd-sim-preview">
    <div class="psd-sim-preview__toolbar">
      <div class="psd-sim-preview__artboards">
        <button
          v-for="ab in artboardOptions"
          :key="ab"
          type="button"
          class="psd-sim-preview__pill"
          :class="{ 'is-active': activeArtboard === ab }"
          @click="activeArtboard = ab"
        >
          画板 {{ ab }}
        </button>
      </div>

      <div class="psd-sim-preview__controls">
        <div v-if="templateThumbnail" class="psd-sim-preview__seg" title="控制PSD模板缩略图在预览里的显示方式">
          <button
            type="button"
            class="psd-sim-preview__seg-btn"
            :class="{ 'is-active': subjectMode === 'ghost' }"
            title="背景与模板原图双半透明叠加，看清实际合成位置"
            @click="subjectMode = 'ghost'"
          >
            双半透叠看
          </button>
          <button
            type="button"
            class="psd-sim-preview__seg-btn"
            :class="{ 'is-active': subjectMode === 'solid' }"
            title="不透明显示模板原缩略图，方便对照摆贴片位置"
            @click="subjectMode = 'solid'"
          >
            模板原图
          </button>
          <button
            type="button"
            class="psd-sim-preview__seg-btn"
            :class="{ 'is-active': subjectMode === 'hidden' }"
            title="隐藏模板缩略图，只看背景与贴片"
            @click="subjectMode = 'hidden'"
          >
            隐藏模板
          </button>
        </div>
        <button
          type="button"
          class="psd-sim-preview__pill"
          :class="{ 'is-active': showGuides }"
          @click="showGuides = !showGuides"
        >
          标尺框
        </button>
      </div>
    </div>

    <div class="psd-sim-preview__stage-wrap" @pointerdown="handleStageBlankClick">
      <div
        ref="stageRef"
        class="psd-sim-preview__stage"
        :style="stageStyle"
      >
        <!-- Layer 1: background smart object -->
        <div
          v-if="backgroundLayer"
          class="psd-sim-preview__bg-layer"
          :class="{ 'is-ghost-bg': templateThumbnail && subjectMode === 'ghost' }"
          :style="backgroundLayer.boxStyle"
        >
          <img
            v-if="backgroundLayer.isHttpUrl"
            :src="backgroundLayer.url"
            alt="background"
            class="psd-sim-preview__bg-img"
            :style="backgroundLayer.imgStyle"
            draggable="false"
          />
          <div v-else class="psd-sim-preview__local-bg">
            <span>本地背景路径</span>
            <code>{{ backgroundLayer.label }}</code>
          </div>
        </div>

        <!-- Layer 2: PSD template subject thumbnail reference -->
        <img
          v-if="templateThumbnail && subjectMode !== 'hidden'"
          :src="templateThumbnail"
          alt="template-subject"
          class="psd-sim-preview__subject-img"
          :class="{ 'is-ghost': subjectMode === 'ghost' }"
          draggable="false"
          @load="handleSubjectLoad"
        />

        <!-- Safe guide lines -->
        <div v-if="showGuides" class="psd-sim-preview__guides" aria-hidden="true">
          <div class="psd-sim-preview__guide-v" />
          <div class="psd-sim-preview__guide-h" />
        </div>

        <!-- Layer 3: overlays for active artboard -->
        <div
          v-for="item in activeOverlays"
          :key="item.uid"
          class="psd-sim-preview__overlay"
          :class="{
            'is-selected': selectedUid === item.uid,
            'show-outline': showGuides || selectedUid === item.uid,
          }"
          :style="item.boxStyle"
          @pointerdown.stop="startDrag($event, item)"
        >
          <img
            v-if="item.isHttpUrl"
            :src="item.imagePath"
            :alt="item.label"
            class="psd-sim-preview__overlay-img"
            draggable="false"
          />
          <div v-else class="psd-sim-preview__overlay-placeholder">
            <span>{{ item.label }}</span>
          </div>

          <div
            v-if="showGuides || selectedUid === item.uid"
            class="psd-sim-preview__badge"
          >
            #{{ item.flatIndex + 1 }} · {{ item.posSummary }} · {{ item.sizeSummary }}
          </div>

          <div
            v-if="selectedUid === item.uid"
            class="psd-sim-preview__resize-handle"
            title="拖拽缩放尺寸"
            @pointerdown.stop="startResize($event, item)"
          />
        </div>

        <div
          v-if="!backgroundLayer && !templateThumbnail && !activeOverlays.length"
          class="psd-sim-preview__empty"
        >
          在左侧配置 background 或 overlays 后实时预览
        </div>
      </div>
    </div>

    <!-- Bottom parameter summary & selected overlay quick editor -->
    <div class="psd-sim-preview__inspector">
      <div class="psd-sim-preview__meta-row">
        <span class="psd-sim-preview__chip">
          画布 {{ canvasWidth }}×{{ canvasHeight }}px
        </span>
        <span class="psd-sim-preview__chip">
          背景：{{ backgroundLayer ? `${backgroundLayer.resizeMode} · ${backgroundLayer.rotation}°` : "未配置" }}
        </span>
        <span class="psd-sim-preview__chip">
          当前画板贴片：{{ activeOverlays.length }}
        </span>
      </div>

      <div v-if="selectedOverlay" class="psd-sim-preview__selected-bar">
        <span class="psd-sim-preview__selected-name" :title="selectedOverlay.imagePath">
          贴片 #{{ selectedOverlay.flatIndex + 1 }}
        </span>
        <label class="psd-sim-preview__num-field">
          <span>X</span>
          <input
            type="number"
            :step="selectedOverlay.posUnit === '%' ? 0.5 : 10"
            :value="selectedOverlay.x"
            @change="emitNumericPatch(selectedOverlay, 'x', ($event.target as HTMLInputElement).value)"
          />
          <em>{{ selectedOverlay.posUnit }}</em>
        </label>
        <label class="psd-sim-preview__num-field">
          <span>Y</span>
          <input
            type="number"
            :step="selectedOverlay.posUnit === '%' ? 0.5 : 10"
            :value="selectedOverlay.y"
            @change="emitNumericPatch(selectedOverlay, 'y', ($event.target as HTMLInputElement).value)"
          />
          <em>{{ selectedOverlay.posUnit }}</em>
        </label>
        <label class="psd-sim-preview__num-field">
          <span>宽</span>
          <input
            type="number"
            min="1"
            :step="selectedOverlay.sizeUnit === '%' ? 0.5 : 10"
            :value="selectedOverlay.width"
            @change="emitNumericPatch(selectedOverlay, 'width', ($event.target as HTMLInputElement).value)"
          />
          <em>{{ selectedOverlay.sizeUnit }}</em>
        </label>
        <label class="psd-sim-preview__num-field">
          <span>不透明</span>
          <input
            type="number"
            min="0"
            max="100"
            step="5"
            :value="selectedOverlay.opacity"
            @change="emitNumericPatch(selectedOverlay, 'opacity', ($event.target as HTMLInputElement).value)"
          />
          <em>%</em>
        </label>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";

export interface OverlayPatchPayload {
  overlayIndex: number;
  imageIndex: number; // -1 for flat overlay item
  position?: { x: number; y: number; unit: "%" | "px" };
  size?: { width?: number; height?: number; unit: "%" | "px" };
  opacity?: number;
}

interface ParsedOverlayItem {
  uid: string;
  overlayIndex: number;
  imageIndex: number;
  flatIndex: number;
  artboard: string;
  imagePath: string;
  isHttpUrl: boolean;
  label: string;
  x: number;
  y: number;
  posUnit: "%" | "px";
  width: number;
  height?: number;
  sizeUnit: "%" | "px";
  opacity: number;
  rotation: number;
  posSummary: string;
  sizeSummary: string;
  boxStyle: Record<string, string>;
}

const props = withDefaults(
  defineProps<{
    config: Record<string, any> | null;
    templateThumbnail?: string;
    templateFileInfo?: Record<string, any> | null;
    defaultArtboard?: string;
  }>(),
  {
    config: null,
    templateThumbnail: "",
    templateFileInfo: null,
    defaultArtboard: "1",
  },
);

const emit = defineEmits<{
  (e: "patch-overlay", payload: OverlayPatchPayload): void;
}>();

const stageRef = ref<HTMLElement | null>(null);
const activeArtboard = ref<string>(String(props.defaultArtboard || "1"));
const showGuides = ref(true);
const subjectMode = ref<"ghost" | "solid" | "hidden">("ghost");
const selectedUid = ref<string>("");
const naturalThumbSize = ref<{ w: number; h: number } | null>(null);

function isHttpLikeUrl(val: string): boolean {
  const s = String(val || "").trim();
  return /^https?:\/\//i.test(s) || /^data:image\//i.test(s) || s.startsWith("/");
}

function getFileLabel(val: string): string {
  const s = String(val || "").trim();
  if (!s) return "未设置图片";
  const parts = s.split(/[\\/]/);
  const last = parts[parts.length - 1] || s;
  return last.length > 26 ? `${last.slice(0, 24)}…` : last;
}

function parseCanvasDimensions(info: Record<string, any> | null | undefined): { w: number; h: number } | null {
  if (!info || typeof info !== "object") return null;
  if (Number(info.width) > 0 && Number(info.height) > 0) {
    return { w: Number(info.width), h: Number(info.height) };
  }
  const canvasText = String(info.canvas || "");
  const match = canvasText.match(/(\d+)\s*[x×*]\s*(\d+)/i);
  if (match) {
    const w = Number(match[1]);
    const h = Number(match[2]);
    if (w > 0 && h > 0) return { w, h };
  }
  return null;
}

const canvasDimensions = computed(() => {
  const fromInfo = parseCanvasDimensions(props.templateFileInfo);
  if (fromInfo) return fromInfo;
  if (naturalThumbSize.value) return naturalThumbSize.value;
  return { w: 1000, h: 1000 };
});

const canvasWidth = computed(() => canvasDimensions.value.w);
const canvasHeight = computed(() => canvasDimensions.value.h);

const stageStyle = computed(() => ({
  aspectRatio: `${canvasWidth.value} / ${canvasHeight.value}`,
}));

function handleSubjectLoad(e: Event) {
  const img = e.target as HTMLImageElement;
  if (img?.naturalWidth && img?.naturalHeight) {
    naturalThumbSize.value = { w: img.naturalWidth, h: img.naturalHeight };
  }
}

const backgroundLayer = computed(() => {
  const cfg = props.config;
  if (!cfg || typeof cfg !== "object") return null;
  const defaults = cfg.defaults && typeof cfg.defaults === "object" ? cfg.defaults : {};
  const list = Array.isArray(cfg.smart_objects) ? cfg.smart_objects : [];
  const enabledSlots = list.filter((s: any) => s && typeof s === "object" && !s.disabled);
  const getSlotUrl = (s: any) =>
    String(s?.fixed_image_url || s?.fixed_image_path || s?.image_path || s?.background_image_path || "").trim();
  const isBgName = (s: any) => {
    if (s.is_background) return true;
    const name = String(s.smart_object_name || s.layer_name || "").trim().toLowerCase();
    return (
      name.includes("background") ||
      name.includes("背景") ||
      /(^|[\s_-])bg($|[\s_-])/i.test(name)
    );
  };
  const bgSlot =
    enabledSlots.find((s) => isBgName(s) && Boolean(getSlotUrl(s))) ||
    enabledSlots.find((s) => Boolean(String(s?.fixed_image_url || s?.fixed_image_path || "").trim())) ||
    null;
  const url = String(
    bgSlot?.fixed_image_url ||
      bgSlot?.fixed_image_path ||
      bgSlot?.image_path ||
      bgSlot?.background_image_path ||
      defaults.background_image_path ||
      "",
  ).trim();
  if (!url) return null;

  const resizeMode = String(bgSlot?.resize_mode || defaults.resize_mode || "cover").toLowerCase();
  const rotation = Number(bgSlot?.rotation ?? defaults.rotation ?? 0) || 0;

  let objectFit = "cover";
  if (resizeMode === "contain") objectFit = "contain";
  else if (resizeMode === "stretch") objectFit = "fill";

  const boxStyle: Record<string, string> = {
    inset: "0",
  };
  if (resizeMode === "custom" && bgSlot?.custom_options) {
    const pos = bgSlot.custom_options.position || {};
    const sz = bgSlot.custom_options.size || {};
    const posUnit = pos.unit === "px" ? "px" : "%";
    const sizeUnit = sz.unit === "px" ? "px" : "%";
    const leftPct = posUnit === "px" ? ((Number(pos.x) || 0) / canvasWidth.value) * 100 : Number(pos.x) || 0;
    const topPct = posUnit === "px" ? ((Number(pos.y) || 0) / canvasHeight.value) * 100 : Number(pos.y) || 0;
    const wPct = sizeUnit === "px" ? ((Number(sz.width) || canvasWidth.value) / canvasWidth.value) * 100 : Number(sz.width) || 100;
    const hPct = sizeUnit === "px" ? ((Number(sz.height) || canvasHeight.value) / canvasHeight.value) * 100 : Number(sz.height) || 100;
    delete boxStyle.inset;
    boxStyle.left = `${leftPct}%`;
    boxStyle.top = `${topPct}%`;
    boxStyle.width = `${wPct}%`;
    boxStyle.height = `${hPct}%`;
    const childMode = String(bgSlot.custom_options.child_resize_mode || "contain").toLowerCase();
    objectFit = childMode === "cover" ? "cover" : childMode === "stretch" ? "fill" : "contain";
  }

  return {
    url,
    isHttpUrl: isHttpLikeUrl(url),
    label: getFileLabel(url),
    resizeMode,
    rotation,
    boxStyle,
    imgStyle: {
      objectFit,
      transform: rotation ? `rotate(${rotation}deg)` : "none",
    },
  };
});

// When both background and template thumbnail exist, default to dual semi-transparent
// ghost overlay so both the background scene and product silhouette are visible together.
watch(
  () => Boolean(backgroundLayer.value),
  (hasBg) => {
    subjectMode.value = hasBg ? "ghost" : "solid";
  },
  { immediate: true },
);

const allOverlays = computed<ParsedOverlayItem[]>(() => {
  const cfg = props.config;
  const overlays = Array.isArray(cfg?.overlays) ? cfg.overlays : [];
  const result: ParsedOverlayItem[] = [];
  let flatCounter = 0;

  const buildItem = (
    rawImg: any,
    artboardVal: any,
    overlayIndex: number,
    imageIndex: number,
  ): ParsedOverlayItem => {
    const artboard = String(artboardVal ?? "1").trim() || "1";
    const imagePath = String(rawImg?.image_path || rawImg?.url || "").trim();
    const pos = rawImg?.position && typeof rawImg.position === "object" ? rawImg.position : {};
    const sz = rawImg?.size && typeof rawImg.size === "object" ? rawImg.size : {};
    const posUnit: "%" | "px" = pos.unit === "px" ? "px" : "%";
    const sizeUnit: "%" | "px" = sz.unit === "px" ? "px" : "%";
    const x = Number.isFinite(Number(pos.x)) ? Number(pos.x) : 0;
    const y = Number.isFinite(Number(pos.y)) ? Number(pos.y) : 0;
    const width =
      Number.isFinite(Number(sz.width)) && Number(sz.width) > 0
        ? Number(sz.width)
        : sizeUnit === "px"
          ? Math.round(canvasWidth.value * 0.25)
          : 25;
    const hasHeight = Number.isFinite(Number(sz.height)) && Number(sz.height) > 0;
    const height = hasHeight ? Number(sz.height) : undefined;
    const opacity = Number.isFinite(Number(rawImg?.opacity))
      ? Math.max(0, Math.min(100, Number(rawImg.opacity)))
      : 100;
    const rotation = Number.isFinite(Number(rawImg?.rotation)) ? Number(rawImg.rotation) : 0;

    const leftPct = posUnit === "px" ? (x / canvasWidth.value) * 100 : x;
    const topPct = posUnit === "px" ? (y / canvasHeight.value) * 100 : y;
    const widthPct = sizeUnit === "px" ? (width / canvasWidth.value) * 100 : width;
    const heightPct =
      height !== undefined ? (sizeUnit === "px" ? (height / canvasHeight.value) * 100 : height) : undefined;

    const boxStyle: Record<string, string> = {
      left: `${leftPct}%`,
      top: `${topPct}%`,
      width: `${widthPct}%`,
      opacity: String(opacity / 100),
      transform: rotation ? `rotate(${rotation}deg)` : "none",
    };
    if (heightPct !== undefined) {
      boxStyle.height = `${heightPct}%`;
    }

    const idx = flatCounter++;
    return {
      uid: `${overlayIndex}:${imageIndex}`,
      overlayIndex,
      imageIndex,
      flatIndex: idx,
      artboard,
      imagePath,
      isHttpUrl: isHttpLikeUrl(imagePath),
      label: getFileLabel(imagePath),
      x,
      y,
      posUnit,
      width,
      height,
      sizeUnit,
      opacity,
      rotation,
      posSummary: `${x},${y}${posUnit}`,
      sizeSummary: height !== undefined ? `${width}×${height}${sizeUnit}` : `W:${width}${sizeUnit}`,
      boxStyle,
    };
  };

  overlays.forEach((entry: any, overlayIndex: number) => {
    if (!entry || typeof entry !== "object") return;
    if (Array.isArray(entry.images)) {
      entry.images.forEach((img: any, imageIndex: number) => {
        if (img && typeof img === "object") {
          result.push(buildItem(img, entry.artboard, overlayIndex, imageIndex));
        }
      });
    } else if (entry.image_path || entry.url) {
      result.push(buildItem(entry, entry.artboard, overlayIndex, -1));
    }
  });

  return result;
});

const artboardOptions = computed<string[]>(() => {
  const set = new Set<string>();
  const overlays = Array.isArray(props.config?.overlays) ? props.config.overlays : [];
  overlays.forEach((entry: any) => {
    if (entry && typeof entry === "object" && entry.artboard !== undefined && entry.artboard !== null) {
      const key = String(entry.artboard).trim();
      if (key) set.add(key);
    }
  });
  if (!set.size) set.add(String(props.defaultArtboard || "1"));
  return Array.from(set);
});

watch(
  artboardOptions,
  (opts) => {
    if (!opts.includes(activeArtboard.value)) {
      activeArtboard.value = opts[0] || "1";
    }
  },
  { immediate: true },
);

const activeOverlays = computed(() =>
  allOverlays.value.filter((item) => item.artboard === activeArtboard.value),
);

const selectedOverlay = computed(() =>
  activeOverlays.value.find((item) => item.uid === selectedUid.value) || null,
);

function handleStageBlankClick() {
  selectedUid.value = "";
}

function roundByUnit(val: number, unit: "%" | "px"): number {
  return unit === "px" ? Math.round(val) : Math.round(val * 10) / 10;
}

function emitNumericPatch(
  item: ParsedOverlayItem,
  field: "x" | "y" | "width" | "opacity",
  rawVal: string,
) {
  const num = Number(rawVal);
  if (!Number.isFinite(num)) return;
  if (field === "x" || field === "y") {
    emit("patch-overlay", {
      overlayIndex: item.overlayIndex,
      imageIndex: item.imageIndex,
      position: {
        x: field === "x" ? roundByUnit(num, item.posUnit) : item.x,
        y: field === "y" ? roundByUnit(num, item.posUnit) : item.y,
        unit: item.posUnit,
      },
    });
  } else if (field === "width") {
    const nextW = Math.max(1, roundByUnit(num, item.sizeUnit));
    emit("patch-overlay", {
      overlayIndex: item.overlayIndex,
      imageIndex: item.imageIndex,
      size: {
        width: nextW,
        ...(item.height !== undefined ? { height: item.height } : {}),
        unit: item.sizeUnit,
      },
    });
  } else if (field === "opacity") {
    emit("patch-overlay", {
      overlayIndex: item.overlayIndex,
      imageIndex: item.imageIndex,
      opacity: Math.max(0, Math.min(100, Math.round(num))),
    });
  }
}

// Drag & Resize interaction state
let activeInteraction: {
  mode: "drag" | "resize";
  item: ParsedOverlayItem;
  startClientX: number;
  startClientY: number;
  stageRect: DOMRect;
  origX: number;
  origY: number;
  origW: number;
  origH?: number;
} | null = null;

function startDrag(e: PointerEvent, item: ParsedOverlayItem) {
  selectedUid.value = item.uid;
  const stage = stageRef.value;
  if (!stage) return;
  activeInteraction = {
    mode: "drag",
    item,
    startClientX: e.clientX,
    startClientY: e.clientY,
    stageRect: stage.getBoundingClientRect(),
    origX: item.x,
    origY: item.y,
    origW: item.width,
    origH: item.height,
  };
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
}

function startResize(e: PointerEvent, item: ParsedOverlayItem) {
  selectedUid.value = item.uid;
  const stage = stageRef.value;
  if (!stage) return;
  activeInteraction = {
    mode: "resize",
    item,
    startClientX: e.clientX,
    startClientY: e.clientY,
    stageRect: stage.getBoundingClientRect(),
    origX: item.x,
    origY: item.y,
    origW: item.width,
    origH: item.height,
  };
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
}

function onPointerMove(e: PointerEvent) {
  if (!activeInteraction) return;
  const { mode, item, startClientX, startClientY, stageRect, origX, origY, origW, origH } =
    activeInteraction;
  if (!stageRect.width || !stageRect.height) return;

  const dxRatio = (e.clientX - startClientX) / stageRect.width;
  const dyRatio = (e.clientY - startClientY) / stageRect.height;

  if (mode === "drag") {
    const dx = item.posUnit === "px" ? dxRatio * canvasWidth.value : dxRatio * 100;
    const dy = item.posUnit === "px" ? dyRatio * canvasHeight.value : dyRatio * 100;
    emit("patch-overlay", {
      overlayIndex: item.overlayIndex,
      imageIndex: item.imageIndex,
      position: {
        x: roundByUnit(origX + dx, item.posUnit),
        y: roundByUnit(origY + dy, item.posUnit),
        unit: item.posUnit,
      },
    });
  } else if (mode === "resize") {
    const dw = item.sizeUnit === "px" ? dxRatio * canvasWidth.value : dxRatio * 100;
    const nextW = Math.max(2, roundByUnit(origW + dw, item.sizeUnit));
    const nextSize: { width: number; height?: number; unit: "%" | "px" } = {
      width: nextW,
      unit: item.sizeUnit,
    };
    if (origH !== undefined && origW > 0) {
      nextSize.height = Math.max(2, roundByUnit((origH * nextW) / origW, item.sizeUnit));
    }
    emit("patch-overlay", {
      overlayIndex: item.overlayIndex,
      imageIndex: item.imageIndex,
      size: nextSize,
    });
  }
}

function onPointerUp() {
  activeInteraction = null;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
}

onBeforeUnmount(() => {
  onPointerUp();
});
</script>

<style scoped>
.psd-sim-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-width: 0;
}

.psd-sim-preview__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.psd-sim-preview__artboards,
.psd-sim-preview__controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.psd-sim-preview__pill {
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--el-border-color-light);
  background: var(--el-fill-color-extra-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.psd-sim-preview__pill:hover {
  border-color: var(--el-border-color);
  color: var(--el-text-color-primary);
}

.psd-sim-preview__pill.is-active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 500;
}

.psd-sim-preview__seg {
  display: inline-flex;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  overflow: hidden;
  background: var(--el-fill-color-extra-light);
}

.psd-sim-preview__seg-btn {
  height: 24px;
  padding: 0 8px;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.psd-sim-preview__seg-btn + .psd-sim-preview__seg-btn {
  border-left: 1px solid var(--el-border-color-lighter);
}

.psd-sim-preview__seg-btn:hover {
  color: var(--el-text-color-primary);
}

.psd-sim-preview__seg-btn.is-active {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.psd-sim-preview__stage-wrap {
  flex: 1;
  min-height: 360px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
  background-color: var(--el-fill-color-darker);
  background-image:
    linear-gradient(45deg, var(--el-fill-color-light) 25%, transparent 25%),
    linear-gradient(-45deg, var(--el-fill-color-light) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--el-fill-color-light) 75%),
    linear-gradient(-45deg, transparent 75%, var(--el-fill-color-light) 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
  overflow: hidden;
  user-select: none;
}

.psd-sim-preview__stage {
  position: relative;
  width: 100%;
  max-width: 440px;
  max-height: 440px;
  background: var(--el-bg-color-overlay);
  border-radius: 4px;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
}

.psd-sim-preview__bg-layer {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
  transition: opacity 0.15s ease;
}

.psd-sim-preview__bg-layer.is-ghost-bg {
  opacity: 1;
}

.psd-sim-preview__bg-img {
  width: 100%;
  height: 100%;
  display: block;
}

.psd-sim-preview__local-bg {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: var(--el-fill-color-dark);
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.psd-sim-preview__subject-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  transition: opacity 0.15s ease;
}

.psd-sim-preview__subject-img.is-ghost {
  opacity: 0.45;
}

.psd-sim-preview__guides {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.psd-sim-preview__guide-v {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  border-left: 1px dashed rgba(255, 255, 255, 0.25);
}

.psd-sim-preview__guide-h {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  border-top: 1px dashed rgba(255, 255, 255, 0.25);
}

.psd-sim-preview__overlay {
  position: absolute;
  cursor: move;
  box-sizing: border-box;
  transform-origin: center center;
}

.psd-sim-preview__overlay.show-outline {
  outline: 1px dashed var(--el-color-primary-light-3);
}

.psd-sim-preview__overlay.is-selected {
  outline: 1.5px solid var(--el-color-primary);
  z-index: 10;
}

.psd-sim-preview__overlay-img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
  pointer-events: none;
}

.psd-sim-preview__overlay-placeholder {
  width: 100%;
  min-height: 28px;
  height: 100%;
  padding: 4px 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--el-color-primary-light-9);
  border: 1px dashed var(--el-color-primary);
  color: var(--el-text-color-primary);
  font-size: 11px;
  text-align: center;
  word-break: break-all;
}

.psd-sim-preview__badge {
  position: absolute;
  left: 0;
  top: -20px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 10px;
  line-height: 16px;
  white-space: nowrap;
  pointer-events: none;
}

.psd-sim-preview__resize-handle {
  position: absolute;
  right: -5px;
  bottom: -5px;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: var(--el-bg-color);
  border: 1.5px solid var(--el-color-primary);
  cursor: nwse-resize;
}

.psd-sim-preview__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  color: var(--el-text-color-placeholder);
  font-size: 12px;
  text-align: center;
}

.psd-sim-preview__inspector {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.psd-sim-preview__meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.psd-sim-preview__chip {
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);
  color: var(--el-text-color-secondary);
  font-size: 11px;
}

.psd-sim-preview__selected-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--el-color-primary-light-7);
  background: var(--el-color-primary-light-9);
}

.psd-sim-preview__selected-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-color-primary);
}

.psd-sim-preview__num-field {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  color: var(--el-text-color-regular);
}

.psd-sim-preview__num-field input {
  width: 52px;
  height: 22px;
  padding: 0 4px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  font-size: 11px;
  color: var(--el-text-color-primary);
}

.psd-sim-preview__num-field em {
  font-style: normal;
  color: var(--el-text-color-secondary);
}
</style>
