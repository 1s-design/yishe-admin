<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  compactPsdImageIndexNumbers,
  inspectPsdImageIndexSegments,
  normalizePsdImageIndexes,
  parsePsdImageIndexes,
  validatePsdImageIndexes,
} from "../task-types/publish-product/platform-handlers/shared";

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    placeholder?: string;
    tooltip?: string;
    errorText?: string;
  }>(),
  {
    modelValue: "",
    placeholder: "留空使用全部，例如：1, 1-3, shuffle(1-5:4), random(1,3,5)",
    tooltip: "",
    errorText: "",
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const innerValue = computed({
  get: () => props.modelValue ?? "",
  set: (val: string) => emit("update:modelValue", val),
});

const isValid = computed(() => validatePsdImageIndexes(innerValue.value));
const parsedSegments = computed(() =>
  isValid.value ? inspectPsdImageIndexSegments(innerValue.value) : [],
);

const hasRandomLogic = computed(() =>
  parsedSegments.value.some((seg) => seg.type === "random" || seg.type === "shuffle"),
);

const previewIndexes = ref<number[]>([]);

function rerollPreview() {
  if (!isValid.value || !normalizePsdImageIndexes(innerValue.value)) {
    previewIndexes.value = [];
    return;
  }
  previewIndexes.value = parsePsdImageIndexes(innerValue.value);
}

watch(
  () => innerValue.value,
  () => {
    rerollPreview();
  },
  { immediate: true },
);

const quickPresets = [
  { label: "全部按序", value: "", desc: "留空，按模板原顺序输出全部图片" },
  { label: "3图全随机", value: "shuffle(1-3)", desc: "第 1~3 张全部随机打乱输出" },
  { label: "5图全随机", value: "shuffle(1-5)", desc: "第 1~5 张全部随机打乱输出" },
  { label: "5图随机取4张", value: "shuffle(1-5:4)", desc: "第 1~5 张中不重复随机取 4 张" },
  { label: "固定首图+后2张随机", value: "1,shuffle(2-3)", desc: "第 1 张固定，第 2~3 张打乱" },
  { label: "固定首图+后4取3", value: "1,shuffle(2-5:3)", desc: "第 1 张固定，第 2~5 张中随机取 3 张" },
];

function applyPreset(value: string) {
  innerValue.value = value;
}

function isPresetActive(value: string) {
  return normalizePsdImageIndexes(innerValue.value) === normalizePsdImageIndexes(value);
}

function removeSegmentAt(index: number) {
  const next = parsedSegments.value
    .filter((_, idx) => idx !== index)
    .map((item) => item.raw)
    .join(",");
  innerValue.value = next;
}

// ── 可视化积木弹窗（固定 / 随机打乱或抽取 / 随机抽1张） ──
type BuilderMode = "fixed" | "shuffle" | "random";
const builderVisible = ref(false);
const builderMode = ref<BuilderMode>("shuffle");
const selectedNumbers = ref<number[]>([1, 2, 3]);
const builderPickCount = ref<number | undefined>(undefined);
const maxQuickNumber = ref(10);

const numberGrid = computed(() =>
  Array.from({ length: maxQuickNumber.value }, (_, idx) => idx + 1),
);

watch(
  () => selectedNumbers.value.length,
  (len) => {
    if (len <= 1) {
      builderPickCount.value = undefined;
    } else if (builderPickCount.value !== undefined && builderPickCount.value > len) {
      builderPickCount.value = len;
    }
  },
);

const builderTitle = computed(() => {
  if (builderMode.value === "shuffle") return "添加「随机打乱 / 抽取」规则（不重复随机输出全部或指定张数）";
  if (builderMode.value === "random") return "添加「随机抽 1 张」规则（从候选中随机选 1 张）";
  return "添加「固定顺序」图片";
});

const builderPreviewExpression = computed(() => {
  const compact = compactPsdImageIndexNumbers(selectedNumbers.value);
  if (!compact) return "";
  if (builderMode.value === "shuffle") {
    const count = builderPickCount.value;
    if (count && count >= 1 && count < selectedNumbers.value.length) {
      return `shuffle(${compact}:${count})`;
    }
    return `shuffle(${compact})`;
  }
  if (builderMode.value === "random") return `random(${compact})`;
  return compact;
});

function openBuilder(mode: BuilderMode) {
  builderMode.value = mode;
  builderPickCount.value = undefined;
  if (mode === "shuffle") {
    selectedNumbers.value = [1, 2, 3, 4, 5];
  } else if (mode === "random") {
    selectedNumbers.value = [1, 2, 3];
  } else {
    selectedNumbers.value = [1];
  }
  builderVisible.value = true;
}

function toggleNumber(n: number) {
  if (selectedNumbers.value.includes(n)) {
    selectedNumbers.value = selectedNumbers.value.filter((item) => item !== n);
  } else {
    selectedNumbers.value = [...selectedNumbers.value, n].sort((a, b) => a - b);
  }
}

function selectQuickRange(start: number, end: number) {
  const list: number[] = [];
  for (let i = start; i <= end; i += 1) list.push(i);
  selectedNumbers.value = list;
}

function confirmBuilder(replaceAll = false) {
  const expr = builderPreviewExpression.value;
  if (!expr) return;
  const current = normalizePsdImageIndexes(innerValue.value);
  if (replaceAll || !current) {
    innerValue.value = expr;
  } else {
    innerValue.value = `${current},${expr}`;
  }
  builderVisible.value = false;
}
</script>

<template>
  <div class="psd-indexes-editor">
    <!-- 主输入框 + 可视化添加按钮 -->
    <div class="psd-indexes-editor__top">
      <el-input
        v-model="innerValue"
        clearable
        class="psd-indexes-editor__input"
        :placeholder="placeholder"
      />
      <div class="psd-indexes-editor__builders">
        <el-button size="small" @click="openBuilder('shuffle')">+ 随机打乱/抽取</el-button>
        <el-button size="small" @click="openBuilder('random')">+ 随机抽1张</el-button>
        <el-button size="small" @click="openBuilder('fixed')">+ 固定图</el-button>
      </div>
    </div>

    <!-- 快捷常用场景 -->
    <div class="psd-indexes-editor__presets">
      <span class="psd-indexes-editor__label">快捷：</span>
      <button
        v-for="preset in quickPresets"
        :key="preset.label"
        type="button"
        class="psd-indexes-editor__preset-btn"
        :class="{ 'is-active': isPresetActive(preset.value) }"
        :title="preset.desc"
        @click="applyPreset(preset.value)"
      >
        {{ preset.label }}
      </button>
    </div>

    <!-- 可视化积木面板（展开式，点击 + 按钮打开） -->
    <div v-if="builderVisible" class="psd-indexes-editor__builder-panel">
      <div class="psd-indexes-editor__builder-header">
        <span class="psd-indexes-editor__builder-title">{{ builderTitle }}</span>
        <button
          type="button"
          class="psd-indexes-editor__builder-close"
          @click="builderVisible = false"
        >
          ×
        </button>
      </div>

      <div class="psd-indexes-editor__builder-quick">
        <span class="psd-indexes-editor__label">快速选：</span>
        <button type="button" class="psd-indexes-editor__mini-btn" @click="selectQuickRange(1, 3)">
          前3张 (1-3)
        </button>
        <button type="button" class="psd-indexes-editor__mini-btn" @click="selectQuickRange(1, 5)">
          前5张 (1-5)
        </button>
        <button type="button" class="psd-indexes-editor__mini-btn" @click="selectQuickRange(2, 3)">
          第2~3张
        </button>
        <button type="button" class="psd-indexes-editor__mini-btn" @click="selectQuickRange(2, 5)">
          第2~5张
        </button>
        <button
          type="button"
          class="psd-indexes-editor__mini-btn"
          @click="maxQuickNumber = maxQuickNumber === 10 ? 20 : 10"
        >
          {{ maxQuickNumber === 10 ? "展开到20" : "收起到10" }}
        </button>
      </div>

      <div class="psd-indexes-editor__num-grid">
        <button
          v-for="n in numberGrid"
          :key="n"
          type="button"
          class="psd-indexes-editor__num-btn"
          :class="{ 'is-selected': selectedNumbers.includes(n) }"
          @click="toggleNumber(n)"
        >
          {{ n }}
        </button>
      </div>

      <div v-if="builderMode === 'shuffle'" class="psd-indexes-editor__builder-count">
        <span class="psd-indexes-editor__label">抽取张数：</span>
        <el-input-number
          v-model="builderPickCount"
          size="small"
          :min="1"
          :max="Math.max(1, selectedNumbers.length)"
          controls-position="right"
          placeholder="全部"
          class="psd-indexes-editor__count-input"
        />
        <button
          type="button"
          class="psd-indexes-editor__mini-btn"
          :class="{ 'is-active': !builderPickCount || builderPickCount >= selectedNumbers.length }"
          @click="builderPickCount = undefined"
        >
          全部
        </button>
        <button
          v-if="selectedNumbers.length >= 2"
          type="button"
          class="psd-indexes-editor__mini-btn"
          :class="{ 'is-active': builderPickCount === selectedNumbers.length - 1 }"
          @click="builderPickCount = selectedNumbers.length - 1"
        >
          随机取{{ selectedNumbers.length - 1 }}张
        </button>
        <span class="psd-indexes-editor__count-hint">留空或等于已选数量则全部打乱</span>
      </div>

      <div class="psd-indexes-editor__builder-footer">
        <span class="psd-indexes-editor__builder-preview">
          将生成：<code>{{ builderPreviewExpression || "请先点选图片序号" }}</code>
        </span>
        <div class="psd-indexes-editor__builder-actions">
          <el-button size="small" @click="builderVisible = false">取消</el-button>
          <el-button
            v-if="normalizePsdImageIndexes(innerValue)"
            size="small"
            :disabled="!builderPreviewExpression"
            @click="confirmBuilder(true)"
          >
            替换当前
          </el-button>
          <el-button
            size="small"
            type="primary"
            :disabled="!builderPreviewExpression"
            @click="confirmBuilder(false)"
          >
            {{ normalizePsdImageIndexes(innerValue) ? "追加到末尾" : "确定应用" }}
          </el-button>
        </div>
      </div>
    </div>

    <!-- 当前规则可视化标签 + 模拟结果 -->
    <div v-if="isValid && parsedSegments.length > 0" class="psd-indexes-editor__summary">
      <div class="psd-indexes-editor__chips">
        <span
          v-for="(seg, idx) in parsedSegments"
          :key="`${seg.raw}-${idx}`"
          class="psd-indexes-editor__chip"
          :class="`is-${seg.type}`"
        >
          <span>{{ seg.label }}</span>
          <button
            type="button"
            class="psd-indexes-editor__chip-close"
            title="移除此段"
            @click="removeSegmentAt(idx)"
          >
            ×
          </button>
        </span>
      </div>
      <div class="psd-indexes-editor__preview-row">
        <span class="psd-indexes-editor__preview-text">
          {{ hasRandomLogic ? "模拟本次顺序" : "输出顺序" }}：
          <strong>{{ previewIndexes.map((n) => `图${n}`).join(" → ") }}</strong>
        </span>
        <button
          v-if="hasRandomLogic"
          type="button"
          class="psd-indexes-editor__reroll-btn"
          @click="rerollPreview"
        >
          换一组看看
        </button>
      </div>
    </div>

    <div v-if="errorText" class="psd-indexes-editor__error">
      {{ errorText }}
    </div>
    <div v-else-if="tooltip" class="psd-indexes-editor__tip">
      {{ tooltip }}
    </div>
  </div>
</template>

<style scoped lang="less">
.psd-indexes-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(100%, 760px);
}

