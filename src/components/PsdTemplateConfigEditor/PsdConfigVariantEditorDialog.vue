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
  }>(),
  {
    title: "编辑配置方案",
    initialValue: null,
    defaultArtboard: "1",
    templateThumbnail: "",
    templateFileInfo: null,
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

@media (max-width: 960px) {
  .psd-variant-workbench {
    grid-template-columns: 1fr;
  }
}
</style>
