<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { Search } from "@element-plus/icons-vue";

export interface EntityPickerItem {
  value: string;
  title: string;
  meta?: string;
  searchText?: string;
}

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    selectedValues?: string[];
    items?: EntityPickerItem[];
    loading?: boolean;
    searchPlaceholder?: string;
    emptyText?: string;
    showQuantity?: boolean;
    quantities?: Record<string, number>;
    defaultQuantity?: number;
    minQuantity?: number;
    maxQuantity?: number;
    quantityUnit?: string;
  }>(),
  {
    title: "选择项目",
    selectedValues: () => [],
    items: () => [],
    loading: false,
    searchPlaceholder: "搜索...",
    emptyText: "暂无可选项",
    showQuantity: false,
    quantities: () => ({}),
    defaultQuantity: 1,
    minQuantity: 1,
    maxQuantity: 50,
    quantityUnit: "张",
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "confirm", values: string[], quantities: Record<string, number>): void;
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const keyword = ref("");
const draft = ref<string[]>([]);
const draftQuantities = ref<Record<string, number>>({});
const staleRemovedCount = ref(0);

const validValueSet = computed(() => new Set(props.items.map((item) => item.value)));

const clampQty = (val: unknown) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return props.defaultQuantity;
  return Math.max(props.minQuantity, Math.min(props.maxQuantity, Math.floor(n)));
};

const pruneStaleDraft = () => {
  if (props.loading) return;
  const validSet = validValueSet.value;
  const deduped = Array.from(new Set(draft.value));
  const valid = deduped.filter((v) => validSet.has(v));
  const removed = deduped.length - valid.length;
  if (removed > 0 || valid.length !== draft.value.length) {
    draft.value = valid;
    const nextQty: Record<string, number> = {};
    for (const v of valid) {
      nextQty[v] = clampQty(draftQuantities.value[v] ?? props.quantities?.[v] ?? props.defaultQuantity);
    }
    draftQuantities.value = nextQty;
    if (removed > 0) {
      staleRemovedCount.value += removed;
    }
  }
};

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      staleRemovedCount.value = 0;
      const next = Array.from(new Set((props.selectedValues || []).map(String)));
      draft.value = next;
      const qtyMap: Record<string, number> = {};
      for (const v of next) {
        qtyMap[v] = clampQty(props.quantities?.[v] ?? props.defaultQuantity);
      }
      draftQuantities.value = qtyMap;
      keyword.value = "";
      pruneStaleDraft();
    }
  },
);

watch([() => props.items, () => props.loading], () => {
  if (props.modelValue && !props.loading) {
    pruneStaleDraft();
  }
});

const selectedSet = computed(() => new Set(draft.value));

const filteredItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return props.items;
  return props.items.filter((item) => {
    const haystack = (item.searchText || `${item.title} ${item.meta || ""} ${item.value}`).toLowerCase();
    return haystack.includes(kw);
  });
});

const getQty = (value: string) => draftQuantities.value[value] ?? props.defaultQuantity;

const totalQuantity = computed(() =>
  draft.value.reduce((sum, val) => sum + getQty(val), 0),
);

const toggleItem = (value: string) => {
  const idx = draft.value.indexOf(value);
  if (idx >= 0) {
    draft.value.splice(idx, 1);
  } else {
    draft.value.push(value);
    if (draftQuantities.value[value] === undefined) {
      draftQuantities.value[value] = props.defaultQuantity;
    }
  }
};

const onQtyInput = (value: string, event: Event) => {
  const raw = (event.target as HTMLInputElement)?.value;
  if (raw === "") return;
  draftQuantities.value[value] = clampQty(raw);
};

const onQtyBlur = (value: string, event: Event) => {
  const target = event.target as HTMLInputElement;
  const clamped = clampQty(target?.value);
  draftQuantities.value[value] = clamped;
  if (target) target.value = String(clamped);
};

const clearAll = () => {
  draft.value = [];
  draftQuantities.value = {};
};

const handleConfirm = () => {
  pruneStaleDraft();
  const resultQuantities: Record<string, number> = {};
  for (const val of draft.value) {
    resultQuantities[val] = getQty(val);
  }
  emit("confirm", [...draft.value], resultQuantities);
  visible.value = false;
};
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="min(480px, 92vw)"
    top="10vh"
    append-to-body
    class="entity-picker-dialog"
    :close-on-click-modal="true"
  >
    <div class="ep-toolbar">
      <el-input
        v-model="keyword"
        size="small"
        clearable
        :prefix-icon="Search"
        :placeholder="searchPlaceholder"
      />
    </div>

    <div v-loading="loading" class="ep-list">
      <div v-if="!filteredItems.length" class="ep-empty">
        {{ keyword ? "无匹配项" : emptyText }}
      </div>
      <div
        v-for="item in filteredItems"
        :key="item.value"
        class="ep-row"
        :class="{ 'ep-row--selected': selectedSet.has(item.value) }"
        @click="toggleItem(item.value)"
      >
        <el-checkbox
          :model-value="selectedSet.has(item.value)"
          @click.stop
          @change="toggleItem(item.value)"
        />
        <span class="ep-row__title" :title="item.title">{{ item.title }}</span>
        <span v-if="item.meta" class="ep-row__meta">{{ item.meta }}</span>
        <div
          v-if="showQuantity && selectedSet.has(item.value)"
          class="ep-row__qty"
          @click.stop
        >
          <input
            type="number"
            class="ep-row__qty-input"
            :min="minQuantity"
            :max="maxQuantity"
            :value="getQty(item.value)"
            @input="onQtyInput(item.value, $event)"
            @blur="onQtyBlur(item.value, $event)"
          />
          <span class="ep-row__qty-unit">{{ quantityUnit }}</span>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="ep-footer">
        <div class="ep-footer__left">
          <span class="ep-footer__count">
            已选 {{ draft.length }} 项<template v-if="showQuantity && draft.length"> · 共 {{ totalQuantity }} {{ quantityUnit }}</template>
            <span v-if="staleRemovedCount > 0" class="ep-footer__pruned">（已过滤 {{ staleRemovedCount }} 项失效配置）</span>
          </span>
          <button v-if="draft.length" type="button" class="ep-footer__clear" @click="clearAll">
            清空
          </button>
        </div>
        <div class="ep-footer__right">
          <el-button size="small" @click="visible = false">取消</el-button>
          <el-button size="small" type="primary" @click="handleConfirm">确定</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
:deep(.entity-picker-dialog .el-dialog__body) {
  padding: 12px 16px;
}

:deep(.entity-picker-dialog .el-dialog__footer) {
  padding: 10px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.ep-toolbar {
  margin-bottom: 10px;
}

.ep-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 360px;
  min-height: 160px;
  overflow-y: auto;
}

.ep-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 160px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.ep-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.12s ease;

  &:hover {
    background: var(--el-fill-color-light);
  }

  &--selected {
    background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);

    &:hover {
      background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
    }
  }
}

.ep-row__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep-row__meta {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.ep-row__qty {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.ep-row__qty-input {
  width: 44px;
  height: 22px;
  padding: 0 4px;
  font-size: 12px;
  text-align: center;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  outline: none;

  &:focus {
    border-color: var(--el-color-primary);
  }
}

.ep-row__qty-unit {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.ep-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ep-footer__left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ep-footer__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.ep-footer__pruned {
  margin-left: 4px;
  font-size: 11px;
  color: var(--el-color-warning);
}

.ep-footer__clear {
  padding: 0;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  background: transparent;
  border: none;
  cursor: pointer;

  &:hover {
    color: var(--el-color-danger);
  }
}

.ep-footer__right {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