.psd-indexes-editor__top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.psd-indexes-editor__input {
  flex: 1 1 280px;
  min-width: 220px;
}

.psd-indexes-editor__builders {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.psd-indexes-editor__presets {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.psd-indexes-editor__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  user-select: none;
}

.psd-indexes-editor__preset-btn,
.psd-indexes-editor__mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  padding: 0 9px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ui-radius-sm, 6px);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;

  &:hover {
    color: var(--el-color-primary);
    border-color: color-mix(in srgb, var(--el-color-primary) 45%, transparent);
    background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);
  }

  &.is-active {
    color: #fff;
    background: var(--el-color-primary);
    border-color: var(--el-color-primary);
    font-weight: 500;
  }
}

.psd-indexes-editor__builder-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--ui-radius-md, 9px);
  background: var(--el-fill-color-lighter);
}

.psd-indexes-editor__builder-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.psd-indexes-editor__builder-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.psd-indexes-editor__builder-close {
  width: 22px;
  height: 22px;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  border-radius: 4px;

  &:hover {
    color: var(--el-text-color-primary);
    background: var(--el-fill-color);
  }
}

.psd-indexes-editor__builder-quick {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.psd-indexes-editor__num-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.psd-indexes-editor__num-btn {
  min-width: 34px;
  height: 30px;
  padding: 0 8px;
  font-size: 12.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: var(--ui-radius-sm, 6px);
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;

  &:hover {
    border-color: var(--el-color-primary);
    color: var(--el-color-primary);
  }

  &.is-selected {
    color: #fff;
    background: var(--el-color-primary);
    border-color: var(--el-color-primary);
  }
}

.psd-indexes-editor__builder-count {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.psd-indexes-editor__count-input {
  width: 96px;
}

.psd-indexes-editor__count-hint {
  font-size: 11.5px;
  color: var(--el-text-color-placeholder);
}

.psd-indexes-editor__builder-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.psd-indexes-editor__builder-preview {
  font-size: 12px;
  color: var(--el-text-color-secondary);

  code {
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    color: var(--el-text-color-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }
}

.psd-indexes-editor__builder-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.psd-indexes-editor__summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--ui-radius-sm, 6px);
  background: var(--el-fill-color-blank);
}

.psd-indexes-editor__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.psd-indexes-editor__chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  font-size: 12px;
  border-radius: var(--ui-radius-sm, 6px);
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);

  &.is-shuffle {
    background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
    border-color: color-mix(in srgb, var(--el-color-primary) 28%, transparent);
    color: var(--el-color-primary);
  }

  &.is-random {
    background: color-mix(in srgb, var(--el-color-warning) 12%, transparent);
    border-color: color-mix(in srgb, var(--el-color-warning) 30%, transparent);
    color: var(--el-color-warning-dark-2, #b88230);
  }
}

.psd-indexes-editor__chip-close {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 14px;
  line-height: 1;
  color: currentColor;
  opacity: 0.6;
  cursor: pointer;

  &:hover {
    opacity: 1;
  }
}

.psd-indexes-editor__preview-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  strong {
    color: var(--el-text-color-primary);
    font-weight: 500;
  }
}

.psd-indexes-editor__reroll-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12px;
  color: var(--el-color-primary);
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.psd-indexes-editor__tip {
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}

.psd-indexes-editor__error {
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-color-danger);
}
</style>
