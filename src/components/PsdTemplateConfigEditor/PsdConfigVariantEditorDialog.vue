<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="min(1280px, 94vw)"
    destroy-on-close
    append-to-body
    class="psd-variant-dialog"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="psd-variant-workbench">
      <!-- Left: meta + JSON config -->
      <div class="psd-variant-editor">
        <div class="psd-variant-editor__meta">
          <div class="psd-variant-editor__field">
            <label class="psd-variant-editor__label">
              方案名称 <span class="psd-variant-editor__req">*</span>
            </label>
            <el-input
              v-model="localName"
              size="small"
              placeholder="例如：红蓝RGB电竞桌面背景"
              maxlength="60"
            />
          </div>
          <div class="psd-variant-editor__field">
            <label class="psd-variant-editor__label">说明（选填）</label>
            <el-input
              v-model="localDescription"
              size="small"
              placeholder="用途/卖点备注"
              maxlength="120"
            />
          </div>
        </div>

        <div v-if="hasTemplateAssets" class="psd-variant-picker">
          <div class="psd-variant-picker__head">
            <div class="psd-variant-picker__tabs">
              <button
                type="button"
                class="psd-variant-picker__tab"
                :class="{ 'is-active': pickerKind === 'background' }"
                @click="pickerKind = 'background'"
              >
                背景图 ({{ assetBackgrounds.length }})
              </button>
              <button
                type="button"
                class="psd-variant-picker__tab"
                :class="{ 'is-active': pickerKind === 'overlay' }"
                @click="pickerKind = 'overlay'"
              >
                装饰图 ({{ assetOverlays.length }})
              </button>
            </div>
            <span class="psd-variant-picker__tip">
              {{ pickerKind === 'background' ? '点击替换背景' : '点击叠加装饰' }}
            </span>
          </div>
          <div v-if="activePickerList.length" class="psd-variant-picker__strip">
            <button
              v-for="asset in activePickerList"
              :key="asset.id"
              type="button"
              class="psd-variant-picker__item"
              :class="{ 'is-overlay': pickerKind === 'overlay' }"
              :title="asset.name"
              @click="applyTemplateAsset(asset)"
            >
              <img
                :src="getPreviewImageUrl(asset.url, { width: 120, height: 120, quality: 82 })"
                class="psd-variant-picker__thumb"
                loading="lazy"
              />
              <span class="psd-variant-picker__name">{{ asset.name }}</span>
            </button>
          </div>
          <div v-else class="psd-variant-picker__empty">暂无此类素材</div>
        </div>

        <div class="psd-variant-editor__json-section">
          <div class="psd-variant-editor__section-head">
            <label class="psd-variant-editor__label">
              配置 JSON <span class="psd-variant-editor__req">*</span>
            </label>
            <el-button size="small" text type="primary" @click="formatJson">
              格式化 JSON
            </el-button>
          </div>
          <el-input
            v-model="rawJsonText"
            type="textarea"
            :rows="19"
            :autosize="{ minRows: 17, maxRows: 24 }"
            placeholder='{"smart_objects": [], "overlays": []}'
            class="psd-variant-editor__json-input"
            @input="handleJsonInput"
          />
          <div v-if="jsonError" class="psd-variant-editor__json-err">
            {{ jsonError }}
          </div>
        </div>
      </div>

      <!-- Right: live simulated preview canvas -->
      <div class="psd-variant-preview-pane">
        <PsdConfigVariantPreviewCanvas
          :config="liveParsedConfig"
          :template-thumbnail="templateThumbnail"
          :template-file-info="templateFileInfo"
          :default-artboard="defaultArtboard"
          @patch-overlay="handlePatchOverlay"
        />
      </div>
    </div>

    <template #footer>
      <div class="psd-variant-dialog__footer">
        <el-button size="small" @click="emit('update:modelValue', false)">
          取消
        </el-button>
        <el-button size="small" type="primary" @click="handleConfirm">
          确定保存
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import PsdConfigVariantPreviewCanvas, {
  type OverlayPatchPayload,
} from "./PsdConfigVariantPreviewCanvas.vue";
import type { PsdTemplateAssetItem, PsdTemplateAssets } from "./PsdTemplateAssetLibrary.vue";
import { getPreviewImageUrl } from "@/utils/image";

