<template>
  <div
    class="vxe-data-table"
    :class="{
      'vxe-data-table--flat': flat,
      'vxe-data-table--bordered': bordered,
    }"
    :style="containerStyle"
  >
    <div v-if="$slots.toolbar" class="vxe-data-table__toolbar">
      <slot name="toolbar"></slot>
    </div>

    <div class="vxe-data-table__body">
      <div class="common-table">
        <vxe-grid
          ref="gridRef"
          v-bind="mergedGridProps"
          :data="data"
          :loading="loading"
          @checkbox-change="handleCheckboxChange"
          @checkbox-all="handleCheckboxAll"
        >
          <template v-for="slotName in gridSlotNames" :key="slotName" #[slotName]="slotProps">
            <slot :name="slotName" v-bind="slotProps || {}"></slot>
          </template>
        </vxe-grid>
      </div>
    </div>

    <div
      v-if="showPagination && (total > 0 || $slots['pagination-left'])"
      class="vxe-data-table__pagination"
    >
      <div v-if="$slots['pagination-left']" class="vxe-data-table__pagination-left">
        <slot name="pagination-left"></slot>
      </div>
      <div class="vxe-data-table__pagination-right">
        <Pagination
          :total="total"
          :page="page"
          :limit="limit"
          :page-sizes="pageSizes"
          :pager-count="pagerCount"
          @update:page="(val: number) => emit('update:page', val)"
          @update:limit="(val: number) => emit('update:limit', val)"
          @pagination="(payload: { page: number; limit: number }) => emit('pagination', payload)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useAttrs, useSlots } from "vue";
import {
  commonGridOptions,
  DEFAULT_TABLE_MIN_HEIGHT,
  DEFAULT_TABLE_OFFSET,
  useSharedWindowHeight,
} from "@/common/table";
import Pagination from "@/components/Pagination/index.vue";

const normalizeTableDimension = (value?: number | string): number | string | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number") return Number.isFinite(value) ? Math.max(0, Math.round(value)) : undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed));
  return trimmed;
};

defineOptions({
  name: "VxeDataTable",
  inheritAttrs: false,
});

const RESERVED_SLOTS = new Set(["toolbar", "pagination-left"]);

const props = withDefaults(
  defineProps<{
    /** 透传给 vxe-grid 的配置（会自动与 commonGridOptions 深度合并） */
    gridOptions?: Record<string, any>;
    /** 快捷列配置（传入时覆盖 gridOptions.columns） */
    columns?: any[];
    /** 列表数据 */
    data?: any[];
    /** 加载状态 */
    loading?: boolean;
    /** 行主键字段名，默认 id */
    rowKey?: string;
    /** 固定高度（传入时优先生效，支持数字 px 或 CSS 字符串如 '520px' / '60vh'） */
    height?: number | string;
    /** 最小高度，默认 360px */
    minHeight?: number | string;
    /** 最大高度（未传入且非固定高度时按视口高度自适应计算） */
    maxHeight?: number | string;
    /** 自适应高度扣减偏移量（顶栏 + 筛选区 + 分页区），默认 280px */
    heightOffset?: number;
    /** 是否锁定自适应高度为固定高度（开启后分页条位置恒定，表格内部滚动） */
    fixedHeight?: boolean;
    /** 是否展示底部分页条 */
    showPagination?: boolean;
    /** 总条数 */
    total?: number;
    /** 当前页码（v-model:page） */
    page?: number;
    /** 每页条数（v-model:limit） */
    limit?: number;
    /** 每页条数可选项 */
    pageSizes?: number[];
    /** 最大页码按钮数 */
    pagerCount?: number;
    /** 扁平模式（默认开启，贴合 ListPageLayout） */
    flat?: boolean;
    /** 是否显示外层 1px 卡片边框 */
    bordered?: boolean;
  }>(),
  {
    gridOptions: undefined,
    columns: undefined,
    data: () => [],
    loading: false,
    rowKey: "id",
    height: undefined,
    minHeight: DEFAULT_TABLE_MIN_HEIGHT,
    maxHeight: undefined,
    heightOffset: DEFAULT_TABLE_OFFSET,
    fixedHeight: false,
    showPagination: true,
    total: 0,
    page: 1,
    limit: 20,
    pageSizes: () => [10, 20, 30, 50, 100, 200, 500, 1000],
    pagerCount: undefined,
    flat: true,
    bordered: false,
  },
);

const emit = defineEmits<{
  (e: "update:page", value: number): void;
  (e: "update:limit", value: number): void;
  (e: "pagination", payload: { page: number; limit: number }): void;
  (e: "checkbox-change", payload: any): void;
  (e: "checkbox-all", payload: any): void;
  (e: "selection-change", records: any[]): void;
}>();

const attrs = useAttrs();
const slots = useSlots();
const gridRef = ref<any>(null);
const windowHeight = useSharedWindowHeight();

const gridSlotNames = computed(() =>
  Object.keys(slots).filter((name) => !RESERVED_SLOTS.has(name)),
);

