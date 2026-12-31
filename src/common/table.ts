import { computed, ref, type ComputedRef, type Ref } from "vue";
import { formatTimestamp } from "@/common/date";

// 全局共享单例窗口尺寸监听（120ms 防抖），避免每个表格/缓存页面都各自挂载 window.resize 监听器
const sharedWindowWidth = ref<number>(typeof window !== "undefined" ? window.innerWidth : 1440);
const sharedWindowHeight = ref<number>(typeof window !== "undefined" ? window.innerHeight : 900);
let resizeListenerBound = false;
let resizeDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function ensureSharedResizeListener() {
  if (typeof window !== "undefined" && !resizeListenerBound) {
    resizeListenerBound = true;
    sharedWindowWidth.value = window.innerWidth;
    sharedWindowHeight.value = window.innerHeight;
    window.addEventListener(
      "resize",
      () => {
        if (resizeDebounceTimer) {
          clearTimeout(resizeDebounceTimer);
        }
        resizeDebounceTimer = setTimeout(() => {
          resizeDebounceTimer = null;
          sharedWindowWidth.value = window.innerWidth;
          sharedWindowHeight.value = window.innerHeight;
        }, 120);
      },
      { passive: true },
    );
  }
}

export function useSharedWindowHeight(): Ref<number> {
  ensureSharedResizeListener();
  return sharedWindowHeight;
}

export function useSharedWindowSize(): { width: Ref<number>; height: Ref<number> } {
  ensureSharedResizeListener();
  return {
    width: sharedWindowWidth,
    height: sharedWindowHeight,
  };
}

export const TABLE_TIME_COLUMN_WIDTH = 168;
export const TABLE_OPERATION_COLUMN_WIDTH = 96;

export const DEFAULT_TABLE_MIN_HEIGHT = 360;
export const DEFAULT_TABLE_MAX_HEIGHT = 820;
export const DEFAULT_TABLE_OFFSET = 280;

export interface TableHeightOptions {
  /** 固定高度（传入时优先作为 height，支持数字 px 或 CSS 字符串如 '520px' / '60vh'） */
  height?: number | string;
  /** 最小高度，默认 360px */
  minHeight?: number | string;
  /** 最大高度（未传入时按视口高度自适应计算） */
  maxHeight?: number | string;
  /** 自适应模式下扣减的顶部导航/筛选/分页垂直空间，默认 280px */
  offset?: number;
  /** 是否开启固定高度模式：true 时将自适应计算结果同时锁定为 height，避免分页条上下跳动 */
  fixedHeight?: boolean;
}

export function normalizeTableDimension(value?: number | string): number | string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number") return Number.isFinite(value) ? Math.max(0, Math.round(value)) : undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed));
  return trimmed;
}

function toNumericPx(value: number | string | undefined, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const match = value.trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/i);
    if (match) return Number(match[1]);
  }
  return fallback;
}

/**
 * 统一表格自适应最大高度 Hook
 * @param offset 顶部导航、筛选表单、间距与分页所占用的垂直空间，默认 280px
 * @param minHeight 保底最小高度，默认 360px
 */
export function useTableMaxHeight(
  offset = DEFAULT_TABLE_OFFSET,
  minHeight = DEFAULT_TABLE_MIN_HEIGHT,
): ComputedRef<number> {
  const height = useSharedWindowHeight();
  return computed(() => Math.max(height.value - offset, minHeight));
}

/**
 * 统一表格高度（固定高度 / 最小高度 / 最大高度）计算 Hook
 */
export function useTableHeight(options: TableHeightOptions = {}) {
  const windowHeight = useSharedWindowHeight();

  const resolvedMinHeight = computed<number | string>(
    () => normalizeTableDimension(options.minHeight) ?? DEFAULT_TABLE_MIN_HEIGHT,
  );

  const adaptiveHeight = computed<number>(() => {
    const minPx = toNumericPx(resolvedMinHeight.value, DEFAULT_TABLE_MIN_HEIGHT);
    const offset = options.offset ?? DEFAULT_TABLE_OFFSET;
    return Math.max(windowHeight.value - offset, minPx);
  });

  const resolvedHeight = computed<number | string | undefined>(() => {
    const explicit = normalizeTableDimension(options.height);
    if (explicit !== undefined) return explicit;
    if (options.fixedHeight) return adaptiveHeight.value;
    return undefined;
  });

  const resolvedMaxHeight = computed<number | string | undefined>(() => {
    if (resolvedHeight.value !== undefined) return undefined;
    const explicit = normalizeTableDimension(options.maxHeight);
    if (explicit !== undefined) return explicit;
    return adaptiveHeight.value;
  });

  return {
    height: resolvedHeight,
    minHeight: resolvedMinHeight,
    maxHeight: resolvedMaxHeight,
    adaptiveHeight,
  };
}

/**
 * 单次或已知窗口高度时的计算辅助函数
 */
export function calcTableMaxHeight(
  windowHeight: number,
  offset = DEFAULT_TABLE_OFFSET,
  minHeight = DEFAULT_TABLE_MIN_HEIGHT,
): number {
  return Math.max(Number(windowHeight || 0) - offset, minHeight);
}

export const formatTableDateTime = (value: unknown) => {
  if (!value) return "-";
  return formatTimestamp(value);
};

export const buildTimeColumn = (
  title: string,
  field = "createTime",
  width = TABLE_TIME_COLUMN_WIDTH,
  extra: Record<string, unknown> = {},
): any => ({
  title,
  field,
  width,
  showOverflow: true,
  className: "table-time-cell",
  formatter: ({ cellValue }: { cellValue: unknown }) => formatTableDateTime(cellValue),
  ...extra,
});

export const buildOperationColumn = (
  slotName = "operationDefaultSlot",
  width = TABLE_OPERATION_COLUMN_WIDTH,
  extra: Record<string, unknown> = {},
): any => ({
  title: "操作",
  field: "operation",
  fixed: "right" as const,
  width,
  className: "table-operation-cell",
  headerClassName: "table-operation-header-cell",
  slots: {
    default: slotName,
  },
  ...extra,
});

export const commonGridOptions = {
  size: "mini" as const,
  border: "inner" as const,
  autoResize: true,
  minHeight: DEFAULT_TABLE_MIN_HEIGHT,
  headerCellClassName: "common-table__header-cell",
  cellClassName: "common-table__body-cell",
  virtualYConfig: {
    enabled: true,
    gt: 40,
  },
  columnConfig: {
    resizable: true,
  },
  rowConfig: {
    resizable: false,
  },
  resizableConfig: {},
  customConfig: {
    // storage: {
    //     resizable: true,
    // }
  },
};