export interface PsdConfigVariantDraft {
  variantId?: string;
  id?: string;
  name: string;
  description?: string;
  previewUrl?: string;
  tags?: string[];
  config: Record<string, any>;
}

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    initialValue?: PsdConfigVariantDraft | null;
    defaultArtboard?: string;
    templateThumbnail?: string;
    templateFileInfo?: Record<string, any> | null;
    templateAssets?: PsdTemplateAssets | null;
  }>(),
  {
    title: "编辑配置方案",
    initialValue: null,
    defaultArtboard: "1",
    templateThumbnail: "",
    templateFileInfo: null,
    templateAssets: null,
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "confirm", payload: PsdConfigVariantDraft): void;
}>();

const dialogTitle = computed(() => props.title || "编辑配置方案");

const localName = ref("");
const localDescription = ref("");
const rawJsonText = ref("");
const jsonError = ref("");
const liveParsedConfig = ref<Record<string, any>>({});
const pickerKind = ref<"background" | "overlay">("background");

const assetBackgrounds = computed(() =>
  Array.isArray(props.templateAssets?.backgrounds) ? props.templateAssets!.backgrounds : [],
);
const assetOverlays = computed(() =>
  Array.isArray(props.templateAssets?.overlays) ? props.templateAssets!.overlays : [],
);
const hasTemplateAssets = computed(
  () => assetBackgrounds.value.length > 0 || assetOverlays.value.length > 0,
);
const activePickerList = computed(() =>
  pickerKind.value === "overlay" ? assetOverlays.value : assetBackgrounds.value,
);

function applyTemplateAsset(asset: PsdTemplateAssetItem) {
  const next = JSON.parse(JSON.stringify(liveParsedConfig.value || {}));
  if (asset.kind === "background") {
    if (!Array.isArray(next.smart_objects)) next.smart_objects = [];
    const isBgSlot = (s: any) => {
      if (!s || typeof s !== "object") return false;
      if (s.is_background) return true;
      const n = String(s.smart_object_name || s.layer_name || "").toLowerCase();
      return n.includes("background") || n.includes("背景") || /(^|[\s_-])bg($|[\s_-])/i.test(n);
    };
    const bgSlot = next.smart_objects.find(isBgSlot);
    if (bgSlot) {
      bgSlot.fixed_image_url = asset.url;
      bgSlot.disabled = false;
      if (!bgSlot.resize_mode) bgSlot.resize_mode = "cover";
    } else {
      next.smart_objects.push({
        smart_object_name: "background",
        resize_mode: "cover",
        fixed_image_url: asset.url,
        disabled: false,
        rotation: 0,
      });
    }
    ElMessage.success(`已应用背景：${asset.name}`);
  } else {
    if (!Array.isArray(next.overlays)) next.overlays = [];
    const targetBoard = Number(props.defaultArtboard) || 1;
    let boardEntry = next.overlays.find(
      (ov: any) => ov && typeof ov === "object" && String(ov.artboard ?? "1") === String(targetBoard),
    );
    if (!boardEntry) {
      boardEntry = { artboard: targetBoard, images: [] };
      next.overlays.push(boardEntry);
    }
    if (!Array.isArray(boardEntry.images)) boardEntry.images = [];
    boardEntry.images.push({
      image_path: asset.url,
      position: { x: 0, y: 0, unit: "%" },
      size: { width: 100, unit: "%" },
      opacity: 100,
    });
    ElMessage.success(`已叠加装饰：${asset.name}`);
  }
  liveParsedConfig.value = next;
  rawJsonText.value = JSON.stringify(next, null, 2);
  jsonError.value = "";
}

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return;
    const init = props.initialValue;
    localName.value = String(init?.name || "");
    localDescription.value = String(init?.description || "");
    const cfg =
      init?.config && typeof init.config === "object" && !Array.isArray(init.config)
        ? JSON.parse(JSON.stringify(init.config))
        : {};
    liveParsedConfig.value = cfg;
    rawJsonText.value = JSON.stringify(cfg, null, 2);
    jsonError.value = "";
  },
  { immediate: true },
);

function parseConfigJson(): Record<string, any> | null {
  const trimmed = String(rawJsonText.value || "").trim();
  if (!trimmed) {
    jsonError.value = "";
    return {};
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      jsonError.value = "配置必须是合法的 JSON 对象（以 { } 包裹）";
      return null;
    }
    jsonError.value = "";
    return parsed;
  } catch (err: any) {
    jsonError.value = `JSON 格式错误：${err?.message || "请检查语法"}`;
    return null;
  }
}

