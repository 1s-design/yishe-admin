<template>
  <el-dialog
    :model-value="modelValue"
    :title="dialogTitle"
    width="680px"
    destroy-on-close
    append-to-body
    class="psd-variant-dialog"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="psd-variant-editor">
      <div class="psd-variant-editor__meta">
        <div class="psd-variant-editor__field">
          <label class="psd-variant-editor__label">
            方案名称 <span class="psd-variant-editor__req">*</span>
          </label>
          <el-input
            v-model="localName"
            size="small"
            placeholder="例如：创意加大鼠标垫 · 醒目黄橙"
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
          :rows="14"
          :autosize="{ minRows: 12, maxRows: 22 }"
          placeholder='{"smart_objects": [], "overlays": []}'
          class="psd-variant-editor__json-input"
          @input="jsonError = ''"
        />
        <div v-if="jsonError" class="psd-variant-editor__json-err">
          {{ jsonError }}
        </div>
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

export interface PsdConfigVariantDraft {
  variantId?: string;
  id?: string;
  name: string;
  description?: string;
  config: Record<string, any>;
}

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    initialValue?: PsdConfigVariantDraft | null;
    defaultArtboard?: string;
  }>(),
  {
    title: "编辑配置方案",
    initialValue: null,
    defaultArtboard: "1",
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

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return;
    const init = props.initialValue;
    localName.value = String(init?.name || "");
    localDescription.value = String(init?.description || "");
    const cfg =
      init?.config && typeof init.config === "object" && !Array.isArray(init.config)
        ? init.config
        : {};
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

function formatJson() {
  const parsed = parseConfigJson();
  if (!parsed) return;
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
    config: parsedConfig,
  });
  emit("update:modelValue", false);
}
</script>

<style scoped>
.psd-variant-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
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
</style>
