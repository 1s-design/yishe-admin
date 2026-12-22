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
  }>(),
  {
    title: "选择项目",
    selectedValues: () => [],
    items: () => [],
    loading: false,
    searchPlaceholder: "搜索...",
    emptyText: "暂无可选项",
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "confirm", values: string[]): void;
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const keyword = ref("");
const draft = ref<string[]>([]);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      draft.value = [...(props.selectedValues || []).map(String)];
      keyword.value = "";
    }
  },
);

const selectedSet = computed(() => new Set(draft.value));

const filteredItems = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return props.items;
  return props.items.filter((item) => {
    const haystack = (item.searchText || `${item.title} ${item.meta || ""} ${item.value}`).toLowerCase();
    return haystack.includes(kw);
  });
});

const toggleItem = (value: string) => {
  const idx = draft.value.indexOf(value);
  if (idx >= 0) {
    draft.value.splice(idx, 1);
  } else {
    draft.value.push(value);
  }
};

const clearAll = () => {
  draft.value = [];
};

const handleConfirm = () => {
  emit("confirm", [...draft.value]);
  visible.value = false;
};
</script>

<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="min(460px, 92vw)"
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
      </div>
    </div>

    <template #footer>
      <div class="ep-footer">
        <div class="ep-footer__left">
          <span class="ep-footer__count">已选 {{ draft.length }} 项</span>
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