function handleJsonInput() {
  const trimmed = String(rawJsonText.value || "").trim();
  if (!trimmed) {
    jsonError.value = "";
    liveParsedConfig.value = {};
    return;
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      liveParsedConfig.value = parsed;
      jsonError.value = "";
    } else {
      jsonError.value = "配置必须是合法的 JSON 对象（以 { } 包裹）";
    }
  } catch (err: any) {
    // Keep last valid liveParsedConfig while user is typing
    jsonError.value = `JSON 格式错误：${err?.message || "请检查语法"}`;
  }
}

function handlePatchOverlay(patch: OverlayPatchPayload) {
  const next = JSON.parse(JSON.stringify(liveParsedConfig.value || {}));
  if (!Array.isArray(next.overlays)) return;
  const entry = next.overlays[patch.overlayIndex];
  if (!entry || typeof entry !== "object") return;

  const target =
    patch.imageIndex >= 0 && Array.isArray(entry.images)
      ? entry.images[patch.imageIndex]
      : entry;
  if (!target || typeof target !== "object") return;

  if (patch.position) {
    target.position = {
      ...(target.position && typeof target.position === "object" ? target.position : {}),
      ...patch.position,
    };
  }
  if (patch.size) {
    const mergedSize: Record<string, any> = {
      ...(target.size && typeof target.size === "object" ? target.size : {}),
      ...patch.size,
    };
    if (patch.size.height === undefined) {
      delete mergedSize.height;
    }
    target.size = mergedSize;
  }
  if (patch.opacity !== undefined) {
    target.opacity = patch.opacity;
  }

  liveParsedConfig.value = next;
  rawJsonText.value = JSON.stringify(next, null, 2);
  jsonError.value = "";
}

function formatJson() {
  const parsed = parseConfigJson();
  if (!parsed) return;
  liveParsedConfig.value = parsed;
  rawJsonText.value = JSON.stringify(parsed, null, 2);
}

function handleConfirm() {
  const name = localName.value.trim();
  if (!name) {
    ElMessage.warning("请填写配置方案名称");
    return;
  }

  const parsedConfig = parseConfigJson();
  if (!parsedConfig) {
    ElMessage.error(jsonError.value || "JSON 格式错误");
    return;
  }

  emit("confirm", {
    variantId: props.initialValue?.variantId,
    id: props.initialValue?.id,
    name,
    description: localDescription.value.trim() || undefined,
    previewUrl: props.initialValue?.previewUrl,
    tags: props.initialValue?.tags,
    config: parsedConfig,
  });
  emit("update:modelValue", false);
}
</script>

<style scoped>
.psd-variant-workbench {
  display: grid;
  grid-template-columns: minmax(380px, 1fr) minmax(420px, 1.05fr);
  gap: 16px;
  align-items: stretch;
}

.psd-variant-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.psd-variant-preview-pane {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.psd-variant-editor__meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.psd-variant-editor__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.psd-variant-editor__label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-regular, #374151);
}

.psd-variant-editor__req {
  color: #ef4444;
}

.psd-variant-editor__json-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.psd-variant-editor__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.psd-variant-editor__json-input :deep(textarea) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
}

.psd-variant-editor__json-err {
  font-size: 12px;
  color: #ef4444;
}

.psd-variant-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.psd-variant-picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 7px;
  background: var(--el-fill-color-extra-light);
}

.psd-variant-picker__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.psd-variant-picker__tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.psd-variant-picker__tab {
  appearance: none;
  height: 24px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  cursor: pointer;
}

.psd-variant-picker__tab.is-active {
  background: var(--el-bg-color);
  border-color: var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.psd-variant-picker__tip {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.psd-variant-picker__strip {
  display: flex;
  align-items: stretch;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.psd-variant-picker__item {
  appearance: none;
  flex: 0 0 68px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
  cursor: pointer;
  text-align: left;
}

.psd-variant-picker__item:hover {
  border-color: var(--el-color-primary);
}

.psd-variant-picker__thumb {
  width: 60px;
  height: 44px;
  border-radius: 4px;
  object-fit: cover;
  background: #1a1f28;
  display: block;
}

.psd-variant-picker__item.is-overlay .psd-variant-picker__thumb {
  object-fit: contain;
  background: #252b36;
}

.psd-variant-picker__name {
  width: 60px;
  font-size: 10px;
  line-height: 1.2;
  color: var(--el-text-color-regular);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.psd-variant-picker__empty {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  padding: 4px 2px;
}

@media (max-width: 960px) {
  .psd-variant-workbench {
    grid-template-columns: 1fr;
  }
}
</style>