const toNumericPx = (val: number | string | undefined, fallback: number): number => {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const match = val.trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/i);
    if (match) return Number(match[1]);
  }
  return fallback;
};

const resolvedMinHeight = computed<number | string>(
  () => normalizeTableDimension(props.minHeight) ?? DEFAULT_TABLE_MIN_HEIGHT,
);

const adaptiveHeight = computed<number>(() => {
  const minPx = toNumericPx(resolvedMinHeight.value, DEFAULT_TABLE_MIN_HEIGHT);
  return Math.max(windowHeight.value - props.heightOffset, minPx);
});

const resolvedHeight = computed<number | string | undefined>(() => {
  const explicit = normalizeTableDimension(props.height ?? props.gridOptions?.height);
  if (explicit !== undefined) return explicit;
  if (props.fixedHeight) return adaptiveHeight.value;
  return undefined;
});

const resolvedMaxHeight = computed<number | string | undefined>(() => {
  if (resolvedHeight.value !== undefined) return undefined;
  const explicit = normalizeTableDimension(props.maxHeight ?? props.gridOptions?.maxHeight);
  if (explicit !== undefined) return explicit;
  return adaptiveHeight.value;
});

const containerStyle = computed<Record<string, string>>(() => {
  const minVal =
    typeof resolvedMinHeight.value === "number"
      ? `${resolvedMinHeight.value}px`
      : String(resolvedMinHeight.value);
  return {
    "--vxe-data-table-min-height": minVal,
  };
});

const mergedGridProps = computed(() => {
  const incoming = props.gridOptions || {};
  const mergedRowConfig = {
    ...commonGridOptions.rowConfig,
    ...(props.rowKey ? { keyField: props.rowKey } : {}),
    ...(incoming.rowConfig || {}),
  };
  const mergedColumnConfig = {
    ...commonGridOptions.columnConfig,
    ...(incoming.columnConfig || {}),
  };

  const result: Record<string, any> = {
    ...commonGridOptions,
    ...incoming,
    ...attrs,
    rowConfig: mergedRowConfig,
    columnConfig: mergedColumnConfig,
    minHeight: resolvedMinHeight.value,
  };

  if (props.columns) {
    result.columns = props.columns;
  }

  if (resolvedHeight.value !== undefined) {
    result.height = resolvedHeight.value;
    delete result.maxHeight;
  } else if (resolvedMaxHeight.value !== undefined) {
    result.maxHeight = resolvedMaxHeight.value;
    delete result.height;
  }

  return result;
});

const emitSelection = (payload: any) => {
  const records =
    gridRef.value?.getCheckboxRecords?.() ??
    (Array.isArray(payload?.records) ? payload.records : []);
  emit("selection-change", records);
};

const handleCheckboxChange = (payload: any) => {
  emit("checkbox-change", payload);
  emitSelection(payload);
};

const handleCheckboxAll = (payload: any) => {
  emit("checkbox-all", payload);
  emitSelection(payload);
};

defineExpose({
  gridRef,
  getCheckboxRecords: (isFull?: boolean) => gridRef.value?.getCheckboxRecords?.(isFull) ?? [],
  clearCheckboxRow: () => gridRef.value?.clearCheckboxRow?.(),
  setCheckboxRow: (rows: any, checked: boolean) => gridRef.value?.setCheckboxRow?.(rows, checked),
  setAllCheckboxRow: (checked: boolean) => gridRef.value?.setAllCheckboxRow?.(checked),
  reloadData: (data: any[]) => gridRef.value?.reloadData?.(data),
  recalculate: (refull?: boolean) => gridRef.value?.recalculate?.(refull),
  scrollTo: (scrollLeft?: number | null, scrollTop?: number | null) =>
    gridRef.value?.scrollTo?.(scrollLeft, scrollTop),
});
</script>

<style scoped lang="scss">
.vxe-data-table {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  background: transparent;
}

.vxe-data-table--bordered {
  border: 1px solid var(--list-page-panel-border);
  border-radius: var(--list-page-panel-radius, 12px);
  background: var(--list-page-panel-bg);
  overflow: hidden;
}

:global(html.dark) .vxe-data-table--bordered {
  background: #000000;
}

.vxe-data-table__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
}

.vxe-data-table--bordered .vxe-data-table__toolbar {
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--list-page-panel-border);
}

.vxe-data-table__body {
  min-width: 0;
  min-height: 0;
  flex: 1;
}

.vxe-data-table__body :deep(.vxe-table),
.vxe-data-table__body :deep(.vxe-grid) {
  min-height: var(--vxe-data-table-min-height, var(--table-min-height, 360px));
}

.vxe-data-table__pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--list-page-panel-border);
}

.vxe-data-table--bordered .vxe-data-table__pagination {
  padding: 10px 14px;
}

.vxe-data-table__pagination-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.vxe-data-table__pagination-right {
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: flex-end;
}

.vxe-data-table__pagination :deep(.yishe-pagination) {
  margin: 0;
}

@media (width <= 768px) {
  .vxe-data-table__pagination {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .vxe-data-table__pagination-right {
    justify-content: stretch;
  }
}
</style>
