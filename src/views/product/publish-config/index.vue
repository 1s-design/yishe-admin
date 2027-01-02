<script setup lang="ts">
import { ref, reactive, onMounted, computed, watchEffect, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Plus, InfoFilled } from "@element-plus/icons-vue";
import { useUserStore } from "@/store/modules/user";
import { getPrimaryThumbnail, normalizeThumbnailList } from "@/utils/thumbnail";
import {
  getPublishConfigPageApi,
  createPublishConfigApi,
  updatePublishConfigApi,
  deletePublishConfigApi,
  getDoudianShopsApi,
  type PlatformShopItem,
} from "@/api/product/publishConfig";
import ContentWrap from "@/components/ContentWrap/src/ContentWrap.vue";
import ListPageLayout from "@/components/ListPageLayout/index.vue";
import { formatTime } from "@/utils";
import { buildOperationColumn, commonGridOptions, useSharedWindowSize, buildTimeColumn } from "@/common/table";
import {
  getTaskTypeConfig,
  getTaskTypeDefaultData,
  resolveTaskTypePlatform,
  type TaskTypeConfig,
} from "./task-types";
import {
  validateTaskTypeConfig,
  formatTaskTypeConfigForSubmit,
  formatTaskTypeConfigForEdit,
  executeTaskTypeBeforeSubmit,
} from "./task-types";
import { getVendorList, getVendorProductsByVendor, type Vendor, type VendorProductItem } from "@/api/vendor";
import { derivePublishTaskTypeByPlatform, getTaskTypeLabel } from "@/config/task-types";
import {
  publishTaskTypeOptions,
  refreshPublishTaskTypeOptions,
} from "@/services/publishTaskCapabilityOptions";
import { psdTemplateApi } from "@/api/psdTemplate";
import { getPromptList } from "@/api/prompt";
import TemuProductTemplateInspector from "./components/platform-inspectors/TemuProductTemplateInspector.vue";
import PsdImageIndexesEditor from "./components/PsdImageIndexesEditor.vue";
import { validatePsdImageIndexes } from "./task-types/publish-product/platform-handlers/shared";
import { useI18n } from "@/hooks/web/useI18n";

const { t } = useI18n();
const userStore = useUserStore();
const loading = ref(false);
const deleteLoading = ref(false);
const tableData = ref<any[]>([]);
const total = ref(0);
const selectedIds = ref<(string | number)[]>([]);

const queryParams = reactive({
  page: 1,
  pageSize: 20,
  keyword: "",
  taskType: "",
  isActive: "" as "" | boolean,
  sortType: "updateTime_DESC" as "" | "createTime_DESC" | "createTime_ASC" | "updateTime_DESC" | "updateTime_ASC",
});

const { height } = useSharedWindowSize();
const gridMaxHeight = ref<number>(0);

watchEffect(() => {
  gridMaxHeight.value = Math.max(height.value - 280, 360);
});

const isPublishConfigActive = (row: any): boolean => {
  if (!row) return false;
  return row.isActive === true || row.isActive === 1 || row.isActive === "1" || row.isActive === "true";
};

const gridOptions = computed(() => ({
  ...commonGridOptions,
  maxHeight: gridMaxHeight.value,
  rowConfig: { keyField: "id" },
  rowClassName: ({ row }: any) => (!isPublishConfigActive(row) ? "publish-config-row--disabled" : ""),
  sortConfig: {
    trigger: "cell" as const,
    orders: ["ascending" as const, "descending" as const, null],
    showIcon: true,
    remote: true,
  },
  columns: [
    { type: "checkbox", width: 48, fixed: "left" as const },
    { field: "name", title: t("publishConfig.configName"), minWidth: 480, headerAlign: "left" as const, slots: { default: "nameSlot" } },
    {
      field: "taskType",
      title: t("publishConfig.taskType"),
      width: 160,
      headerAlign: "left" as const,
      align: "center" as const,
      slots: { default: "taskTypeSlot" },
    },
    { field: "vendor", title: "关联厂家/商品", minWidth: 200, headerAlign: "left" as const, slots: { default: "vendorSlot" } },
    { field: "templateBinding", title: "关联主图模板", width: 160, headerAlign: "left" as const, align: "center" as const, slots: { default: "templateSlot" } },
    { field: "imageSpec", title: "图案规格", width: 220, headerAlign: "left" as const, align: "left" as const, slots: { default: "imageSpecSlot" } },
    {
      field: "isActive",
      title: t("common.status"),
      width: 90,
      headerAlign: "left" as const,
      align: "center" as const,
      slots: { default: "statusSlot" },
    },
    {
      field: "uploader",
      title: t("publishConfig.creator"),
      width: 130,
      headerAlign: "left" as const,
      align: "center" as const,
      slots: { default: "uploaderSlot" },
    },
    buildTimeColumn("更新时间", "updateTime", undefined, { sortable: true }),
    buildOperationColumn("action"),
  ],
}));

const getPlatformBadgeStyle = (platform?: string) => {
  const p = String(platform || "").toLowerCase();
  // 抖音/抖店 - 红色
  if (p.includes("douyin") || p.includes("doudian")) {
    return { bg: "rgba(254, 44, 85, 0.12)", color: "#fe2c55", border: "rgba(254, 44, 85, 0.3)" };
  }
  if (p.includes("temu")) {
    return { bg: "rgba(251, 119, 1, 0.12)", color: "#fb7701", border: "rgba(251, 119, 1, 0.3)" };
  }
  if (p.includes("xhs") || p.includes("xiaohongshu")) {
    return { bg: "rgba(255, 36, 66, 0.12)", color: "#ff2442", border: "rgba(255, 36, 66, 0.3)" };
  }
  if (p.includes("wechat") || p.includes("shipinhao")) {
    return { bg: "rgba(7, 193, 96, 0.12)", color: "#07c160", border: "rgba(7, 193, 96, 0.3)" };
  }
  // 淘宝/天猫 - 橙色
  if (p.includes("taobao") || p.includes("tmall")) {
    return { bg: "rgba(255, 80, 0, 0.12)", color: "#ff5000", border: "rgba(255, 80, 0, 0.3)" };
  }
  // 快手 - 深橙色
  if (p.includes("kuaishou")) {
    return { bg: "rgba(255, 54, 0, 0.12)", color: "#ff3600", border: "rgba(255, 54, 0, 0.3)" };
  }
  // 拼多多 - 红色
  if (p.includes("pdd") || p.includes("pinduoduo")) {
    return { bg: "rgba(227, 20, 54, 0.12)", color: "#e31436", border: "rgba(227, 20, 54, 0.3)" };
  }
  // TikTok - 青色
  if (p.includes("tiktok")) {
    return { bg: "rgba(0, 242, 234, 0.12)", color: "#00f2ea", border: "rgba(0, 242, 234, 0.3)" };
  }
  if (p.includes("weibo")) {
    return { bg: "rgba(230, 108, 76, 0.12)", color: "#e66c4c", border: "rgba(230, 108, 76, 0.3)" };
  }
  if (p.includes("xianyu")) {
    return { bg: "rgba(255, 197, 0, 0.12)", color: "#ffc500", border: "rgba(255, 197, 0, 0.3)" };
  }
  if (p.includes("youtube")) {
    return { bg: "rgba(255, 0, 0, 0.12)", color: "#ff0000", border: "rgba(255, 0, 0, 0.3)" };
  }
  return { bg: "var(--el-fill-color-light)", color: "var(--el-color-primary)", border: "var(--el-color-primary-light-5)" };
};

const handleToggleActive = async (row: any) => {
  const nextStatus = !isPublishConfigActive(row);
  const actionText = nextStatus ? t("publishConfig.enabled") : t("publishConfig.disabled");
  try {
    await updatePublishConfigApi(row.id, {
      ...row,
      isActive: nextStatus,
    });
    row.isActive = nextStatus;
    ElMessage.success(`${actionText}成功`);
  } catch (err: any) {
    ElMessage.error(err?.message || "切换状态失败");
  }
};

const normalizePublishConfigListResponse = (res: any) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.list)) return res.list;
  if (Array.isArray(res?.data?.list)) return res.data.list;
  return [];
};

import ListSortDropdown from "@/components/ListSortDropdown/index.vue";
import ListActionBar from "@/components/ListActionBar/index.vue";

const publishConfigSortOptions = computed(() => [
  { label: t("publishConfig.createTimeDesc"), value: "createTime_DESC" },
  { label: t("publishConfig.createTimeAsc"), value: "createTime_ASC" },
  { label: t("publishConfig.updateTimeDesc"), value: "updateTime_DESC" },
  { label: t("publishConfig.updateTimeAsc"), value: "updateTime_ASC" },
]);

const sortType = ref<"" | "createTime_DESC" | "createTime_ASC" | "updateTime_DESC" | "updateTime_ASC">("updateTime_DESC");

watchEffect(() => {
  sortType.value = queryParams.sortType || "";
});

const handleSortTypeChange = (val: "" | "createTime_DESC" | "createTime_ASC" | "updateTime_DESC" | "updateTime_ASC") => {
  queryParams.sortType = val || "";
  queryParams.page = 1;
  getList();
};

const handleSortChange = (sortInfo: any) => {
  const field = sortInfo?.field;
  const order = sortInfo?.order;
  if (field === "createTime" || field === "updateTime") {
    const suffix = order === "ascending" ? "ASC" : "DESC";
    queryParams.sortType = `${field}_${suffix}`;
  } else {
    queryParams.sortType = "";
  }
  sortType.value = queryParams.sortType;
  queryParams.page = 1;
  getList();
};

const getList = async () => {
  loading.value = true;
  try {
    const [sortField, sortOrder] = queryParams.sortType
      ? (queryParams.sortType.split("_") as [string, "ASC" | "DESC"])
      : [undefined, undefined];
    const res: any = await getPublishConfigPageApi({
      pageNo: queryParams.page,
      pageSize: queryParams.pageSize,
      searchKeyword: queryParams.keyword.trim() || undefined,
      taskType: queryParams.taskType || undefined,
      isActive: queryParams.isActive === "" ? undefined : queryParams.isActive,
      sortField: sortField as "createTime" | "updateTime" | undefined,
      sortOrder,
    });
    const payload = res?.data && !Array.isArray(res.data) ? res.data : res;
    tableData.value = Array.isArray(payload?.list)
      ? payload.list
      : normalizePublishConfigListResponse(payload);
    total.value = Number(payload?.total ?? tableData.value.length);
    selectedIds.value = [];
  } catch (err) {
    console.error(err);
  } finally {
    loading.value = false;
  }
};

const loadVendorOptions = async () => {
  try {
    const res = await getVendorList();
    const list = Array.isArray(res)
      ? res
      : Array.isArray((res as any)?.list)
        ? (res as any).list
        : [];
    vendorRows.value = list;
    vendorOptions.value = list
      .map((item: Vendor) => ({
        label: `${item.name}${item.code ? ` (${item.code})` : ""}`,
        value: Number(item.id),
      }))
      .filter((item) => Number.isFinite(item.value));
  } catch (err) {
    console.error(err);
    vendorRows.value = [];
    vendorOptions.value = [];
  }
};

const handleSearch = () => {
  queryParams.page = 1;
  getList();
};

const resetQuery = () => {
  queryParams.keyword = "";
  queryParams.taskType = "";
  queryParams.isActive = "";
  queryParams.sortType = "updateTime_DESC";
  handleSearch();
};

const handleRefresh = () => {
  queryParams.page = 1;
  getList();
};

const handlePagination = () => {
  getList();
};

const handleSelectionChange = (e: any) => {
  selectedIds.value = (e?.records || []).map((item: any) => item.id);
};

const handleBatchDelete = () => {
  if (!userStore.user?.isAdmin) {
    return ElMessage.warning(t("publishConfig.noPermissionDelete"));
  }
  if (!selectedIds.value.length) {
    ElMessage.warning(t("publishConfig.selectDeleteTarget"));
    return;
  }

  ElMessageBox.confirm(
    t("publishConfig.batchDeleteConfirm", { count: selectedIds.value.length }),
    t("common.batchDelete"),
    {
      confirmButtonText: t("common.confirm"),
      cancelButtonText: t("common.cancel"),
      type: "warning",
    },
  ).then(async () => {
    try {
      deleteLoading.value = true;
      // 并发删除所有选中的配置
      await Promise.all(selectedIds.value.map((id) => deletePublishConfigApi(String(id))));
      ElMessage.success(t("publishConfig.batchDeleteSuccess", { count: selectedIds.value.length }));
      selectedIds.value = [];
      await getList();
    } catch (err) {
      console.error(err);
      ElMessage.error(t("publishConfig.batchDeleteFailed"));
    } finally {
      deleteLoading.value = false;
    }
  });
};

// Dialog
const dialogVisible = ref(false);
const temuTemplateInspectorVisible = ref(false);
const dialogTitle = ref("");
const formRef = ref();
const submitLoading = ref(false);
const templateBindingHydrating = ref(false);
const TEMPLATE_PRESET_RANDOM_VALUE = "__random__";

type TemplateSlotSaved = {
  id: string;
  templateBinding?: any;
  psdImageIndexes?: string;
};

type TemplateSlotDraft = {
  id: string;
  template: any | null;
  configText: string;
  presetIds: string[];
  psdImageIndexes: string;
  hydrating?: boolean;
};

type ImageSuiteDraft = {
  id: string;
  name: string;
  enabled: boolean;
  aiMatchHint?: string;
  templateBinding?: any;
  psdImageIndexes?: string;
  templateBindings?: TemplateSlotSaved[];
  appendImageUrls?: string[];
};

const imageSuites = ref<ImageSuiteDraft[]>([]);
const activeImageSuiteId = ref("");
const imageSuiteMode = ref<"fixed" | "random" | "ai">("fixed");
const imageOrderMode = ref<"fixed" | "random">("fixed");
const activeImageSuite = computed(() =>
  imageSuites.value.find((item) => item.id === activeImageSuiteId.value) || imageSuites.value[0] || null,
);
const enabledImageSuiteCount = computed(
  () => imageSuites.value.filter((item) => item.enabled !== false).length,
);
const disabledImageSuiteCount = computed(
  () => imageSuites.value.length - enabledImageSuiteCount.value,
);
const imageSuiteFilter = ref<"all" | "enabled" | "disabled">("all");
const filteredImageSuites = computed(() =>
  imageSuites.value
    .map((suite, index) => ({ suite, index }))
    .filter(({ suite }) => {
      if (imageSuiteMode.value === "fixed") return true;
      if (imageSuiteFilter.value === "enabled") return suite.enabled !== false;
      if (imageSuiteFilter.value === "disabled") return suite.enabled === false;
      return true;
    }),
);
const activeImageSuiteIndex = computed(() =>
  imageSuites.value.findIndex((item) => item.id === activeImageSuiteId.value),
);

function getSuiteBriefMeta(suite: ImageSuiteDraft): string {
  const isCurrent = suite.id === activeImageSuiteId.value;
  if (isCurrent) {
    const count = activeTemplateSlots.value.filter((s) => Boolean(s.template?.id)).length;
    if (!count) return "未绑模板";
    if (count === 1) {
      const idxText = String(activeTemplateSlots.value[0]?.psdImageIndexes || "").trim();
      return idxText ? `1 模板 · ${idxText}` : "1 模板";
    }
    return `${count} 模板`;
  }
  const slots = Array.isArray(suite.templateBindings) && suite.templateBindings.length
    ? suite.templateBindings.filter((s) => Boolean(s?.templateBinding?.psdTemplateId))
    : suite.templateBinding?.psdTemplateId
      ? [{ templateBinding: suite.templateBinding, psdImageIndexes: suite.psdImageIndexes }]
      : [];
  if (!slots.length) return "未绑模板";
  if (slots.length === 1) {
    const idxText = String(slots[0]?.psdImageIndexes || suite.psdImageIndexes || "").trim();
    return idxText ? `1 模板 · ${idxText}` : "1 模板";
  }
  return `${slots.length} 模板`;
}

function stepImageSuite(delta: number) {
  const nextIdx = activeImageSuiteIndex.value + delta;
  const target = imageSuites.value[nextIdx];
  if (target) {
    switchImageSuite(target.id);
  }
}
const platformPsdImageIndexesField = computed(() =>
  (currentPlatformConfig.value?.fields || []).find((f: any) => f.key === "psdImageIndexes") || null,
);
const platformAppendImageUrlsField = computed(() =>
  (currentPlatformConfig.value?.fields || []).find((f: any) => f.key === "appendImageUrls") || null,
);
const visiblePlatformFields = computed(() =>
  (currentPlatformConfig.value?.fields || []).filter(
    (f: any) => f.key !== "psdImageIndexes" && f.key !== "appendImageUrls",
  ),
);

const activeTemplateSlots = ref<TemplateSlotDraft[]>([]);
const templateBindingDialogTargetSlotId = ref<string | null>(null);
const templateBindingDialogVisible = ref(false);
const templateBindingDialogLoading = ref(false);
const templateBindingDialogSearchText = ref("");
const templateBindingDialogPage = ref(1);
const templateBindingDialogPageSize = ref(12);
const templateBindingDialogTotal = ref(0);
const templateBindingDialogRows = ref<any[]>([]);
const templateBindingDialogTableHeight = computed(() => Math.max(420, height.value - 188));
const titlePromptDialogVisible = ref(false);
const titlePromptDialogLoading = ref(false);
const titlePromptDialogSearchText = ref("");
const titlePromptDialogPage = ref(1);
const titlePromptDialogPageSize = ref(10);
const titlePromptDialogTotal = ref(0);
const titlePromptDialogRows = ref<any[]>([]);
const titlePromptDialogTableHeight = computed(() => Math.max(360, Math.min(720, height.value - 300)));

// 动态平台配置
const currentPlatformConfig = ref<TaskTypeConfig | null>(null);
const platformConfigData = ref<Record<string, any>>({});
const vendorRows = ref<Vendor[]>([]);
const vendorOptions = ref<Array<{ label: string; value: number }>>([]);
const fixedTitleSupportedPlatforms = new Set(["doudian", "kuaishou_shop", "temu", "taobao", "pdd"]);

const form = reactive({
  id: undefined,
  name: "",
  taskType: "",
  description: "",
  isActive: true,
  /**
   * 抖店专用：配置绑定的店铺（店铺模块的 shop.id）。
   *
   * 这里只绑定"发到哪个店"，不绑定环境；
   * 该店铺允许在哪些浏览器环境执行，由店铺自己维护，
   * 执行时按店铺反查环境，所以店铺换机器、加环境都不用改配置。
   */
  shopId: "",
  shopName: "",
});

/** 店铺选项：来自「店铺管理」的店铺列表 */
const shopOptions = ref<PlatformShopItem[]>([]);
const shopLoading = ref(false);

const isDoudianPublishConfig = computed(
  () => resolveTaskTypePlatform(form.taskType) === "doudian",
);

const loadDoudianShops = async (force = false) => {
  if (shopLoading.value) return;
  if (!force && shopOptions.value.length) return;
  shopLoading.value = true;
  try {
    const res: any = await getDoudianShopsApi();
    const list = Array.isArray(res?.list) ? res.list : Array.isArray(res) ? res : [];
    shopOptions.value = list;
  } catch (error) {
    console.warn("[publish-config] 加载抖店店铺失败", error);
    shopOptions.value = [];
  } finally {
    shopLoading.value = false;
  }
};

const handleShopChange = (shopId: string) => {
  const matched = shopOptions.value.find((item) => item.shopId === shopId);
  form.shopName = matched?.shopName || "";
};


const formatShopOptionLabel = (item: PlatformShopItem) => {
  const name = item.shopName || `店铺 ${item.shopId}`;
  const envText = item.executionProfileIds?.length
    ? `已绑 ${item.executionProfileIds.length} 个环境`
    : "未绑环境（任意环境可执行）";
  return `${name} · ${envText}`;
};

/** 切到抖店时按需拉取店铺列表 */
watch(isDoudianPublishConfig, (value) => {
  if (value) {
    void loadDoudianShops();
  }
});

// ──────────────────────────────────────────────────────────
// 图案与素材规格配置 (Image / Artwork Spec)
// ──────────────────────────────────────────────────────────
interface MatchRuleForm {
  label: string;
  ratioMode: "fixed" | "range" | "unlimited";
  cutoutMode: "any" | "required" | "forbidden";
  cropMode: "any_no_crop" | "croppable_only" | "non_croppable_only";
  aspectRatio: number | undefined;
  aspectRatioMin: number | undefined;
  aspectRatioMax: number | undefined;
  aspectRatioTolerance: number | undefined;
  aspectRatioLabel: string;
}

const imageSpecForm = reactive({
  label: "",
  ratioMode: "fixed" as "fixed" | "range" | "unlimited",
  cutoutMode: "any" as "any" | "required" | "forbidden",
  cropMode: "croppable_only" as "any_no_crop" | "croppable_only" | "non_croppable_only",
  aspectRatio: undefined as number | undefined,
  aspectRatioMin: undefined as number | undefined,
  aspectRatioMax: undefined as number | undefined,
  aspectRatioTolerance: 0.08 as number | undefined,
  aspectRatioLabel: "",
  minWidth: undefined as number | undefined,
  minHeight: undefined as number | undefined,
});

const extraMatchRules = ref<MatchRuleForm[]>([]);
const allMatchRules = computed<MatchRuleForm[]>(() => [imageSpecForm, ...extraMatchRules.value]);

const ratioToleranceOptions = [
  { value: 0, label: "0% (绝对精确，无容差)" },
  { value: 0.01, label: "±1% (极精细)" },
  { value: 0.02, label: "±2% (极严格)" },
  { value: 0.03, label: "±3% (严格)" },
  { value: 0.05, label: "±5% (适中)" },
  { value: 0.08, label: "±8% (推荐默认)" },
  { value: 0.1, label: "±10% (宽松)" },
  { value: 0.15, label: "±15% (较宽松)" },
  { value: 0.2, label: "±20% (广阔)" },
  { value: 0.25, label: "±25% (超广阔)" },
  { value: 0.3, label: "±30% (大容差)" },
  { value: 0.4, label: "±40% (很大容差)" },
  { value: 0.5, label: "±50% (超大容差)" },
];

function addExtraMatchRule() {
  const defaultCrop =
    imageSpecForm.cropMode === "croppable_only"
      ? "non_croppable_only"
      : imageSpecForm.cropMode === "non_croppable_only"
        ? "croppable_only"
        : "croppable_only";
  extraMatchRules.value.push({
    label: "",
    ratioMode: imageSpecForm.ratioMode,
    cutoutMode: imageSpecForm.cutoutMode,
    cropMode: defaultCrop,
    aspectRatio: imageSpecForm.aspectRatio,
    aspectRatioMin: imageSpecForm.aspectRatioMin,
    aspectRatioMax: imageSpecForm.aspectRatioMax,
    aspectRatioTolerance: imageSpecForm.ratioMode === "range" ? 0 : 0.02,
    aspectRatioLabel: imageSpecForm.aspectRatioLabel || "",
  });
}

function removeMatchRule(idx: number) {
  if (idx === 0) {
    if (extraMatchRules.value.length === 0) return;
    const next = extraMatchRules.value.shift()!;
    Object.assign(imageSpecForm, next);
    return;
  }
  extraMatchRules.value.splice(idx - 1, 1);
}

function parseRawMatchRule(r: any): MatchRuleForm {
  const rRatio =
    r?.aspectRatio !== undefined && r?.aspectRatio !== null && r?.aspectRatio !== "" && Number(r.aspectRatio) > 0
      ? Number(r.aspectRatio)
      : undefined;
  const rMin =
    r?.aspectRatioMin !== undefined && r?.aspectRatioMin !== null && r?.aspectRatioMin !== "" && Number(r.aspectRatioMin) > 0
      ? Number(r.aspectRatioMin)
      : undefined;
  const rMax =
    r?.aspectRatioMax !== undefined && r?.aspectRatioMax !== null && r?.aspectRatioMax !== "" && Number(r.aspectRatioMax) > 0
      ? Number(r.aspectRatioMax)
      : undefined;
  const hasRange = rMin !== undefined && rMax !== undefined;
  const ratioMode: "fixed" | "range" | "unlimited" =
    r?.ratioMode === "unlimited"
      ? "unlimited"
      : r?.ratioMode === "range" || (!rRatio && hasRange)
        ? "range"
        : rRatio
          ? "fixed"
          : "unlimited";
  return {
    label: r?.label || "",
    ratioMode,
    cutoutMode: r?.cutoutMode === "required" || r?.cutoutMode === "forbidden" ? r.cutoutMode : "any",
    cropMode: r?.cropMode === "any_no_crop" || r?.cropMode === "non_croppable_only" || r?.cropMode === "croppable_only" ? r.cropMode : "croppable_only",
    aspectRatio: rRatio,
    aspectRatioMin: hasRange ? Math.min(rMin!, rMax!) : rMin,
    aspectRatioMax: hasRange ? Math.max(rMin!, rMax!) : rMax,
    aspectRatioTolerance:
      r?.aspectRatioTolerance !== undefined && r?.aspectRatioTolerance !== null
        ? Number(r.aspectRatioTolerance)
        : ratioMode === "range"
          ? 0
          : 0.08,
    aspectRatioLabel: r?.aspectRatioLabel || "",
  };
}

function normalizeMatchRuleForSubmit(rule: Partial<MatchRuleForm>) {
  const ratioMode: "fixed" | "range" | "unlimited" =
    rule.ratioMode === "unlimited"
      ? "unlimited"
      : rule.ratioMode === "range"
        ? "range"
        : "fixed";
  const cutoutMode =
    rule.cutoutMode === "required" || rule.cutoutMode === "forbidden"
      ? rule.cutoutMode
      : "any";
  const cropMode =
    rule.cropMode === "any_no_crop" || rule.cropMode === "non_croppable_only" || rule.cropMode === "croppable_only"
      ? rule.cropMode
      : "croppable_only";
  const aspectRatio =
    ratioMode === "fixed" &&
    rule.aspectRatio !== undefined &&
    rule.aspectRatio !== null &&
    !isNaN(Number(rule.aspectRatio)) &&
    Number(rule.aspectRatio) > 0
      ? Number(Number(rule.aspectRatio).toFixed(4))
      : undefined;
  const rawMin =
    ratioMode === "range" &&
    rule.aspectRatioMin !== undefined &&
    rule.aspectRatioMin !== null &&
    !isNaN(Number(rule.aspectRatioMin)) &&
    Number(rule.aspectRatioMin) > 0
      ? Number(rule.aspectRatioMin)
      : undefined;
  const rawMax =
    ratioMode === "range" &&
    rule.aspectRatioMax !== undefined &&
    rule.aspectRatioMax !== null &&
    !isNaN(Number(rule.aspectRatioMax)) &&
    Number(rule.aspectRatioMax) > 0
      ? Number(rule.aspectRatioMax)
      : undefined;
  const aspectRatioMin =
    rawMin !== undefined && rawMax !== undefined
      ? Number(Math.min(rawMin, rawMax).toFixed(4))
      : undefined;
  const aspectRatioMax =
    rawMin !== undefined && rawMax !== undefined
      ? Number(Math.max(rawMin, rawMax).toFixed(4))
      : undefined;
  const aspectRatioTolerance =
    ratioMode === "unlimited"
      ? undefined
      : rule.aspectRatioTolerance !== undefined &&
          rule.aspectRatioTolerance !== null &&
          !isNaN(Number(rule.aspectRatioTolerance))
        ? Number(Math.max(0, Number(rule.aspectRatioTolerance)).toFixed(4))
        : ratioMode === "range"
          ? 0
          : 0.08;
  return {
    label: rule.label?.trim() || undefined,
    ratioMode,
    cutoutMode,
    cropMode,
    aspectRatio,
    aspectRatioMin,
    aspectRatioMax,
    aspectRatioTolerance,
    aspectRatioLabel: rule.aspectRatioLabel?.trim() || undefined,
  };
}

const commonRatioPresets = [
  { label: "1:1", value: 1.0, name: "1:1 正方形" },
  { label: "3:4", value: 0.75, name: "3:4 竖版" },
  { label: "4:3", value: 1.3333, name: "4:3 横版" },
  { label: "9:16", value: 0.5625, name: "9:16 长竖版" },
  { label: "16:9", value: 1.7778, name: "16:9 横屏" },
  { label: "2:3", value: 0.6667, name: "2:3 经典竖版" },
  { label: "3:2", value: 1.5, name: "3:2 经典横版" },
];

function isRatioPresetActiveFor(rule: MatchRuleForm, val: number) {
  if (rule.aspectRatio === undefined || rule.aspectRatio === null) return false;
  return Math.abs(Number(rule.aspectRatio) - val) < 0.005;
}

function applyRatioPresetFor(rule: MatchRuleForm, item: { label: string; value: number; name: string }) {
  if (isRatioPresetActiveFor(rule, item.value)) {
    rule.aspectRatio = undefined;
    return;
  }
  rule.aspectRatio = item.value;
  if (!rule.aspectRatioLabel?.trim()) {
    rule.aspectRatioLabel = item.name;
  }
}

const resolutionRatioHint = computed(() => {
  const w = Number(imageSpecForm.minWidth);
  const h = Number(imageSpecForm.minHeight);
  if (!w || !h || isNaN(w) || isNaN(h) || w <= 0 || h <= 0) return null;
  return Number((w / h).toFixed(4));
});

function applyRatioFromResolution() {
  if (!resolutionRatioHint.value) return;
  imageSpecForm.aspectRatio = resolutionRatioHint.value;
  if (!imageSpecForm.aspectRatioLabel?.trim()) {
    imageSpecForm.aspectRatioLabel = `${imageSpecForm.minWidth}×${imageSpecForm.minHeight}`;
  }
}

function getEffectiveRatioPreview(rule: MatchRuleForm) {
  if (rule.ratioMode === "fixed") {
    const r = Number(rule.aspectRatio);
    if (!r || isNaN(r) || r <= 0) return null;
    const tol =
      rule.aspectRatioTolerance !== undefined &&
      rule.aspectRatioTolerance !== null &&
      !isNaN(Number(rule.aspectRatioTolerance))
        ? Math.max(0, Number(rule.aspectRatioTolerance))
        : 0.08;
    return {
      min: Number((r * (1 - tol)).toFixed(4)),
      max: Number((r * (1 + tol)).toFixed(4)),
      tolPct: Math.round(tol * 100),
    };
  }
  if (rule.ratioMode === "range") {
    const a = Number(rule.aspectRatioMin);
    const b = Number(rule.aspectRatioMax);
    if (!a || !b || isNaN(a) || isNaN(b) || a <= 0 || b <= 0) return null;
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const tol =
      rule.aspectRatioTolerance !== undefined &&
      rule.aspectRatioTolerance !== null &&
      !isNaN(Number(rule.aspectRatioTolerance))
        ? Math.max(0, Number(rule.aspectRatioTolerance))
        : 0;
    return {
      min: Number((low * (1 - tol)).toFixed(4)),
      max: Number((high * (1 + tol)).toFixed(4)),
      tolPct: Math.round(tol * 100),
    };
  }
  return null;
}

const hasConfiguredImageSpec = computed(() => {
  return (
    imageSpecForm.ratioMode === "unlimited" ||
    imageSpecForm.ratioMode === "range" ||
    imageSpecForm.cutoutMode !== "any" ||
    imageSpecForm.cropMode !== "croppable_only" ||
    imageSpecForm.aspectRatio !== undefined ||
    imageSpecForm.aspectRatioMin !== undefined ||
    imageSpecForm.aspectRatioMax !== undefined ||
    Boolean(imageSpecForm.aspectRatioLabel?.trim()) ||
    imageSpecForm.minWidth !== undefined ||
    imageSpecForm.minHeight !== undefined ||
    extraMatchRules.value.length > 0
  );
});

const currentTemplateBindingId = computed(() =>
  String(activeTemplateSlots.value[0]?.template?.id || "").trim(),
);

const dialogTargetTemplateId = computed(() => {
  const targetId = templateBindingDialogTargetSlotId.value;
  if (!targetId || targetId === "__append__") return "";
  const slot = activeTemplateSlots.value.find((item) => item.id === targetId);
  return String(slot?.template?.id || "").trim();
});

const mergedOutputSummary = computed(() => {
  const boundSlots = activeTemplateSlots.value.filter((s) => Boolean(s.template?.id));
  if (!boundSlots.length) return "";
  const parts = boundSlots.map((slot, idx) => {
    const name = slot.template?.name || `模板 #${idx + 1}`;
    const idxText = String(slot.psdImageIndexes || "").trim();
    return `#${idx + 1} ${name}（${idxText ? `图 ${idxText}` : "全部"}）`;
  });
  const appendCount = Array.isArray(platformConfigData.value?.appendImageUrls)
    ? platformConfigData.value.appendImageUrls.filter((u: any) => String(u || "").trim()).length
    : 0;
  const suffix = appendCount > 0 ? ` + 附加图 ${appendCount} 张` : "";
  return parts.join(" → ") + suffix;
});

// 检查器编辑的是模板原文，这里直接把树编辑结果回写到 platformConfigData.productTemplate。
const temuProductTemplateValue = computed({
  get: () => String(platformConfigData.value?.productTemplate || ""),
  set: (value: string) => {
    platformConfigData.value = {
      ...(platformConfigData.value || {}),
      productTemplate: value,
    };
  },
});

const titleConfigForm = reactive({
  mode: "ai" as "ai" | "fixed",
  fixedTitle: "",
  templateContent: "",
});

type TitleTemplateDraft = {
  id: string;
  name: string;
  content: string;
};

const titleTemplates = ref<TitleTemplateDraft[]>([]);
const activeTitleTemplateId = ref("");
const titleTemplateMode = ref<"fixed" | "random">("fixed");
const activeTitleTemplate = computed(
  () =>
    titleTemplates.value.find((item) => item.id === activeTitleTemplateId.value) ||
    titleTemplates.value[0] ||
    null,
);
const usableTitleTemplateCount = computed(
  () =>
    titleTemplates.value.filter((item) => {
      const text =
        item.id === activeTitleTemplateId.value
          ? titleConfigForm.templateContent
          : item.content;
      return Boolean(String(text || "").trim());
    }).length,
);

function createEmptyTitleTemplate(index = 1): TitleTemplateDraft {
  return {
    id: `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: `方案 ${index}`,
    content: "",
  };
}

function resetTitleTemplatesState() {
  const initial = createEmptyTitleTemplate(1);
  titleTemplates.value = [initial];
  activeTitleTemplateId.value = initial.id;
  titleTemplateMode.value = "fixed";
  titleConfigForm.templateContent = "";
}

function syncCurrentTitleContentIntoActiveTemplate() {
  const current = titleTemplates.value.find(
    (item) => item.id === activeTitleTemplateId.value,
  );
  if (!current) return;
  current.content = String(titleConfigForm.templateContent || "");
}

function switchTitleTemplate(templateId: string) {
  if (!templateId || templateId === activeTitleTemplateId.value) return;
  syncCurrentTitleContentIntoActiveTemplate();
  const target = titleTemplates.value.find((item) => item.id === templateId);
  if (!target) return;
  activeTitleTemplateId.value = target.id;
  titleConfigForm.templateContent = target.content || "";
}

function addTitleTemplate(copyCurrent = false) {
  syncCurrentTitleContentIntoActiveTemplate();
  const current = activeTitleTemplate.value;
  const nextIndex = titleTemplates.value.length + 1;
  const nextTemplate: TitleTemplateDraft = {
    ...createEmptyTitleTemplate(nextIndex),
    content: copyCurrent && current ? current.content || "" : "",
  };
  titleTemplates.value = [...titleTemplates.value, nextTemplate];
  activeTitleTemplateId.value = nextTemplate.id;
  titleConfigForm.templateContent = nextTemplate.content;
}

function removeTitleTemplate(templateId: string) {
  if (titleTemplates.value.length <= 1) return;
  syncCurrentTitleContentIntoActiveTemplate();
  const nextList = titleTemplates.value.filter((item) => item.id !== templateId);
  titleTemplates.value = nextList;
  if (nextList.length <= 1) {
    titleTemplateMode.value = "fixed";
  }
  if (activeTitleTemplateId.value === templateId && nextList[0]) {
    activeTitleTemplateId.value = nextList[0].id;
    titleConfigForm.templateContent = nextList[0].content || "";
  }
}

function initTitleTemplatesFromConfigData(configData?: any) {
  if (Array.isArray(configData?.titleTemplates) && configData.titleTemplates.length > 0) {
    titleTemplates.value = configData.titleTemplates.map((raw: any, idx: number) => ({
      id: String(raw?.id || "").trim() || createEmptyTitleTemplate(idx + 1).id,
      name: String(raw?.name || "").trim() || `方案 ${idx + 1}`,
      content: typeof raw?.content === "string" ? raw.content : "",
    }));
    titleTemplateMode.value =
      titleTemplates.value.length > 1 && configData.titleTemplateMode === "random"
        ? "random"
        : "fixed";
    const target =
      titleTemplates.value.find((item) => item.id === configData.activeTitleTemplateId) ||
      titleTemplates.value[0];
    activeTitleTemplateId.value = target.id;
    titleConfigForm.templateContent = target.content || "";
    return;
  }

  const defaultItem: TitleTemplateDraft = {
    id: "tpl_1",
    name: "方案 1",
    content: typeof configData?.titleTemplate === "string" ? configData.titleTemplate : "",
  };
  titleTemplates.value = [defaultItem];
  titleTemplateMode.value = "fixed";
  activeTitleTemplateId.value = defaultItem.id;
  titleConfigForm.templateContent = defaultItem.content;
}

function buildTitleTemplatesPayloadForSubmit() {
  syncCurrentTitleContentIntoActiveTemplate();
  const cleaned = titleTemplates.value
    .map((item, idx) => ({
      id: item.id,
      name: String(item.name || "").trim() || `方案 ${idx + 1}`,
      content: String(item.content || "").trim(),
    }))
    .filter((item) => Boolean(item.content));

  if (cleaned.length === 0) {
    return {
      titleTemplate: undefined,
      titleTemplates: undefined,
      titleTemplateMode: undefined,
      activeTitleTemplateId: undefined,
    };
  }

  const activeItem =
    cleaned.find((item) => item.id === activeTitleTemplateId.value) || cleaned[0];
  return {
    titleTemplate: activeItem.content,
    titleTemplates: cleaned,
    titleTemplateMode: cleaned.length > 1 ? titleTemplateMode.value : ("fixed" as const),
    activeTitleTemplateId: activeItem.id,
  };
}

const supportsFixedTitle = computed(() =>
  fixedTitleSupportedPlatforms.has(resolveTaskTypePlatform(form.taskType)),
);

const isFixedTitleMode = computed(
  () => supportsFixedTitle.value && titleConfigForm.mode === "fixed",
);

const platformTitleOutputFields = computed(() => {
  const platform = resolveTaskTypePlatform(form.taskType);
  const fields: Array<{ key: string; label: string }> = [{ key: "title", label: "标题" }];
  if (platform === "doudian") {
    fields.push({ key: "shortTitle", label: "短标题" });
  }
  return fields;
});

const titleConfigPanelTitle = computed(() =>
  supportsFixedTitle.value ? t("publishConfig.titleConfig") : t("publishConfig.aiTitleConfig"),
);

const titleConfigPanelDesc = computed(() => {
  if (!supportsFixedTitle.value) {
    return t("publishConfig.titleConfigDesc");
  }
  return isFixedTitleMode.value ? t("publishConfig.fixedTitlePriority") : t("publishConfig.switchToAiTitle");
});

const appendImageUrlValidation = computed(() => {
  if (!["doudian", "taobao", "kuaishou_shop", "pdd"].includes(resolveTaskTypePlatform(form.taskType))) {
    return {
      hasError: false,
      invalidUrls: [] as Array<{ index: number; value: string }>,
    };
  }

  const rawValue = platformConfigData.value?.appendImageUrls;
  const items = Array.isArray(rawValue) ? rawValue : [];

  const invalidUrls = [] as Array<{ index: number; value: string }>;
  items.forEach((item: any, index: number) => {
    const candidates = splitUrlCandidates(String(item || ""));
    if (candidates.length === 0) return;
    const hasInvalid = candidates.some((url) => !/^https?:\/\//i.test(url));
    if (hasInvalid) {
      invalidUrls.push({ index, value: String(item) });
    }
  });

  return {
    hasError: invalidUrls.length > 0,
    invalidUrls,
  };
});

const psdImageIndexesValidation = computed(() => {
  const rawValue = platformConfigData.value?.psdImageIndexes;
  const value = typeof rawValue === "string" ? rawValue.trim() : "";
  if (!value) {
    return { hasError: false };
  }
  return { hasError: !validatePsdImageIndexes(value) };
});

function getPsdImageIndexesError(fieldKey: string) {
  if (fieldKey !== "psdImageIndexes") {
    return "";
  }
  return psdImageIndexesValidation.value.hasError
    ? t("publishConfig.psdImageIndexesInvalid")
    : "";
}

const platformImageLimitTip = computed(() => {
  const platform = resolveTaskTypePlatform(form.taskType);

  if (platform === "doudian") {
    return t("publishConfig.doudianImageLimit");
  }

  if (platform === "kuaishou_shop") {
    return t("publishConfig.kuaishouImageLimit");
  }

  return "";
});

const selectedVendor = computed(() => {
  const vendorId = Number(platformConfigData.value?.vendorId);
  if (!Number.isFinite(vendorId)) return null;
  return vendorRows.value.find((item) => Number(item.id) === vendorId) || null;
});

// 厂家商品实时查询（选厂家后加载）
const vendorProductsList = ref<VendorProductItem[]>([]);
const vendorProductsLoading = ref(false);

// 常用价格尾数选项
const defaultPriceDecimals = [
  { value: 0.19, label: '.19' },
  { value: 0.5, label: '.50' },
  { value: 0.88, label: '.88' },
  { value: 0.99, label: '.99' },
  { value: 0.69, label: '.69' },
  { value: 0, label: '.00' },
  { value: 0.08, label: '.08' },
  { value: 0.66, label: '.66' },
  { value: 0.89, label: '.89' },
  { value: 0.9, label: '.90' },
];

async function loadVendorProducts(vendorId: number) {
  if (!Number.isFinite(vendorId) || vendorId <= 0) {
    vendorProductsList.value = [];
    return;
  }
  vendorProductsLoading.value = true;
  try {
    const res = await getVendorProductsByVendor(vendorId);
    const list = Array.isArray(res) ? res : Array.isArray((res as any)?.list) ? (res as any).list : [];
    vendorProductsList.value = list;
  } catch (err) {
    console.error("加载厂家商品失败:", err);
    vendorProductsList.value = [];
  } finally {
    vendorProductsLoading.value = false;
  }
}

const selectedVendorProducts = computed<VendorProductItem[]>(() =>
  vendorProductsList.value.length > 0
    ? vendorProductsList.value
    : Array.isArray(selectedVendor.value?.products)
      ? selectedVendor.value.products || []
      : [],
);

const vendorProductOptions = computed(() =>
  selectedVendorProducts.value
    .map((item) => ({
      label: [item.code || "-", item.name, item.model, item.productSize || item.size]
        .map((part) => String(part || "").trim())
        .filter(Boolean)
        .join(" / "),
      value: Number(item.id),
      product: item,
    }))
    .filter((item) => Number.isFinite(item.value)),
);

const temuFirstSkcSkuCount = computed(() => {
  const template = parseTemuTemplateForUi(platformConfigData.value?.productTemplate);
  const firstSkc = Array.isArray(template?.productSkcReqs) ? template.productSkcReqs[0] : null;
  return Array.isArray(firstSkc?.productSkuReqs) ? firstSkc.productSkuReqs.length : 0;
});

function parseTemuTemplateForUi(value: any) {
  if (!value) return null;
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return Function(`"use strict"; return (${raw});`)();
    } catch {
      return null;
    }
  }
}

function ensureVendorProductMappings() {
  if (!Array.isArray(platformConfigData.value.vendorProductMappings)) {
    platformConfigData.value.vendorProductMappings = [];
  }
}

function buildVendorProductSnapshot(product?: VendorProductItem | null, sort = 1) {
  return {
    vendorProductId: product?.id ? Number(product.id) : undefined,
    code: String(product?.code || "").trim(),
    name: String(product?.name || "").trim(),
    model: String(product?.model || "").trim(),
    size: String(product?.size || "").trim(),
    productSize: String(product?.productSize || "").trim(),
    packageSize: String(product?.packageSize || "").trim(),
    sort,
  };
}

function refreshVendorSnapshot() {
  const vendor = selectedVendor.value;
  platformConfigData.value.vendorCode = String(vendor?.code || "").trim();
  platformConfigData.value.vendorName = String(vendor?.name || "").trim();
}

function normalizeVendorProductMappingSort() {
  ensureVendorProductMappings();
  platformConfigData.value.vendorProductMappings = platformConfigData.value.vendorProductMappings.map(
    (item: any, index: number) => ({
      ...item,
      sort: index + 1,
    }),
  );
}

function addVendorProductMapping() {
  ensureVendorProductMappings();
  const usedIds = new Set(
    platformConfigData.value.vendorProductMappings
      .map((item: any) => Number(item?.vendorProductId))
      .filter((id: number) => Number.isFinite(id)),
  );
  const nextProduct =
    vendorProductOptions.value.find((item) => !usedIds.has(item.value))?.product ||
    vendorProductOptions.value[0]?.product ||
    null;
  platformConfigData.value.vendorProductMappings.push(
    buildVendorProductSnapshot(nextProduct, platformConfigData.value.vendorProductMappings.length + 1),
  );
}

function removeVendorProductMapping(index: number) {
  ensureVendorProductMappings();
  platformConfigData.value.vendorProductMappings.splice(index, 1);
  normalizeVendorProductMappingSort();
}

function moveVendorProductMapping(index: number, direction: -1 | 1) {
  ensureVendorProductMappings();
  const list = platformConfigData.value.vendorProductMappings;
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= list.length) return;
  const [item] = list.splice(index, 1);
  list.splice(nextIndex, 0, item);
  normalizeVendorProductMappingSort();
}

function handleVendorProductChange(index: number, vendorProductId: number) {
  ensureVendorProductMappings();
  const product = selectedVendorProducts.value.find(
    (item) => Number(item.id) === Number(vendorProductId),
  );
  platformConfigData.value.vendorProductMappings[index] = buildVendorProductSnapshot(
    product,
    index + 1,
  );
}

function applyVendorSnapshotBeforeSubmit() {
  refreshVendorSnapshot();
  ensureVendorProductMappings();
  platformConfigData.value.vendorProductMappings = platformConfigData.value.vendorProductMappings
    .map((item: any, index: number) => {
      const product = selectedVendorProducts.value.find(
        (candidate) => Number(candidate.id) === Number(item?.vendorProductId),
      );
      return product
        ? buildVendorProductSnapshot(product, index + 1)
        : {
            ...item,
            code: String(item?.code || "").trim(),
            sort: index + 1,
          };
    })
    .filter((item: any) => item.vendorProductId !== undefined || item.code || item.name || item.model);
}

function normalizePublishConfigData(taskType: string, value: Record<string, any> = {}) {
  const normalized = {
    ...getTaskTypeDefaultData(taskType),
    ...(value || {}),
  };

  const platformConfig = getTaskTypeConfig(taskType);
  if (platformConfig?.fields?.length) {
    platformConfig.fields.forEach((field) => {
      const currentValue = normalized[field.key];
      if (
        field.defaultValue !== undefined &&
        (currentValue === undefined || currentValue === null || currentValue === "")
      ) {
        normalized[field.key] = Array.isArray(field.defaultValue)
          ? [...field.defaultValue]
          : typeof field.defaultValue === "object" && field.defaultValue !== null
            ? JSON.parse(JSON.stringify(field.defaultValue))
            : field.defaultValue;
      }

      if (field.type === "url-list" && !Array.isArray(normalized[field.key])) {
        normalized[field.key] = normalized[field.key] ? [String(normalized[field.key])] : [];
      }

      if (field.type === "sku-list" && !Array.isArray(normalized[field.key])) {
        normalized[field.key] = [];
      }
    });
  }

  return normalized;
}

function ensureUrlListField(fieldKey: string) {
  const currentValue = platformConfigData.value?.[fieldKey];
  if (!Array.isArray(currentValue)) {
    platformConfigData.value[fieldKey] = currentValue ? [String(currentValue)] : [];
  }
}

async function loadTitlePromptDialogPrompts() {
  titlePromptDialogLoading.value = true;
  try {
    const res: any = await getPromptList({
      currentPage: titlePromptDialogPage.value,
      pageSize: titlePromptDialogPageSize.value,
      search: titlePromptDialogSearchText.value.trim() || undefined,
    });
    const payload = res?.data && !Array.isArray(res.data) ? res.data : res;
    const list = Array.isArray(payload) ? payload : Array.isArray(payload?.list) ? payload.list : [];
    titlePromptDialogRows.value = list;
    titlePromptDialogTotal.value = Number(payload?.total ?? list.length);
  } catch (error) {
    console.error("加载标题提示词失败:", error);
    ElMessage.error(t("publishConfig.loadTitlePromptFailed"));
  } finally {
    titlePromptDialogLoading.value = false;
  }
}

function openTitlePromptDialog() {
  titlePromptDialogPage.value = 1;
  titlePromptDialogVisible.value = true;
  void loadTitlePromptDialogPrompts();
}

function handleTitlePromptDialogSearch() {
  titlePromptDialogPage.value = 1;
  void loadTitlePromptDialogPrompts();
}

function resetTitlePromptDialogSearch() {
  titlePromptDialogSearchText.value = "";
  titlePromptDialogPage.value = 1;
  void loadTitlePromptDialogPrompts();
}

function handleTitlePromptDialogPageChange(page: number) {
  titlePromptDialogPage.value = page;
  void loadTitlePromptDialogPrompts();
}

function handleTitlePromptDialogSizeChange(size: number) {
  titlePromptDialogPageSize.value = size;
  titlePromptDialogPage.value = 1;
  void loadTitlePromptDialogPrompts();
}

function selectTitlePrompt(prompt: any) {
  const content = String(prompt?.content || "").trim();
  if (!content) {
    ElMessage.warning(t("publishConfig.promptEmpty"));
    return;
  }
  titleConfigForm.templateContent = content;
  syncCurrentTitleContentIntoActiveTemplate();
  if (
    activeTitleTemplate.value &&
    /^方案\s*\d+$/.test(String(activeTitleTemplate.value.name || "").trim()) &&
    String(prompt?.title || "").trim()
  ) {
    activeTitleTemplate.value.name = String(prompt.title).trim().slice(0, 24);
  }
  titlePromptDialogVisible.value = false;
  ElMessage.success(t("publishConfig.promptFilled"));
}

function resetTitlePromptDialogState() {
  titlePromptDialogVisible.value = false;
  titlePromptDialogSearchText.value = "";
  titlePromptDialogPage.value = 1;
  titlePromptDialogRows.value = [];
  titlePromptDialogTotal.value = 0;
}

function getAppendImageMaxLimit(fieldKey: string) {
  if (fieldKey !== "appendImageUrls") return Infinity;
  const platform = resolveTaskTypePlatform(form.taskType);
  return platform === "doudian" ? 5 : 9;
}

function isAppendImageLimitReached(fieldKey: string) {
  if (fieldKey !== "appendImageUrls") return false;
  const maxLimit = getAppendImageMaxLimit(fieldKey);
  const currentCount = Array.isArray(platformConfigData.value?.[fieldKey])
    ? platformConfigData.value[fieldKey].length
    : 0;
  return currentCount >= maxLimit;
}

function addUrlListItem(fieldKey: string) {
  ensureUrlListField(fieldKey);
  if (isAppendImageLimitReached(fieldKey)) {
    const maxLimit = getAppendImageMaxLimit(fieldKey);
    ElMessage.warning(`最多添加 ${maxLimit} 张附加图片`);
    return;
  }
  platformConfigData.value[fieldKey].push("");
}

function removeUrlListItem(fieldKey: string, index: number) {
  ensureUrlListField(fieldKey);
  const nextList = [...platformConfigData.value[fieldKey]];
  nextList.splice(index, 1);
  platformConfigData.value[fieldKey] = nextList;
}

function getUrlListItemError(fieldKey: string, index: number) {
  if (fieldKey !== "appendImageUrls") {
    return "";
  }
  const invalidItem = appendImageUrlValidation.value.invalidUrls.find(
    (item) => item.index === index,
  );
  return invalidItem ? t("publishConfig.onlyHttpUrl") : "";
}

function splitUrlCandidates(raw: string): string[] {
  return String(raw || "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

function pickRandomCandidate(raw: string): string {
  const candidates = splitUrlCandidates(raw);
  if (candidates.length === 0) return "";
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function removeUrlCandidate(fieldKey: string, index: number, candidateIndex: number) {
  const raw = platformConfigData.value?.[fieldKey]?.[index] || "";
  const candidates = splitUrlCandidates(raw);
  candidates.splice(candidateIndex, 1);
  platformConfigData.value[fieldKey][index] = candidates.join("|");
}

function addSkuItem(fieldKey: string) {
  if (!Array.isArray(platformConfigData.value?.[fieldKey])) {
    platformConfigData.value[fieldKey] = [];
  }
  platformConfigData.value[fieldKey].push({
    remark: '',
    imageIndex: undefined as number | undefined,
    stockMode: 'fixed' as 'fixed' | 'random',
    stock: undefined as number | undefined,
    stockMin: undefined as number | undefined,
    stockMax: undefined as number | undefined,
    priceMode: 'fixed' as 'fixed' | 'random',
    price: undefined as number | undefined,
    priceMin: undefined as number | undefined,
    priceMax: undefined as number | undefined,
    priceDecimals: [] as number[],
    pddGroupPriceMode: 'fixed' as 'fixed' | 'random',
    pddGroupPrice: undefined as number | undefined,
    pddGroupPriceMin: undefined as number | undefined,
    pddGroupPriceMax: undefined as number | undefined,
    vendorProductId: undefined as number | undefined,
  });
}

function removeSkuItem(fieldKey: string, index: number) {
  if (!Array.isArray(platformConfigData.value?.[fieldKey])) return;
  const nextList = [...platformConfigData.value[fieldKey]];
  nextList.splice(index, 1);
  platformConfigData.value[fieldKey] = nextList;
}

function copySkuItem(fieldKey: string, index: number) {
  if (!Array.isArray(platformConfigData.value?.[fieldKey])) return;
  const source = platformConfigData.value[fieldKey][index];
  if (!source) return;
  // 深拷贝一份完整配置插到当前项后面，用户只需微调差异字段
  const cloned = JSON.parse(JSON.stringify(source));
  const nextList = [...platformConfigData.value[fieldKey]];
  nextList.splice(index + 1, 0, cloned);
  platformConfigData.value[fieldKey] = nextList;
}

function moveSkuItem(fieldKey: string, index: number, direction: -1 | 1) {
  if (!Array.isArray(platformConfigData.value?.[fieldKey])) return;
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= platformConfigData.value[fieldKey].length) return;
  const nextList = [...platformConfigData.value[fieldKey]];
  const temp = nextList[index];
  nextList[index] = nextList[targetIndex];
  nextList[targetIndex] = temp;
  platformConfigData.value[fieldKey] = nextList;
}

function onImagePreviewError(event: Event, fieldKey: string, index: number) {
  const img = event.target as HTMLImageElement;
  img.style.objectFit = "none";
  img.style.backgroundColor = "var(--el-fill-color-lighter)";
  img.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='1.5'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpath d='m21 15-5-5L5 21'/%3E%3C/svg%3E";
}

function isTemuProductTemplateField(field: { key?: string; type?: string }) {
  return (
    resolveTaskTypePlatform(form.taskType) === "temu" &&
    String(field?.key || "").trim() === "productTemplate" &&
    field?.type === "textarea"
  );
}

function openTemuTemplateInspector() {
  temuTemplateInspectorVisible.value = true;
}

// 监听任务类型变化，更新配置字段
watch(
  () => form.taskType,
  (newTaskType) => {
    if (newTaskType) {
      currentPlatformConfig.value = getTaskTypeConfig(newTaskType);
      platformConfigData.value = normalizePublishConfigData(newTaskType, platformConfigData.value);
    } else {
      currentPlatformConfig.value = null;
      platformConfigData.value = {};
    }
  },
  { immediate: true },
);

watch(dialogVisible, (value) => {
  if (!value) {
    temuTemplateInspectorVisible.value = false;
    titlePromptDialogVisible.value = false;
  }
});

watch(
  () => platformConfigData.value?.vendorId,
  (vendorId, previousVendorId) => {
    refreshVendorSnapshot();
    if (previousVendorId !== undefined && vendorId !== previousVendorId) {
      platformConfigData.value.vendorProductMappings = [];
    }
    // 实时加载厂家商品
    const numericVendorId = Number(vendorId);
    if (Number.isFinite(numericVendorId) && numericVendorId > 0) {
      loadVendorProducts(numericVendorId);
    } else {
      vendorProductsList.value = [];
    }
  },
);

const taskTypeOptions = computed(() => {
  const baseTaskTypeOptions = publishTaskTypeOptions.value
    .filter((item) => !!getTaskTypeConfig(item.value))
    .map((item) => ({
      label: item.label,
      value: item.value,
      platform: item.platform || resolveTaskTypePlatform(item.value),
      taskKind: item.taskKind,
    }));
  const currentTaskType = String(form.taskType || "").trim();
  if (!currentTaskType || baseTaskTypeOptions.some((item) => item.value === currentTaskType)) {
    return baseTaskTypeOptions;
  }

  const currentPlatform = resolveTaskTypePlatform(currentTaskType);
  const currentTaskConfig = getTaskTypeConfig(currentTaskType);
  if (!currentPlatform || !currentTaskConfig) {
    return baseTaskTypeOptions;
  }

  return [
    {
      label: t("publishConfig.historicalConfig", {
        label: getTaskTypeLabel(currentTaskType, currentPlatform),
      }),
      value: currentTaskType,
      platform: currentPlatform,
      taskKind: currentTaskConfig.taskKind,
    },
    ...baseTaskTypeOptions,
  ];
});

const rules = {
  name: [{ required: true, message: t("publishConfig.enterConfigName"), trigger: "blur" }],
  taskType: [{ required: true, message: t("publishConfig.selectTaskType"), trigger: "change" }],
};

function createEmptyTemplateSlot(): TemplateSlotDraft {
  return {
    id: `slot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    template: null,
    configText: "",
    presetIds: [],
    psdImageIndexes: "",
    hydrating: false,
  };
}

function createEmptyImageSuite(index = 1): ImageSuiteDraft {
  return {
    id: `suite_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: `方案 ${index}`,
    enabled: true,
    aiMatchHint: "",
    templateBinding: undefined,
    psdImageIndexes: "",
    templateBindings: [],
    appendImageUrls: [],
  };
}

function resetTemplateBindingState() {
  activeTemplateSlots.value = [];
  templateBindingDialogTargetSlotId.value = null;
  templateBindingDialogVisible.value = false;
  const initialSuite = createEmptyImageSuite(1);
  imageSuites.value = [initialSuite];
  activeImageSuiteId.value = initialSuite.id;
  imageSuiteMode.value = "fixed";
  imageOrderMode.value = "fixed";
}

function extractSavedSlotsFromRawSuite(raw: any): TemplateSlotSaved[] {
  if (Array.isArray(raw?.templateBindings) && raw.templateBindings.length > 0) {
    return raw.templateBindings
      .filter((item: any) => Boolean(String(item?.templateBinding?.psdTemplateId || "").trim()))
      .map((item: any, slotIdx: number) => ({
        id: String(item?.id || "").trim() || `slot_${slotIdx + 1}`,
        templateBinding: JSON.parse(JSON.stringify(item.templateBinding)),
        psdImageIndexes: typeof item?.psdImageIndexes === "string" ? item.psdImageIndexes : "",
      }));
  }
  if (raw?.templateBinding?.psdTemplateId) {
    return [
      {
        id: "slot_1",
        templateBinding: JSON.parse(JSON.stringify(raw.templateBinding)),
        psdImageIndexes: typeof raw?.psdImageIndexes === "string" ? raw.psdImageIndexes : "",
      },
    ];
  }
  return [];
}

function syncCurrentUiIntoActiveSuite() {
  const suite = imageSuites.value.find((item) => item.id === activeImageSuiteId.value);
  if (!suite) return;
  const serializedSlots: TemplateSlotSaved[] = activeTemplateSlots.value
    .map((slot, idx) => {
      const binding = buildSlotTemplateBindingForSubmit(slot);
      if (!binding) return null;
      return {
        id: slot.id || `slot_${idx + 1}`,
        templateBinding: binding,
        psdImageIndexes: String(slot.psdImageIndexes || "").trim() || undefined,
      };
    })
    .filter((item): item is TemplateSlotSaved => Boolean(item));

  suite.templateBindings = serializedSlots;
  suite.templateBinding = serializedSlots[0]?.templateBinding || undefined;
  suite.psdImageIndexes =
    serializedSlots.length === 1
      ? serializedSlots[0].psdImageIndexes || ""
      : "";
  if (platformConfigData.value && typeof platformConfigData.value === "object") {
    platformConfigData.value.psdImageIndexes = suite.psdImageIndexes || "";
  }
  suite.appendImageUrls = Array.isArray(platformConfigData.value?.appendImageUrls)
    ? [...platformConfigData.value.appendImageUrls]
    : [];
}

async function loadSuiteIntoUi(suite: ImageSuiteDraft) {
  activeImageSuiteId.value = suite.id;
  if (platformConfigData.value && typeof platformConfigData.value === "object") {
    platformConfigData.value.psdImageIndexes = suite.psdImageIndexes || "";
    platformConfigData.value.appendImageUrls = Array.isArray(suite.appendImageUrls)
      ? [...suite.appendImageUrls]
      : [];
  }
  const savedSlots = extractSavedSlotsFromRawSuite(suite);
  if (!savedSlots.length) {
    activeTemplateSlots.value = [];
    return;
  }
  const drafts: TemplateSlotDraft[] = savedSlots.map((saved) => ({
    id: saved.id || createEmptyTemplateSlot().id,
    template: null,
    configText: "",
    presetIds: [],
    psdImageIndexes: saved.psdImageIndexes || "",
    hydrating: true,
  }));
  activeTemplateSlots.value = drafts;
  templateBindingHydrating.value = true;
  try {
    await Promise.all(
      savedSlots.map(async (saved, idx) => {
        const slotId = drafts[idx]?.id;
        if (!slotId || !saved.templateBinding?.psdTemplateId) return;
        await hydrateSlotTemplate(slotId, saved.templateBinding.psdTemplateId);
        const reactiveSlot = activeTemplateSlots.value.find((item) => item.id === slotId);
        if (!reactiveSlot) return;
        reactiveSlot.configText = formatTemplateBindingConfig(
          saved.templateBinding?.psdTemplateConfig ?? reactiveSlot.template?.psdTemplateConfig,
        );
        hydrateSlotTemplateConfigs(reactiveSlot, saved.templateBinding);
      }),
    );
  } finally {
    templateBindingHydrating.value = false;
  }
}

async function switchImageSuite(suiteId: string) {
  if (!suiteId || suiteId === activeImageSuiteId.value) return;
  syncCurrentUiIntoActiveSuite();
  const target = imageSuites.value.find((item) => item.id === suiteId);
  if (target) {
    await loadSuiteIntoUi(target);
  }
}

async function addImageSuite(copyCurrent = false) {
  syncCurrentUiIntoActiveSuite();
  const current = activeImageSuite.value;
  const nextIndex = imageSuites.value.length + 1;
  const nextSuite: ImageSuiteDraft = copyCurrent && current
    ? {
        id: createEmptyImageSuite(nextIndex).id,
        name: `方案 ${nextIndex}`,
        enabled: true,
        aiMatchHint: current.aiMatchHint || "",
        templateBinding: current.templateBinding
          ? JSON.parse(JSON.stringify(current.templateBinding))
          : undefined,
        templateBindings: Array.isArray(current.templateBindings)
          ? JSON.parse(JSON.stringify(current.templateBindings))
          : [],
        psdImageIndexes: current.psdImageIndexes || "",
        appendImageUrls: Array.isArray(current.appendImageUrls)
          ? [...current.appendImageUrls]
          : [],
      }
    : createEmptyImageSuite(nextIndex);
  imageSuites.value = [...imageSuites.value, nextSuite];
  await loadSuiteIntoUi(nextSuite);
}

async function removeImageSuite(suiteId: string) {
  if (imageSuites.value.length <= 1) return;
  syncCurrentUiIntoActiveSuite();
  const nextSuites = imageSuites.value.filter((item) => item.id !== suiteId);
  imageSuites.value = nextSuites;
  if (nextSuites.length <= 1) {
    imageSuiteMode.value = "fixed";
  }
  if (activeImageSuiteId.value === suiteId && nextSuites[0]) {
    await loadSuiteIntoUi(nextSuites[0]);
  }
}

async function initImageSuitesFromConfigData(configData?: any) {
  if (Array.isArray(configData?.imageSuites) && configData.imageSuites.length > 0) {
    imageSuites.value = configData.imageSuites.map((raw: any, idx: number) => {
      const slots = extractSavedSlotsFromRawSuite(raw);
      return {
        id: String(raw?.id || "").trim() || createEmptyImageSuite(idx + 1).id,
        name: String(raw?.name || "").trim() || `方案 ${idx + 1}`,
        enabled: raw?.enabled !== false,
        aiMatchHint: String(raw?.aiMatchHint || ""),
        templateBinding: slots[0]?.templateBinding || undefined,
        templateBindings: slots,
        psdImageIndexes: slots.length === 1 ? slots[0].psdImageIndexes || "" : "",
        appendImageUrls: Array.isArray(raw?.appendImageUrls)
          ? raw.appendImageUrls.map((u: any) => String(u || "")).filter(Boolean)
          : [],
      };
    });
    imageSuiteMode.value =
      configData.imageSuiteMode === "ai"
        ? "ai"
        : configData.imageSuiteMode === "random"
          ? "random"
          : "fixed";
    imageOrderMode.value = configData.imageOrderMode === "random" ? "random" : "fixed";
    const target =
      imageSuites.value.find((item) => item.id === configData.activeImageSuiteId) ||
      imageSuites.value[0];
    await loadSuiteIntoUi(target);
    return;
  }

  const defaultSlots = extractSavedSlotsFromRawSuite({
    templateBinding: configData?.templateBinding,
    psdImageIndexes:
      typeof platformConfigData.value?.psdImageIndexes === "string"
        ? platformConfigData.value.psdImageIndexes
        : typeof configData?.psdImageIndexes === "string"
          ? configData.psdImageIndexes
          : "",
  });
  const defaultSuite: ImageSuiteDraft = {
    id: "suite_1",
    enabled: true,
    aiMatchHint: "",
    name: "方案 1",
    templateBinding: defaultSlots[0]?.templateBinding || undefined,
    templateBindings: defaultSlots,
    psdImageIndexes: defaultSlots.length === 1 ? defaultSlots[0].psdImageIndexes || "" : "",
    appendImageUrls: Array.isArray(platformConfigData.value?.appendImageUrls)
      ? [...platformConfigData.value.appendImageUrls]
      : Array.isArray(configData?.appendImageUrls)
        ? [...configData.appendImageUrls]
        : [],
  };
  imageSuites.value = [defaultSuite];
  imageSuiteMode.value = "fixed";
  imageOrderMode.value = configData?.imageOrderMode === "random" ? "random" : "fixed";
  await loadSuiteIntoUi(defaultSuite);
}

function buildImageSuitesPayloadForSubmit() {
  syncCurrentUiIntoActiveSuite();
  const cleaned = imageSuites.value.map((suite, idx) => {
    const slots = (suite.templateBindings || [])
      .filter((s) => Boolean(s?.templateBinding?.psdTemplateId))
      .map((s, slotIdx) => ({
        id: s.id || `slot_${slotIdx + 1}`,
        templateBinding: s.templateBinding,
        ...(String(s.psdImageIndexes || "").trim()
          ? { psdImageIndexes: String(s.psdImageIndexes || "").trim() }
          : {}),
      }));
    const aiMatchHint = String(suite.aiMatchHint || "").trim();
    return {
      id: suite.id,
      name: String(suite.name || "").trim() || `方案 ${idx + 1}`,
      enabled: suite.enabled !== false,
      ...(aiMatchHint ? { aiMatchHint } : {}),
      templateBinding: slots[0]?.templateBinding || undefined,
      templateBindings: slots.length > 0 ? slots : undefined,
      psdImageIndexes:
        slots.length === 1
          ? slots[0].psdImageIndexes || undefined
          : undefined,
      appendImageUrls: Array.isArray(suite.appendImageUrls)
        ? suite.appendImageUrls.map((u) => String(u || "").trim()).filter(Boolean)
        : [],
    };
  });
  return {
    imageSuites: cleaned,
    imageSuiteMode: cleaned.length > 1 ? imageSuiteMode.value : ("fixed" as const),
    imageOrderMode: imageOrderMode.value,
    activeImageSuiteId: activeImageSuiteId.value || cleaned[0]?.id,
  };
}

function formatTemplateBindingConfig(config: any): string {
  if (config === undefined || config === null || config === "") {
    return "";
  }

  if (typeof config === "string") {
    return config.trim();
  }

  try {
    return JSON.stringify(config, null, 2);
  } catch {
    return String(config);
  }
}

function parseTemplateBindingConfigText(text: string): any {
  if (!text || !text.trim()) return undefined;

  const trimmedText = text.trim();
  try {
    return JSON.parse(trimmedText);
  } catch {
    try {
      const func = new Function("return " + trimmedText);
      const result = func();
      if (typeof result === "object" && result !== null) {
        return result;
      }
      throw new Error(t("publishConfig.psdParseNotObject"));
    } catch {
      throw new Error(t("publishConfig.psdFormatError"));
    }
  }
}

function normalizeTemplateBindingTemplate(template: any) {
  if (!template?.id) {
    return null;
  }

  const rawVariants = Array.isArray(template?.configVariants)
    ? template.configVariants
    : Array.isArray(template?.meta?.configVariants)
      ? template.meta.configVariants
      : [];

  const thumbnails = normalizeThumbnailList(template.thumbnail || template.preview || template.image);
  return {
    id: String(template.id),
    name: String(template.name || "").trim(),
    thumbnail: thumbnails[0] || "",
    thumbnails,
    description: String(template.description || "").trim(),
    psdTemplateConfig: template?.psdTemplateConfig ?? null,
    psdFileInfo: template?.psdFileInfo ?? null,
    configVariants: rawVariants,
    createTime:
      template?.createTime || template?.uploadTime || template?.createdAt || template?.updateTime,
    enabled: template.enabled !== false,
    missing: Boolean(template?.missing),
  };
}

function getSlotPresets(slot: TemplateSlotDraft): any[] {
  return Array.isArray(slot?.template?.configVariants) ? slot.template.configVariants : [];
}

function getSlotDefaultConfigText(slot: TemplateSlotDraft): string {
  return formatTemplateBindingConfig(slot?.template?.psdTemplateConfig);
}

type SlotLayerOverlay = { url: string; style: Record<string, string> };
type SlotLayerPreviewTile = {
  key: string;
  baseUrl: string;
  overlays: SlotLayerOverlay[];
  label: string;
  kind: "layer" | "background";
};

const slotPreviewLightboxVisible = ref(false);
const slotPreviewLightboxTitle = ref("");
const slotPreviewLightboxTiles = ref<SlotLayerPreviewTile[]>([]);
const slotPreviewLightboxIndex = ref(0);

function isSlotPreviewHttpUrl(val: unknown): boolean {
  const s = String(val || "").trim();
  return /^https?:\/\//i.test(s) || /^data:image\//i.test(s) || s.startsWith("/");
}

function buildSlotOverlayStyle(item: any): Record<string, string> {
  const pos = item?.position || {};
  const size = item?.size || {};
  const posUnit = pos.unit === "px" ? "px" : "%";
  const sizeUnit = size.unit === "px" ? "px" : "%";
  const x = Number.isFinite(Number(pos.x)) ? Number(pos.x) : 0;
  const y = Number.isFinite(Number(pos.y)) ? Number(pos.y) : 0;
  const width = Number.isFinite(Number(size.width)) ? Number(size.width) : 100;
  const height = size.height !== undefined && Number.isFinite(Number(size.height)) ? Number(size.height) : undefined;
  const rawOpacity = item?.opacity !== undefined ? Number(item.opacity) : 100;
  const opacity = rawOpacity > 1 ? Math.max(0, Math.min(1, rawOpacity / 100)) : Math.max(0, Math.min(1, rawOpacity));
  const style: Record<string, string> = {
    left: posUnit === "%" ? `${x}%` : `${x}px`,
    top: posUnit === "%" ? `${y}%` : `${y}px`,
    width: sizeUnit === "%" ? `${width}%` : `${width}px`,
    opacity: String(opacity),
  };
  if (height !== undefined) style.height = sizeUnit === "%" ? `${height}%` : `${height}px`;
  return style;
}

function resolveSlotPreviewConfig(slot: TemplateSlotDraft): Record<string, any> | null {
  const presets = getSlotPresets(slot);
  const selectedIds = Array.isArray(slot.presetIds)
    ? slot.presetIds.filter((id) => id && id !== TEMPLATE_PRESET_RANDOM_VALUE)
    : [];
  if (selectedIds.length > 0) {
    const matched = presets.find((v: any) => String(v?.variantId) === selectedIds[0]);
    if (matched?.config && typeof matched.config === "object") return matched.config;
  }
  const raw = String(slot.configText || "").trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      // ignore invalid json while typing
    }
  }
  const fallback = slot?.template?.psdTemplateConfig;
  return fallback && typeof fallback === "object" && !Array.isArray(fallback) ? fallback : null;
}

function getSlotLayerPreviewTiles(slot: TemplateSlotDraft): SlotLayerPreviewTile[] {
  const cfg = resolveSlotPreviewConfig(slot);
  if (!cfg) return [];
  const thumbs = normalizeThumbnailList(slot.template?.thumbnails || slot.template?.thumbnail);
  const defaultThumb = thumbs[0] || "";
  const tiles: SlotLayerPreviewTile[] = [];

  const smartObjects = Array.isArray(cfg.smart_objects) ? cfg.smart_objects : [];
  const bgUrls: string[] = [];
  for (const so of smartObjects) {
    if (!so || typeof so !== "object") continue;
    const layerName = String(so.layer_name || so.name || "").toLowerCase();
    const isBg = Boolean(so.is_background) || layerName.includes("背景") || layerName.includes("bg") || layerName.includes("background") || layerName.includes("桌面");
    const url = String(so.image_path || so.imageUrl || so.url || "").trim();
    if (isBg && isSlotPreviewHttpUrl(url) && !bgUrls.includes(url)) bgUrls.push(url);
  }

  const overlays = Array.isArray(cfg.overlays) ? cfg.overlays : [];
  const grouped = new Map<string, SlotLayerOverlay[]>();
  for (const entry of overlays) {
    if (!entry || typeof entry !== "object") continue;
    const abKey = entry.artboard !== undefined && entry.artboard !== null && entry.artboard !== ""
      ? String(entry.artboard)
      : "1";
    const items = Array.isArray(entry.images) ? entry.images : [entry];
    const list = grouped.get(abKey) || [];
    for (const item of items) {
      const url = String(item?.image_path || item?.imageUrl || item?.url || "").trim();
      if (!isSlotPreviewHttpUrl(url)) continue;
      list.push({ url, style: buildSlotOverlayStyle(item) });
    }
    if (list.length) grouped.set(abKey, list);
  }

  Array.from(grouped.entries()).forEach(([abKey, ovList], idx) => {
    const abNum = Number(abKey);
    const baseUrl = (Number.isFinite(abNum) && abNum >= 1 ? thumbs[abNum - 1] : "") || defaultThumb || bgUrls[0] || "";
    tiles.push({
      key: `${slot.id}-ab-${abKey}-${idx}`,
      baseUrl,
      overlays: ovList,
      label: `画板 ${abKey}`,
      kind: "layer",
    });
  });

  bgUrls.forEach((bgUrl, bIdx) => {
    tiles.push({
      key: `${slot.id}-bg-${bIdx}`,
      baseUrl: bgUrl,
      overlays: [],
      label: bgUrls.length > 1 ? `背景 ${bIdx + 1}` : "背景",
      kind: "background",
    });
  });

  return tiles;
}

function openSlotPreviewLightbox(slot: TemplateSlotDraft, tileIndex: number) {
  const tiles = getSlotLayerPreviewTiles(slot);
  if (!tiles.length) return;
  slotPreviewLightboxTitle.value = slot.template?.name || "方案预览";
  slotPreviewLightboxTiles.value = tiles;
  slotPreviewLightboxIndex.value = Math.max(0, Math.min(tileIndex, tiles.length - 1));
  slotPreviewLightboxVisible.value = true;
}

function isAllSlotPresetsSelected(slot: TemplateSlotDraft): boolean {
  const presets = getSlotPresets(slot);
  if (!presets.length) return false;
  const selected = new Set((slot.presetIds || []).filter((id) => id && id !== TEMPLATE_PRESET_RANDOM_VALUE));
  return presets.every((v: any) => selected.has(String(v?.variantId)));
}

function hydrateSlotTemplateConfigs(slot: TemplateSlotDraft, binding?: any) {
  const presets = getSlotPresets(slot);
  const validPresetIdSet = new Set(presets.map((v: any) => String(v?.variantId)));
  const strategy = String(binding?.strategy || "fixed");
  const rawConfigs = Array.isArray(binding?.configs) ? binding.configs : [];
  const presetIds: string[] = Array.from(
    new Set<string>(
      rawConfigs
        .filter((item: any) => item?.source === "preset" && item?.variantId)
        .map((item: any) => String(item.variantId)),
    ),
  ).filter((id) => !validPresetIdSet.size || validPresetIdSet.has(id));

  if (presetIds.length > 1) {
    slot.presetIds = presetIds;
    return;
  }

  if (strategy === "random" && presets.length > 0 && presetIds.length === 0) {
    slot.presetIds = presets.map((v: any) => String(v.variantId));
    return;
  }

  if (presetIds.length === 1) {
    slot.presetIds = [presetIds[0]];
    const matched = presets.find((v: any) => String(v?.variantId) === presetIds[0]);
    if (matched?.config) {
      slot.configText = formatTemplateBindingConfig(matched.config);
    }
    return;
  }

  slot.presetIds = [];
  if (!binding?.psdTemplateConfig) {
    const legacyCustom = rawConfigs.find(
      (item: any) => item?.source === "custom" && item?.config && typeof item.config === "object",
    );
    if (legacyCustom?.config) {
      slot.configText = formatTemplateBindingConfig(legacyCustom.config);
    }
  }
}

function handleSlotPresetChange(slot: TemplateSlotDraft, val: string[]) {
  const presets = getSlotPresets(slot);
  const rawList = Array.isArray(val) ? val : [];
  if (rawList.includes(TEMPLATE_PRESET_RANDOM_VALUE)) {
    const realSelected = rawList.filter((id) => id && id !== TEMPLATE_PRESET_RANDOM_VALUE);
    const allIds = presets.map((v: any) => String(v.variantId));
    const alreadyAll = allIds.length > 0 && allIds.every((id) => realSelected.includes(id));
    slot.presetIds = alreadyAll ? [] : allIds;
  } else {
    slot.presetIds = rawList.filter(Boolean);
  }

  if (slot.presetIds.length === 0) {
    if (!slot.configText.trim()) {
      slot.configText = getSlotDefaultConfigText(slot);
    }
    return;
  }

  if (slot.presetIds.length === 1) {
    const matched = presets.find((v: any) => String(v?.variantId) === slot.presetIds[0]);
    if (matched?.config) {
      slot.configText = formatTemplateBindingConfig(matched.config);
    }
  }
}

function handleSlotConfigTextInput(slot: TemplateSlotDraft) {
  if (slot.presetIds.length > 0) {
    slot.presetIds = [];
  }
}

function buildSlotTemplateBindingForSubmit(slot?: TemplateSlotDraft | null) {
  const templateId = String(slot?.template?.id || "").trim();
  if (!slot || !templateId) return undefined;
  const presets = getSlotPresets(slot);
  const selectedIds = Array.from(
    new Set(
      (Array.isArray(slot.presetIds) ? slot.presetIds : []).filter(
        (id) => id && id !== TEMPLATE_PRESET_RANDOM_VALUE,
      ),
    ),
  );

  if (selectedIds.length > 1) {
    return {
      psdTemplateId: templateId,
      strategy: "random" as const,
      configs: selectedIds.map((id) => {
        const matched = presets.find((v: any) => String(v?.variantId) === id);
        return {
          source: "preset" as const,
          variantId: id,
          name: matched?.name ? String(matched.name) : undefined,
        };
      }),
      psdTemplateConfig: undefined,
    };
  }

  if (selectedIds.length === 1) {
    const matched = presets.find((v: any) => String(v?.variantId) === selectedIds[0]);
    return {
      psdTemplateId: templateId,
      strategy: "fixed" as const,
      configs: [
        {
          source: "preset" as const,
          variantId: selectedIds[0],
          name: matched?.name ? String(matched.name) : undefined,
        },
      ],
      psdTemplateConfig: undefined,
    };
  }

  return {
    psdTemplateId: templateId,
    strategy: "fixed" as const,
    configs: undefined,
    psdTemplateConfig: parseTemplateBindingConfigText(slot.configText),
  };
}

function buildTemplateBindingForSubmit() {
  return buildSlotTemplateBindingForSubmit(activeTemplateSlots.value[0]);
}

async function hydrateSlotTemplate(slotId: string, psdTemplateId?: string | null) {
  const findSlot = () => activeTemplateSlots.value.find((item) => item.id === slotId);
  const normalizedId = String(psdTemplateId || "").trim();
  const initialSlot = findSlot();
  if (!initialSlot) return;
  if (!normalizedId) {
    initialSlot.template = null;
    initialSlot.hydrating = false;
    return;
  }

  initialSlot.hydrating = true;
  try {
    const detail = await psdTemplateApi.getPsdTemplateDetail(normalizedId);
    const currentSlot = findSlot();
    if (!currentSlot) return;
    currentSlot.template = normalizeTemplateBindingTemplate(detail) || {
      id: normalizedId,
      name: t("publishConfig.templateLoadFailed"),
      thumbnail: "",
      description: "",
      psdTemplateConfig: null,
      createTime: "",
      enabled: false,
      missing: true,
    };
    if (!currentSlot.configText.trim()) {
      currentSlot.configText = formatTemplateBindingConfig(
        currentSlot.template?.psdTemplateConfig,
      );
    }
  } catch (error) {
    console.error("加载绑定模板详情失败:", error);
    const currentSlot = findSlot();
    if (!currentSlot) return;
    currentSlot.template = {
      id: normalizedId,
      name: t("publishConfig.templateNotFound"),
      thumbnail: "",
      description: "",
      psdTemplateConfig: null,
      createTime: "",
      enabled: false,
      missing: true,
    };
  } finally {
    const currentSlot = findSlot();
    if (currentSlot) {
      currentSlot.hydrating = false;
    }
  }
}

async function loadTemplateBindingDialogTemplates() {
  templateBindingDialogLoading.value = true;
  try {
    const res: any = await psdTemplateApi.getPsdTemplatePage({
      currentPage: templateBindingDialogPage.value,
      pageSize: templateBindingDialogPageSize.value,
      searchKeyword: templateBindingDialogSearchText.value.trim() || undefined,
      enabled: true,
    });
    const list = Array.isArray(res) ? res : Array.isArray(res?.list) ? res.list : [];
    templateBindingDialogRows.value = list
      .map((item: any) => normalizeTemplateBindingTemplate(item))
      .filter(Boolean);
    templateBindingDialogTotal.value = Number(res?.total ?? list.length);
  } catch (error) {
    console.error("加载套图模板失败:", error);
    ElMessage.error(t("publishConfig.loadTemplateFailed"));
  } finally {
    templateBindingDialogLoading.value = false;
  }
}

function openTemplateBindingDialog(targetSlotId?: string) {
  templateBindingDialogTargetSlotId.value = targetSlotId || "__append__";
  templateBindingDialogVisible.value = true;
  templateBindingDialogPage.value = 1;
  loadTemplateBindingDialogTemplates();
}

function handleTemplateBindingDialogSearch() {
  templateBindingDialogPage.value = 1;
  loadTemplateBindingDialogTemplates();
}

function resetTemplateBindingDialogSearch() {
  templateBindingDialogSearchText.value = "";
  templateBindingDialogPage.value = 1;
  loadTemplateBindingDialogTemplates();
}

function handleTemplateBindingDialogPageChange(page: number) {
  templateBindingDialogPage.value = page;
  loadTemplateBindingDialogTemplates();
}

function handleTemplateBindingDialogSizeChange(size: number) {
  templateBindingDialogPageSize.value = size;
  templateBindingDialogPage.value = 1;
  loadTemplateBindingDialogTemplates();
}

function selectTemplateBinding(template: any) {
  const normalized = normalizeTemplateBindingTemplate(template);
  if (!normalized?.id) {
    ElMessage.warning(t("publishConfig.templateDataInvalid"));
    return;
  }

  const targetId = templateBindingDialogTargetSlotId.value;
  let resolvedSlotId = "";
  const existingSlot =
    targetId && targetId !== "__append__"
      ? activeTemplateSlots.value.find((item) => item.id === targetId)
      : undefined;
  if (!existingSlot) {
    const nextSlot = createEmptyTemplateSlot();
    nextSlot.template = normalized;
    nextSlot.configText = formatTemplateBindingConfig(normalized.psdTemplateConfig);
    activeTemplateSlots.value = [...activeTemplateSlots.value, nextSlot];
    resolvedSlotId = nextSlot.id;
  } else {
    const isSameTemplate = existingSlot.template?.id === normalized.id;
    existingSlot.template = normalized;
    existingSlot.configText = formatTemplateBindingConfig(normalized.psdTemplateConfig);
    if (!isSameTemplate) {
      existingSlot.presetIds = [];
    }
    resolvedSlotId = existingSlot.id;
  }
  templateBindingDialogVisible.value = false;
  void hydrateSlotTemplate(resolvedSlotId, normalized.id);
}

function removeTemplateSlot(slotId: string) {
  activeTemplateSlots.value = activeTemplateSlots.value.filter((item) => item.id !== slotId);
}

function moveTemplateSlot(index: number, delta: number) {
  const targetIndex = index + delta;
  if (targetIndex < 0 || targetIndex >= activeTemplateSlots.value.length) return;
  const next = [...activeTemplateSlots.value];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  activeTemplateSlots.value = next;
}

function getRowTemplateSummary(row: any): { firstId: string; count: number } {
  const suites = Array.isArray(row?.configData?.imageSuites) ? row.configData.imageSuites : [];
  const activeSuite =
    suites.find((s: any) => s?.id === row?.configData?.activeImageSuiteId) || suites[0];
  if (activeSuite) {
    const slots = extractSavedSlotsFromRawSuite(activeSuite);
    if (slots.length > 0) {
      return {
        firstId: String(slots[0].templateBinding?.psdTemplateId || ""),
        count: slots.length,
      };
    }
  }
  const legacyId = String(row?.configData?.templateBinding?.psdTemplateId || "").trim();
  return { firstId: legacyId, count: legacyId ? 1 : 0 };
}

interface RowImageSpecRuleView {
  label: string;
  ratioText: string;
  toleranceText: string;
  ratioLabel: string;
  isUnlimited: boolean;
  cropMode: "croppable_only" | "non_croppable_only" | "any_no_crop";
  cropText: string;
  cutoutMode: "any" | "required" | "forbidden";
  cutoutText: string;
  resText: string;
  summaryText: string;
}

function formatRowRatioNumber(val: unknown): string {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return "";
  return String(Number(n.toFixed(2)));
}

function parseRowImageSpecRule(rule: any, fallbackMinRes?: any): RowImageSpecRuleView {
  const ratioMode = rule?.ratioMode;
  const minR = formatRowRatioNumber(rule?.aspectRatioMin);
  const maxR = formatRowRatioNumber(rule?.aspectRatioMax);
  const fixedR = formatRowRatioNumber(rule?.aspectRatio);
  const tolNum = Number(rule?.aspectRatioTolerance);
  const toleranceText = Number.isFinite(tolNum) && tolNum > 0 ? `±${Math.round(tolNum * 100)}%` : "";
  const rawLabel = String(rule?.aspectRatioLabel || "").trim();

  let ratioText = "";
  let isUnlimited = false;
  if (ratioMode === "range" && minR && maxR) {
    ratioText = `${minR}~${maxR}`;
  } else if (ratioMode === "unlimited" || !fixedR) {
    ratioText = "比例不限";
    isUnlimited = true;
  } else {
    ratioText = `${fixedR}:1`;
  }

  const normalizedRaw = rawLabel.replace(/\s+/g, "");
  const normalizedRatio = ratioText.replace(/\s+/g, "");
  const ratioLabel = normalizedRaw && normalizedRaw !== normalizedRatio ? rawLabel : "";

  const rawCrop = rule?.cropMode;
  const cropMode: "croppable_only" | "non_croppable_only" | "any_no_crop" =
    rawCrop === "non_croppable_only" || rawCrop === "any_no_crop" || rawCrop === "croppable_only"
      ? rawCrop
      : "croppable_only";
  const cropText =
    cropMode === "non_croppable_only" ? "禁裁" : cropMode === "any_no_crop" ? "裁剪不限" : "可裁";

  const rawCutout = rule?.cutoutMode;
  const cutoutMode: "any" | "required" | "forbidden" =
    rawCutout === "required" || rawCutout === "forbidden" ? rawCutout : "any";
  const cutoutText = cutoutMode === "required" ? "仅抠图" : cutoutMode === "forbidden" ? "非抠图" : "";

  const minRes = rule?.minResolution || fallbackMinRes || null;
  const minW = Number(minRes?.minWidth || 0);
  const minH = Number(minRes?.minHeight || 0);
  const resText = minW > 0 || minH > 0 ? `≥${minW > 0 ? minW : 0}×${minH > 0 ? minH : 0}` : "";

  const metaParts = [cropText, cutoutText, resText].filter(Boolean);
  const mainPart = [ratioText, toleranceText, ratioLabel ? `(${ratioLabel})` : ""].filter(Boolean).join(" ");
  const summaryText = [mainPart, metaParts.join(" · ")].filter(Boolean).join(" · ");

  return {
    label: String(rule?.label || "").trim(),
    ratioText,
    toleranceText,
    ratioLabel,
    isUnlimited,
    cropMode,
    cropText,
    cutoutMode,
    cutoutText,
    resText,
    summaryText,
  };
}

function getRowImageSpecSummary(row: any): { primary: RowImageSpecRuleView; rules: RowImageSpecRuleView[]; extraCount: number } | null {
  const spec = row?.configData?.imageSpecConfig;
  if (!spec || typeof spec !== "object") return null;
  const rawRules = Array.isArray(spec.matchRules) && spec.matchRules.length > 0 ? spec.matchRules : [spec];
  const rules = rawRules.map((r: any) => parseRowImageSpecRule(r, spec.minResolution));
  return {
    primary: rules[0],
    rules,
    extraCount: Math.max(0, rules.length - 1),
  };
}

function resetImageSpecForm() {
  imageSpecForm.label = "";
  imageSpecForm.ratioMode = "fixed";
  imageSpecForm.cutoutMode = "any";
  imageSpecForm.cropMode = "croppable_only";
  imageSpecForm.aspectRatio = undefined;
  imageSpecForm.aspectRatioMin = undefined;
  imageSpecForm.aspectRatioMax = undefined;
  imageSpecForm.aspectRatioTolerance = 0.08;
  imageSpecForm.aspectRatioLabel = "";
  imageSpecForm.minWidth = undefined;
  imageSpecForm.minHeight = undefined;
  extraMatchRules.value = [];
}

function hydrateImageSpecForm(spec?: any) {
  if (spec && typeof spec === "object" && Array.isArray(spec.matchRules) && spec.matchRules.length > 0) {
    Object.assign(imageSpecForm, parseRawMatchRule(spec.matchRules[0]));
    const minRes = spec.minResolution ?? spec.matchRules[0]?.minResolution;
    imageSpecForm.minWidth = minRes?.minWidth !== undefined ? Number(minRes.minWidth) : undefined;
    imageSpecForm.minHeight = minRes?.minHeight !== undefined ? Number(minRes.minHeight) : undefined;
    extraMatchRules.value = spec.matchRules.slice(1).map((r: any) => parseRawMatchRule(r));
    return;
  }

  if (
    spec &&
    typeof spec === "object" &&
    (spec.ratioMode ||
      spec.cutoutMode ||
      spec.cropMode ||
      spec.aspectRatio ||
      spec.aspectRatioMin ||
      spec.aspectRatioMax ||
      spec.aspectRatioLabel ||
      spec.minResolution)
  ) {
    Object.assign(imageSpecForm, parseRawMatchRule(spec));
    const minRes = spec.minResolution;
    imageSpecForm.minWidth = minRes?.minWidth !== undefined ? Number(minRes.minWidth) : undefined;
    imageSpecForm.minHeight = minRes?.minHeight !== undefined ? Number(minRes.minHeight) : undefined;
    extraMatchRules.value = [];
  } else {
    resetImageSpecForm();
  }
}

function getImageSpecConfigForSubmit() {
  const primary = normalizeMatchRuleForSubmit(imageSpecForm);
  const extras = extraMatchRules.value.map((r) => normalizeMatchRuleForSubmit(r));

  const minWidth =
    imageSpecForm.minWidth !== undefined &&
    !isNaN(Number(imageSpecForm.minWidth)) &&
    Number(imageSpecForm.minWidth) > 0
      ? Number(imageSpecForm.minWidth)
      : undefined;

  const minHeight =
    imageSpecForm.minHeight !== undefined &&
    !isNaN(Number(imageSpecForm.minHeight)) &&
    Number(imageSpecForm.minHeight) > 0
      ? Number(imageSpecForm.minHeight)
      : undefined;

  const minResolution =
    minWidth || minHeight ? { minWidth, minHeight } : undefined;

  if (
    !primary.aspectRatio &&
    !primary.aspectRatioMin &&
    !primary.aspectRatioMax &&
    !primary.aspectRatioLabel &&
    !minResolution &&
    primary.ratioMode !== "unlimited" &&
    primary.cutoutMode === "any" &&
    primary.cropMode === "croppable_only" &&
    extras.length === 0
  ) {
    return undefined;
  }

  const baseSpec = {
    ratioMode: primary.ratioMode,
    cutoutMode: primary.cutoutMode,
    cropMode: primary.cropMode,
    aspectRatio: primary.aspectRatio,
    aspectRatioMin: primary.aspectRatioMin,
    aspectRatioMax: primary.aspectRatioMax,
    aspectRatioTolerance: primary.aspectRatioTolerance,
    aspectRatioLabel: primary.aspectRatioLabel,
    minResolution,
  };

  if (extras.length > 0) {
    return {
      ...baseSpec,
      matchRules: [primary, ...extras],
    };
  }

  return baseSpec;
}

const handleAdd = () => {
  dialogTitle.value = t("publishConfig.addConfig");
  form.id = undefined;
  form.name = "";
  form.taskType = "";
  form.description = "";
  form.isActive = true;
  form.shopId = "";
  form.shopName = "";
  titleConfigForm.mode = "ai";
  titleConfigForm.fixedTitle = "";
  resetTitleTemplatesState();
  resetTitlePromptDialogState();
  platformConfigData.value = {};
  currentPlatformConfig.value = null;
  temuTemplateInspectorVisible.value = false;
  resetTemplateBindingState();
  resetImageSpecForm();
  dialogVisible.value = true;
};

const handleEdit = async (row: any) => {
  dialogTitle.value = t("publishConfig.editConfig");
  form.id = row.id;
  form.name = row.name;
  form.taskType = row.taskType || derivePublishTaskTypeByPlatform(row.platform);
  form.description = row.description;
  form.isActive = row.isActive;
  form.shopId = row.shopId || "";
  form.shopName = row.shopName || "";

  const configData = row.configData || {};
  titleConfigForm.mode =
    configData.titleConfig?.mode === "fixed" || configData.titleConfig?.fixedTitle ? "fixed" : "ai";
  titleConfigForm.fixedTitle = configData.titleConfig?.fixedTitle || "";
  initTitleTemplatesFromConfigData(configData);

  // 加载任务类型配置数据
  currentPlatformConfig.value = getTaskTypeConfig(form.taskType);
  platformConfigData.value = normalizePublishConfigData(
    form.taskType,
    formatTaskTypeConfigForEdit(form.taskType, configData),
  );
  // 加载厂家商品（编辑回显）
  const editVendorId = Number(platformConfigData.value?.vendorId);
  if (Number.isFinite(editVendorId) && editVendorId > 0) {
    loadVendorProducts(editVendorId);
  }
  temuTemplateInspectorVisible.value = false;
  resetTemplateBindingState();
  hydrateImageSpecForm(configData.imageSpecConfig);
  await initImageSuitesFromConfigData(configData);
  dialogVisible.value = true;
};

const submitForm = async () => {
  if (!formRef.value || submitLoading.value) return;

  submitLoading.value = true;
  try {
    await formRef.value.validate();
    applyVendorSnapshotBeforeSubmit();

    // 校验任务类型配置
    const validation = validateTaskTypeConfig(form.taskType, platformConfigData.value);
    if (!validation.valid) {
      ElMessage.error(validation.errors.join("；"));
      return;
    }

    if (appendImageUrlValidation.value.hasError) {
      ElMessage.error(t("publishConfig.appendImageInvalid"));
      return;
    }

    if (psdImageIndexesValidation.value.hasError) {
      ElMessage.error(t("publishConfig.psdImageIndexesInvalid"));
      return;
    }

    if (
      imageSuites.value.length > 1 &&
      (imageSuiteMode.value === "random" || imageSuiteMode.value === "ai") &&
      enabledImageSuiteCount.value === 0
    ) {
      ElMessage.error(
        imageSuiteMode.value === "ai"
          ? "AI 智能决策模式下至少需要开启 1 个图片方案"
          : "随机抽取方案模式下至少需要开启 1 个图片方案",
      );
      return;
    }

    // 格式化任务类型配置
    const formattedConfigData = formatTaskTypeConfigForSubmit(
      form.taskType,
      platformConfigData.value,
    );
    const resolvedPlatform = resolveTaskTypePlatform(form.taskType);

    if (!resolvedPlatform) {
      ElMessage.error(t("publishConfig.taskTypeNoPlatform"));
      return;
    }

    // 抖店：一个配置必须且只能绑定一个店铺，未绑定不允许保存
    if (resolvedPlatform === "doudian" && !form.shopId) {
      ElMessage.error("抖店发布配置必须绑定店铺：请选择该配置要发往的店铺");
      return;
    }

    if (supportsFixedTitle.value && titleConfigForm.mode === "fixed") {
      const fixedTitle = titleConfigForm.fixedTitle?.trim() || "";
      if (!fixedTitle) {
        ElMessage.error(t("publishConfig.fixedTitleRequired"));
        return;
      }
      const titleLimit = Number(currentPlatformConfig.value?.titleMaxLength || 0);
      if (titleLimit > 0 && Array.from(fixedTitle).length > titleLimit) {
        ElMessage.error(t("publishConfig.fixedTitleMaxLength", { count: titleLimit }));
        return;
      }
    }

    if (activeTemplateSlots.value.some((slot) => slot.template?.missing)) {
      ElMessage.error(t("publishConfig.templateUnavailable"));
      return;
    }

    for (let i = 0; i < allMatchRules.value.length; i++) {
      const r = allMatchRules.value[i];
      if (r.ratioMode === "range") {
        const minR = Number(r.aspectRatioMin);
        const maxR = Number(r.aspectRatioMax);
        if (!minR || !maxR || isNaN(minR) || isNaN(maxR) || minR <= 0 || maxR <= 0) {
          ElMessage.error(
            allMatchRules.value.length > 1
              ? `方案 ${i + 1} 为比例范围模式，请同时填写最小比例和最大比例`
              : "比例范围模式请同时填写最小比例和最大比例",
          );
          return;
        }
      }
    }

    const parsedTitleConfig = {
      mode: supportsFixedTitle.value ? titleConfigForm.mode : undefined,
      fixedTitle: isFixedTitleMode.value
        ? titleConfigForm.fixedTitle?.trim() || undefined
        : undefined,
    };

    let data = {
      name: form.name,
      taskType: form.taskType,
      platform: resolvedPlatform,
      description: form.description,
      isActive: form.isActive,
      // 抖店：绑定店铺（其他平台不传，服务端自动忽略）
      shopId: resolvedPlatform === "doudian" ? form.shopId : undefined,
      shopName: resolvedPlatform === "doudian" ? form.shopName || undefined : undefined,
      configData: {
        ...formattedConfigData,
        ...buildTitleTemplatesPayloadForSubmit(),
        titleConfig: parsedTitleConfig,
        templateBinding: buildTemplateBindingForSubmit(),
        ...buildImageSuitesPayloadForSubmit(),
        imageSpecConfig: getImageSpecConfigForSubmit(),
      },
    };

    // 执行任务类型特定的提交前钩子
    data = executeTaskTypeBeforeSubmit(form.taskType, data);

    if (form.id) {
      await updatePublishConfigApi(form.id, data);
      ElMessage.success(t("common.updateSuccess"));
    } else {
      await createPublishConfigApi(data);
      ElMessage.success(t("common.createSuccess"));
    }
    dialogVisible.value = false;
    temuTemplateInspectorVisible.value = false;
    getList();
  } catch (err: any) {
    console.error(err);
    const message = String(err?.message || "");
    if (message && !message.toLowerCase().includes("validation")) {
      ElMessage.error(err.message || t("common.operationFailed"));
    }
  } finally {
    submitLoading.value = false;
  }
};

const handleCopyId = async (id?: string | number) => {
  const text = String(id ?? '').trim()
  if (!text) return
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    ElMessage.success(`已复制 ID：${text}`)
  } catch {
    ElMessage.error('复制失败')
  }
}

const handleCopy = async (row: any) => {
  dialogTitle.value = t("publishConfig.copyConfig");
  form.id = undefined;
  form.name = t("publishConfig.copyName", { name: row.name });
  form.taskType = row.taskType || derivePublishTaskTypeByPlatform(row.platform);
  form.description = row.description;
  form.isActive = row.isActive;
  // 复制配置保留店铺绑定，店铺是配置的业务属性
  form.shopId = row.shopId || "";
  form.shopName = row.shopName || "";

  const configData = row.configData || {};
  titleConfigForm.mode =
    configData.titleConfig?.mode === "fixed" || configData.titleConfig?.fixedTitle ? "fixed" : "ai";
  titleConfigForm.fixedTitle = configData.titleConfig?.fixedTitle || "";
  initTitleTemplatesFromConfigData(configData);

  // 加载任务类型配置数据
  currentPlatformConfig.value = getTaskTypeConfig(form.taskType);
  platformConfigData.value = normalizePublishConfigData(
    form.taskType,
    formatTaskTypeConfigForEdit(form.taskType, configData),
  );
  // 加载厂家商品（复制回显）
  const copyVendorId = Number(platformConfigData.value?.vendorId);
  if (Number.isFinite(copyVendorId) && copyVendorId > 0) {
    loadVendorProducts(copyVendorId);
  }
  temuTemplateInspectorVisible.value = false;
  resetTemplateBindingState();
  hydrateImageSpecForm(configData.imageSpecConfig);
  await initImageSuitesFromConfigData(configData);
  dialogVisible.value = true;
};

const handleDelete = (row: any) => {
  if (!userStore.user?.isAdmin) {
    return ElMessage.warning(t("publishConfig.noPermissionDelete"));
  }
  ElMessageBox.confirm(t("publishConfig.deleteConfirm"), t("common.tip"), {
    confirmButtonText: t("common.confirm"),
    cancelButtonText: t("common.cancel"),
    type: "warning",
  }).then(async () => {
    try {
      deleteLoading.value = true;
      await deletePublishConfigApi(row.id);
      ElMessage.success(t("common.deleteSuccess"));
      await getList();
    } catch (err) {
      console.error(err);
    } finally {
      deleteLoading.value = false;
    }
  });
};

onMounted(() => {
  void refreshPublishTaskTypeOptions();
  getList();
  loadVendorOptions();
});
</script>

<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="publish-config-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="8" :lg="6">
                <el-form-item :label="t('publishConfig.keyword')">
                  <el-input
                    v-model="queryParams.keyword"
                    size="small"
                    clearable
                    :placeholder="t('publishConfig.searchConfigPlaceholder')"
                    @keyup.enter="handleSearch"
                    @clear="handleSearch"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--base" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item :label="t('publishConfig.taskType')">
                  <el-select
                    v-model="queryParams.taskType"
                    size="small"
                    clearable
                    filterable
                    :placeholder="t('publishConfig.allTypes')"
                    @change="handleSearch"
                  >
                    <el-option
                      v-for="item in taskTypeOptions"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item :label="t('common.status')">
                  <el-select
                    v-model="queryParams.isActive"
                    size="small"
                    clearable
                    :placeholder="t('publishConfig.allStatus')"
                    @change="handleSearch"
                  >
                    <el-option :label="t('publishConfig.enabled')" :value="true" />
                    <el-option :label="t('publishConfig.disabled')" :value="false" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <ListActionBar
              :loading="loading"
              :show-reset="true"
              :show-add="true"
              :add-disabled="loading || deleteLoading"
              :show-batch-delete="Boolean(userStore.user?.isAdmin)"
              :selected-count="selectedIds.length"
              :delete-loading="deleteLoading"
              :search-text="t('common.search')"
              :reset-text="t('common.reset')"
              :add-text="t('publishConfig.addConfig')"
              :batch-delete-text="t('common.batchDelete')"
              @search="handleSearch"
              @reset="resetQuery"
              @add="handleAdd"
              @batch-delete="handleBatchDelete"
            >
              <template #right>
                <ListSortDropdown
                  v-model="sortType"
                  :options="publishConfigSortOptions"
                  default-value="updateTime_DESC"
                  :placeholder="t('publishConfig.sortType')"
                  @change="(val) => handleSortTypeChange(String(val) as any)"
                />
              </template>
            </ListActionBar>
          </el-form>
        </div>
      </template>

      <template #table>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat"
        >
          <div class="list-page-table-panel__body">
            <div class="common-table">
              <vxe-grid
                v-bind="gridOptions"
                :data="tableData"
                :loading="loading"
                @checkbox-change="handleSelectionChange"
                @checkbox-all="handleSelectionChange"
                @sort-change="handleSortChange"
              >
                <!-- 配置名称 -->
                <template #nameSlot="{ row }">
                  <div class="publish-config-name-cell">
                    <div
                      class="publish-config-name-text cursor-pointer hover:text-[var(--el-color-primary)] font-medium"
                      @click="handleEdit(row)"
                    >
                      {{ row.name || '-' }}
                    </div>
                    <span
                      v-if="row?.id !== undefined && row?.id !== null && row?.id !== ''"
                      class="publish-config-id-text"
                      title="点击复制ID"
                      @click.stop="handleCopyId(row.id)"
                    >
                      #{{ row.id }}
                    </span>
                  </div>
                </template>

                <!-- 任务类型 -->
                <template #taskTypeSlot="{ row }">
                  <el-tag
                    size="small"
                    effect="plain"
                    class="font-medium"
                    :style="{
                      background: getPlatformBadgeStyle(row?.taskType || derivePublishTaskTypeByPlatform(row?.platform)).bg,
                      color: getPlatformBadgeStyle(row?.taskType || derivePublishTaskTypeByPlatform(row?.platform)).color,
                      borderColor: getPlatformBadgeStyle(row?.taskType || derivePublishTaskTypeByPlatform(row?.platform)).border,
                    }"
                  >
                    {{ getTaskTypeLabel(row?.taskType || derivePublishTaskTypeByPlatform(row?.platform), row?.platform) }}
                  </el-tag>
                </template>

                <!-- 关联厂家/商品 -->
                <template #vendorSlot="{ row }">
                  <template v-if="row?.configData?.vendorName || row?.configData?.vendorCode">
                    <div class="publish-config-vendor-name">{{ row.configData.vendorName || '未命名厂家' }}</div>
                    <div v-if="row?.configData?.vendorProductMappings?.length" class="publish-config-vendor-count">
                      {{ row.configData.vendorProductMappings.length }} 款商品
                    </div>
                  </template>
                  <span v-else class="publish-config-empty-text">-</span>
                </template>

                <!-- 关联主图模板 -->
                <template #templateSlot="{ row }">
                  <template v-if="getRowTemplateSummary(row).count > 0">
                    <el-tag size="small" type="warning" effect="light">
                      PSD #{{ getRowTemplateSummary(row).firstId.slice(0, 8) }}
                      <span v-if="getRowTemplateSummary(row).count > 1">
                        +{{ getRowTemplateSummary(row).count - 1 }}
                      </span>
                    </el-tag>
                  </template>
                  <span v-else class="publish-config-empty-text">-</span>
                </template>

                <!-- 图案规格 -->
                <template #imageSpecSlot="{ row }">
                  <el-tooltip
                    v-if="getRowImageSpecSummary(row)"
                    :disabled="getRowImageSpecSummary(row)!.extraCount === 0"
                    placement="top"
                    effect="light"
                    :show-after="150"
                  >
                    <template #content>
                      <div class="publish-config-spec-tooltip">
                        <div
                          v-for="(rule, rIdx) in getRowImageSpecSummary(row)!.rules"
                          :key="rIdx"
                          class="publish-config-spec-tooltip-item"
                        >
                          <span class="publish-config-spec-tooltip-idx">
                            {{ rule.label || `方案${rIdx + 1}` }}
                          </span>
                          <span>{{ rule.summaryText }}</span>
                        </div>
                      </div>
                    </template>
                    <div class="publish-config-spec-cell">
                      <div class="publish-config-spec-primary">
                        <span
                          class="publish-config-spec-ratio"
                          :class="{ 'is-unlimited': getRowImageSpecSummary(row)!.primary.isUnlimited }"
                        >
                          {{ getRowImageSpecSummary(row)!.primary.ratioText }}
                        </span>
                        <span v-if="getRowImageSpecSummary(row)!.primary.toleranceText" class="publish-config-spec-tol">
                          {{ getRowImageSpecSummary(row)!.primary.toleranceText }}
                        </span>
                        <span v-if="getRowImageSpecSummary(row)!.primary.ratioLabel" class="publish-config-spec-label">
                          {{ getRowImageSpecSummary(row)!.primary.ratioLabel }}
                        </span>
                        <span v-if="getRowImageSpecSummary(row)!.extraCount > 0" class="publish-config-spec-extra">
                          +{{ getRowImageSpecSummary(row)!.extraCount }}
                        </span>
                      </div>
                      <div class="publish-config-spec-meta">
                        <span
                          class="publish-config-spec-crop"
                          :class="{ 'is-non-croppable': getRowImageSpecSummary(row)!.primary.cropMode === 'non_croppable_only' }"
                        >
                          {{ getRowImageSpecSummary(row)!.primary.cropText }}
                        </span>
                        <template v-if="getRowImageSpecSummary(row)!.primary.cutoutText">
                          <span class="publish-config-spec-dot">·</span>
                          <span
                            class="publish-config-spec-cutout"
                            :class="{
                              'is-required': getRowImageSpecSummary(row)!.primary.cutoutMode === 'required',
                              'is-forbidden': getRowImageSpecSummary(row)!.primary.cutoutMode === 'forbidden',
                            }"
                          >
                            {{ getRowImageSpecSummary(row)!.primary.cutoutText }}
                          </span>
                        </template>
                        <template v-if="getRowImageSpecSummary(row)!.primary.resText">
                          <span class="publish-config-spec-dot">·</span>
                          <span>{{ getRowImageSpecSummary(row)!.primary.resText }}</span>
                        </template>
                      </div>
                    </div>
                  </el-tooltip>
                  <span v-else class="publish-config-empty-text">-</span>
                </template>

                <!-- 状态 -->
                <template #statusSlot="{ row }">
                  <el-switch
                    :model-value="isPublishConfigActive(row)"
                    size="small"
                    inline-prompt
                    active-text="启"
                    inactive-text="停"
                    @change="handleToggleActive(row)"
                  />
                </template>

                <!-- 创建人 -->
                <template #uploaderSlot="{ row }">
                  <span class="publish-config-uploader-name">
                    {{ row?.uploader?.account || row?.uploader?.name || row?.creator || row?.userId || '-' }}
                  </span>
                </template>

                <!-- 更新时间 -->
                <template #timeSlot="{ row }">
                  <span class="publish-config-time-text">
                    {{ formatTime(row.updateTime, 'yyyy-MM-dd HH:mm') }}
                  </span>
                </template>

                <template #action="{ row }">
                  <el-dropdown :persistent="false" class="operation-dropdown" placement="bottom-end">
                    <el-button type="primary" link size="small" class="operation-trigger-button"
                      >{{ t('common.operation') }}</el-button
                    >
                    <template #dropdown>
                      <el-dropdown-menu class="operation-menu-compact">
                        <el-dropdown-item @click="handleEdit(row)">{{ t('common.edit') }}</el-dropdown-item>
                        <el-dropdown-item @click="handleCopy(row)">{{ t('common.copy') }}</el-dropdown-item>
                        <el-dropdown-item @click="handleCopyId(row.id)">复制ID</el-dropdown-item>
                        <template v-if="userStore.user?.isAdmin">
                          <el-dropdown-item
                            divided
                            @click="handleDelete(row)"
                            class="operation-menu-item--danger"
                            >{{ t('common.delete') }}</el-dropdown-item
                          >
                        </template>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </template>
              </vxe-grid>
            </div>
          </div>
        </div>
      </template>

      <template #pagination>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel__pagination list-page-table-panel__pagination--flat"
        >
          <pagination
            v-model:page="queryParams.page"
            v-model:limit="queryParams.pageSize"
            :total="total"
            @pagination="handlePagination"
          />
        </div>
      </template>
    </ListPageLayout>

    <el-dialog
      :title="dialogTitle"
      v-model="dialogVisible"
      :fullscreen="true"
      class="publish-config-dialog"
    >
      <div class="publish-config-dialog__body">
        <div class="publish-config-form-shell">
          <el-form
            :model="form"
            :rules="rules"
            ref="formRef"
            label-width="104px"
            class="publish-config-form"
          >
            <section class="publish-config-panel publish-config-panel--basic">
              <div class="publish-config-panel__header">
                <div>
                  <div class="publish-config-panel__title">{{ t('publishConfig.basicInfo') }}</div>
                  <div class="publish-config-panel__desc">{{ t('publishConfig.basicInfoDesc') }}</div>
                </div>
                <button
                  v-if="form.id !== undefined && form.id !== null && form.id !== ''"
                  type="button"
                  class="publish-config-dialog-id"
                  title="点击复制ID"
                  @click="handleCopyId(form.id)"
                >
                  ID: {{ form.id }} · 复制
                </button>
              </div>
              <el-row :gutter="10" class="publish-config-basic-row">
                <el-col :span="10" class="publish-config-basic-col">
                  <el-form-item :label="t('publishConfig.configName')" prop="name">
                    <el-input
                      v-model="form.name"
                      :placeholder="t('publishConfig.configNamePlaceholder')"
                    />
                  </el-form-item>
                </el-col>
                <el-col :span="8" class="publish-config-basic-col">
                  <el-form-item :label="t('publishConfig.taskType')" prop="taskType">
                    <el-select
                      v-model="form.taskType"
                      :placeholder="t('publishConfig.selectTaskType')"
                    >
                      <el-option
                        v-for="item in taskTypeOptions"
                        :key="item.value"
                        :label="item.label"
                        :value="item.value"
                      />
                    </el-select>
                  </el-form-item>
                </el-col>
                <el-col
                  v-if="isDoudianPublishConfig"
                  :span="8"
                  class="publish-config-basic-col"
                >
                  <el-form-item label="绑定店铺" prop="shopId">
                    <el-select
                      v-model="form.shopId"
                      filterable
                      clearable
                      :loading="shopLoading"
                      no-data-text="还没有店铺，请先到「店铺管理」创建店铺并绑定执行环境"
                      placeholder="选择该配置要发往的店铺"
                      style="width: 100%"
                      @change="handleShopChange"
                    >
                      <el-option
                        v-for="item in shopOptions"
                        :key="item.shopId"
                        :label="formatShopOptionLabel(item)"
                        :value="item.shopId"
                      />
                    </el-select>
                    <div style="font-size: 12px; color: #909399; line-height: 1.4; margin-top: 4px">
                      一个配置只能绑定一个店铺。具体在哪些浏览器环境执行，由「店铺管理」里该店铺绑定的执行环境决定，这里不需要重复配置。
                    </div>
                  </el-form-item>
                </el-col>
                <el-col :span="6" class="publish-config-basic-col publish-config-basic-col--switch">
                  <el-form-item :label="t('publishConfig.enabledStatus')" prop="isActive">
                    <div class="publish-config-switch">
                      <el-switch v-model="form.isActive" />
                      <span class="publish-config-switch__text">{{
                        form.isActive ? t('publishConfig.enabling') : t('publishConfig.disabledStatus')
                      }}</span>
                    </div>
                  </el-form-item>
                </el-col>
                <el-col :span="24" class="publish-config-basic-col publish-config-basic-col--full">
                  <el-form-item
                    :label="t('common.description')"
                    prop="description"
                    class="publish-config-form-item--stacked"
                  >
                    <el-input
                      v-model="form.description"
                      type="textarea"
                      :autosize="{ minRows: 2, maxRows: 4 }"
                      :placeholder="t('publishConfig.descriptionPlaceholder')"
                    />
                  </el-form-item>
                </el-col>
              </el-row>
            </section>

            <section class="publish-config-panel publish-config-panel--template">
              <div class="publish-config-panel__header">
                <div class="image-suite-header-title">
                  <div class="publish-config-panel__title">整体图片方案</div>
                  <span
                    v-if="imageSuites.length > 1"
                    class="image-suite-count-pill"
                    :class="{
                      'is-fixed': imageSuiteMode === 'fixed',
                      'is-warning': imageSuiteMode !== 'fixed' && enabledImageSuiteCount === 0,
                    }"
                  >
                    {{
                      imageSuiteMode === 'fixed'
                        ? `固定使用：#${String(Math.max(0, activeImageSuiteIndex) + 1).padStart(2, '0')} ${activeImageSuite?.name || ''}`
                        : imageSuiteMode === 'ai'
                          ? enabledImageSuiteCount === 0
                            ? '0 套开启 · 无法 AI 决策'
                            : `AI 智能决策 · 已开启 ${enabledImageSuiteCount} / ${imageSuites.length}`
                          : enabledImageSuiteCount === 0
                            ? '0 套开启 · 无法随机'
                            : `已开启 ${enabledImageSuiteCount} / ${imageSuites.length}`
                    }}
                  </span>
                </div>
                <div class="image-suite-header-actions">
                  <el-select
                    v-if="imageSuites.length > 1"
                    v-model="imageSuiteMode"
                    size="small"
                    class="image-suite-mode-select"
                  >
                    <el-option label="固定使用当前方案" value="fixed" />
                    <el-option label="随机抽取方案" value="random" />
                    <el-option label="AI 智能决策（看图选方案）" value="ai" />
                  </el-select>
                  <el-select
                    v-model="imageOrderMode"
                    size="small"
                    class="image-suite-mode-select"
                  >
                    <el-option label="固定套图顺序" value="fixed" />
                    <el-option label="随机套图顺序" value="random" />
                  </el-select>
                  <el-button size="small" type="primary" plain @click="addImageSuite(false)">
                    + 新增方案
                  </el-button>
                  <el-button
                    v-if="imageSuites.length <= 1 && currentTemplateBindingId"
                    size="small"
                    plain
                    @click="addImageSuite(true)"
                  >
                    复制当前
                  </el-button>
                </div>
              </div>
              <div
                class="image-suite-workspace"
                :class="{ 'is-multi': imageSuites.length > 1 }"
              >
                <aside v-if="imageSuites.length > 1" class="image-suite-rail">
                  <div v-if="imageSuiteMode !== 'fixed'" class="image-suite-rail__toolbar">
                    <div class="image-suite-filter-group">
                      <button
                        type="button"
                        class="image-suite-filter-btn"
                        :class="{ 'is-active': imageSuiteFilter === 'all' }"
                        @click="imageSuiteFilter = 'all'"
                      >
                        全部 {{ imageSuites.length }}
                      </button>
                      <button
                        type="button"
                        class="image-suite-filter-btn"
                        :class="{ 'is-active': imageSuiteFilter === 'enabled' }"
                        @click="imageSuiteFilter = 'enabled'"
                      >
                        已开 {{ enabledImageSuiteCount }}
                      </button>
                      <button
                        type="button"
                        class="image-suite-filter-btn"
                        :class="{ 'is-active': imageSuiteFilter === 'disabled' }"
                        @click="imageSuiteFilter = 'disabled'"
                      >
                        已关 {{ disabledImageSuiteCount }}
                      </button>
                    </div>
                  </div>
                  <div class="image-suite-list">
                    <div
                      v-for="{ suite, index } in filteredImageSuites"
                      :key="suite.id"
                      class="image-suite-item"
                      :class="{
                        'is-active': suite.id === activeImageSuiteId,
                        'is-fixed-selected': imageSuiteMode === 'fixed' && suite.id === activeImageSuiteId,
                        'is-disabled': imageSuiteMode !== 'fixed' && suite.enabled === false,
                      }"
                      @click="switchImageSuite(suite.id)"
                    >
                      <span
                        v-if="imageSuiteMode === 'fixed'"
                        class="image-suite-item__radio"
                        :class="{ 'is-checked': suite.id === activeImageSuiteId }"
                      />
                      <span class="image-suite-item__index">{{ String(index + 1).padStart(2, '0') }}</span>
                      <div class="image-suite-item__content">
                        <div class="image-suite-item__name">{{ suite.name }}</div>
                        <div class="image-suite-item__meta">{{ getSuiteBriefMeta(suite) }}</div>
                      </div>
                      <span
                        v-if="imageSuiteMode === 'fixed' && suite.id === activeImageSuiteId"
                        class="image-suite-item__fixed-badge"
                      >
                        使用中
                      </span>
                      <div
                        v-else-if="imageSuiteMode !== 'fixed'"
                        class="image-suite-item__switch"
                        @click.stop
                      >
                        <el-switch
                          v-model="suite.enabled"
                          size="small"
                        />
                      </div>
                    </div>
                    <div v-if="filteredImageSuites.length === 0" class="image-suite-list__empty">
                      暂无符合条件的方案
                    </div>
                  </div>
                </aside>
                <div class="image-suite-detail">
                  <div
                    v-if="imageSuites.length > 1 && activeImageSuite"
                    class="image-suite-detail__bar"
                  >
                    <div class="image-suite-detail__bar-left">
                      <span class="image-suite-detail__index">
                        #{{ String(activeImageSuiteIndex + 1).padStart(2, '0') }}
                      </span>
                      <el-input
                        v-model="activeImageSuite.name"
                        size="small"
                        class="image-suite-name-input"
                        placeholder="方案名称"
                      />
                      <el-input
                        v-if="imageSuiteMode === 'ai'"
                        v-model="activeImageSuite.aiMatchHint"
                        size="small"
                        clearable
                        style="max-width: 320px"
                        placeholder="AI 匹配说明（选填，如：暗黑电竞/治愈温馨/送礼喜庆）"
                      />
                    </div>
                    <div class="image-suite-detail__bar-right">
                      <span
                        v-if="imageSuiteMode === 'fixed'"
                        class="image-suite-fixed-pill"
                      >
                        <span class="image-suite-fixed-pill__dot" />
                        当前使用方案
                      </span>
                      <div v-else class="image-suite-toggle">
                        <el-switch
                          v-model="activeImageSuite.enabled"
                          size="small"
                        />
                        <span
                          class="image-suite-toggle__label"
                          :class="{ 'is-off': activeImageSuite.enabled === false }"
                        >
                          {{ activeImageSuite.enabled === false ? '已关闭' : '已开启' }}
                        </span>
                      </div>
                      <div class="image-suite-step-group">
                        <el-button
                          size="small"
                          plain
                          :disabled="activeImageSuiteIndex <= 0"
                          title="上一套"
                          @click="stepImageSuite(-1)"
                        >
                          ‹
                        </el-button>
                        <el-button
                          size="small"
                          plain
                          :disabled="activeImageSuiteIndex < 0 || activeImageSuiteIndex >= imageSuites.length - 1"
                          title="下一套"
                          @click="stepImageSuite(1)"
                        >
                          ›
                        </el-button>
                      </div>
                      <el-button size="small" plain @click="addImageSuite(true)">
                        复制
                      </el-button>
                      <el-button
                        size="small"
                        text
                        type="danger"
                        @click="removeImageSuite(activeImageSuite.id)"
                      >
                        删除
                      </el-button>
                    </div>
                  </div>
              <el-form-item
                :label="t('publishConfig.psdTemplate')"
                class="publish-config-form-item--stacked"
              >
                <div class="publish-config-template-binding">
                  <div v-if="activeTemplateSlots.length > 0" class="template-slot-list">
                    <div
                      v-for="(slot, slotIndex) in activeTemplateSlots"
                      :key="slot.id"
                      class="template-slot-card"
                    >
                      <div class="template-slot-card__header">
                        <div class="template-slot-card__title">
                          <span class="template-slot-badge">#{{ slotIndex + 1 }}</span>
                          <span class="publish-config-template-option__name">
                            {{ slot.template?.name || t('publishConfig.unnamedTemplate') }}
                          </span>
                          <el-tag
                            v-if="slot.template?.missing"
                            size="small"
                            type="danger"
                            effect="plain"
                          >
                            {{ t('publishConfig.unavailable') }}
                          </el-tag>
                          <el-tag v-else size="small" type="success" effect="plain">
                            {{ t('publishConfig.selected') }}
                          </el-tag>
                        </div>
                        <div class="template-slot-card__actions">
                          <el-button
                            v-if="activeTemplateSlots.length > 1"
                            size="small"
                            plain
                            :disabled="slotIndex === 0"
                            title="上移"
                            @click="moveTemplateSlot(slotIndex, -1)"
                          >
                            ↑
                          </el-button>
                          <el-button
                            v-if="activeTemplateSlots.length > 1"
                            size="small"
                            plain
                            :disabled="slotIndex === activeTemplateSlots.length - 1"
                            title="下移"
                            @click="moveTemplateSlot(slotIndex, 1)"
                          >
                            ↓
                          </el-button>
                          <el-button
                            size="small"
                            type="primary"
                            plain
                            :loading="slot.hydrating"
                            @click="openTemplateBindingDialog(slot.id)"
                          >
                            {{ t('publishConfig.replaceTemplate') }}
                          </el-button>
                          <el-button
                            size="small"
                            :disabled="slot.hydrating"
                            @click="removeTemplateSlot(slot.id)"
                          >
                            {{ activeTemplateSlots.length > 1 ? '移除' : t('common.clear') }}
                          </el-button>
                        </div>
                      </div>

                      <div class="publish-config-template-option">
                        <div class="publish-config-template-option__preview">
                          <el-image
                            v-if="getPrimaryThumbnail(slot.template?.thumbnails || slot.template?.thumbnail)"
                            :src="getPrimaryThumbnail(slot.template?.thumbnails || slot.template?.thumbnail)"
                            :preview-src-list="normalizeThumbnailList(slot.template?.thumbnails || slot.template?.thumbnail)"
                            :initial-index="0"
                            preview-teleported
                            hide-on-click-modal
                            fit="cover"
                            class="publish-config-template-option__image"
                          />
                          <div v-else class="publish-config-template-option__preview-placeholder">
                            {{ t('publishConfig.noImage') }}
                          </div>
                        </div>
                        <div class="publish-config-template-option__main">
                          <div class="publish-config-template-option__id">
                            {{ t('publishConfig.templateIdLabel', { id: slot.template?.id }) }}
                          </div>
                          <div
                            v-if="slot.template?.createTime"
                            class="publish-config-template-option__meta"
                          >
                            {{ t('publishConfig.uploadTime', {
                              time: formatTime(slot.template.createTime, "yyyy-MM-dd HH:mm")
                            }) }}
                          </div>
                          <div
                            v-if="slot.template?.description"
                            class="publish-config-template-option__desc"
                          >
                            {{ slot.template.description }}
                          </div>
                        </div>
                      </div>

                      <div class="template-slot-card__body">
                        <div class="template-config-minimal">
                          <el-select
                            v-model="slot.presetIds"
                            multiple
                            filterable
                            clearable
                            collapse-tags
                            collapse-tags-tooltip
                            :max-collapse-tags="3"
                            class="template-config-minimal__select"
                            :placeholder="
                              getSlotPresets(slot).length
                                ? '选择预定义方案（单选固定 / 多选随机 / 不选则用下方 JSON）'
                                : '当前模板暂无预定义方案，直接在下方填写 JSON'
                            "
                            @change="(val: string[]) => handleSlotPresetChange(slot, val)"
                          >
                            <el-option
                              v-if="getSlotPresets(slot).length > 1"
                              :label="
                                isAllSlotPresetsSelected(slot)
                                  ? '取消全选'
                                  : `全选全部 ${getSlotPresets(slot).length} 个方案（随机）`
                              "
                              :value="TEMPLATE_PRESET_RANDOM_VALUE"
                            />
                            <el-option
                              v-for="variant in getSlotPresets(slot)"
                              :key="variant.variantId"
                              :label="variant.name || '未命名方案'"
                              :value="String(variant.variantId)"
                            />
                          </el-select>
                          <div
                            v-if="getSlotLayerPreviewTiles(slot).length"
                            class="slot-layer-preview"
                          >
                            <div
                              v-for="(tile, tIdx) in getSlotLayerPreviewTiles(slot)"
                              :key="tile.key"
                              class="slot-layer-preview__card"
                              @click="openSlotPreviewLightbox(slot, tIdx)"
                            >
                              <img
                                v-if="tile.baseUrl"
                                :src="tile.baseUrl"
                                class="slot-layer-preview__base"
                                loading="lazy"
                              />
                              <img
                                v-for="(ov, oIdx) in tile.overlays"
                                :key="oIdx"
                                :src="ov.url"
                                class="slot-layer-preview__overlay"
                                :style="ov.style"
                                loading="lazy"
                              />
                              <span
                                class="slot-layer-preview__badge"
                                :class="`is-${tile.kind}`"
                              >
                                {{ tile.label }}
                              </span>
                            </div>
                          </div>
                          <el-input
                            v-if="slot.presetIds.length <= 1"
                            v-model="slot.configText"
                            type="textarea"
                            class="template-config-minimal__textarea"
                            :autosize="{ minRows: 3, maxRows: 10 }"
                            :placeholder="t('publishConfig.psdConfigPlaceholder')"
                            @input="handleSlotConfigTextInput(slot)"
                          />
                        </div>

                        <div v-if="platformPsdImageIndexesField" class="template-slot-indexes">
                          <div class="template-slot-indexes__label">
                            {{ platformPsdImageIndexesField.label }}
                          </div>
                          <PsdImageIndexesEditor
                            v-model="slot.psdImageIndexes"
                            :placeholder="platformPsdImageIndexesField.placeholder"
                            :tooltip="platformPsdImageIndexesField.tooltip"
                          />
                        </div>
                      </div>
                    </div>

                    <div class="template-slot-footer">
                      <el-button
                        size="small"
                        type="primary"
                        plain
                        :loading="templateBindingHydrating"
                        @click="openTemplateBindingDialog('__append__')"
                      >
                        + 添加 PSD 模板
                      </el-button>
                      <span v-if="mergedOutputSummary" class="template-slot-summary">
                        最终出图顺序：{{ mergedOutputSummary }}
                      </span>
                    </div>
                  </div>

                  <div v-else class="publish-config-template-binding__empty">
                    <div class="publish-config-template-binding__empty-text">
                      {{ t('publishConfig.noTemplateBound') }}
                    </div>
                    <el-button
                      type="primary"
                      :loading="templateBindingHydrating"
                      @click="openTemplateBindingDialog('__append__')"
                    >
                      {{ t('publishConfig.selectTemplate') }}
                    </el-button>
                  </div>
                </div>
              </el-form-item>
              <el-form-item
                v-if="platformAppendImageUrlsField"
                :label="platformAppendImageUrlsField.label"
                :required="platformAppendImageUrlsField.required"
                class="publish-config-form-item--stacked"
              >
                <div>
                  <div class="publish-config-url-list">
                    <div
                      v-for="(_, index) in Array.isArray(platformConfigData.appendImageUrls)
                        ? platformConfigData.appendImageUrls
                        : []"
                      :key="`suite-appendImageUrls-${index}`"
                      class="publish-config-url-list__item"
                    >
                      <div class="publish-config-url-list__input-wrap">
                        <el-input
                          v-model="platformConfigData.appendImageUrls[index]"
                          type="textarea"
                          :rows="3"
                          :placeholder="platformAppendImageUrlsField.placeholder"
                        />
                        <div
                          v-if="getUrlListItemError('appendImageUrls', Number(index))"
                          class="publish-config-field-error"
                        >
                          {{ getUrlListItemError('appendImageUrls', Number(index)) }}
                        </div>
                      </div>
                      <div
                        v-if="splitUrlCandidates(String(platformConfigData.appendImageUrls[index] || '')).length > 1"
                        class="publish-config-url-list__random-tag"
                      >
                        随机 {{ splitUrlCandidates(String(platformConfigData.appendImageUrls[index] || '')).length }} 选 1
                      </div>
                      <div class="publish-config-url-list__candidates">
                        <div
                          v-for="(url, ci) in splitUrlCandidates(String(platformConfigData.appendImageUrls[index] || ''))"
                          :key="ci"
                          class="publish-config-url-list__candidate"
                        >
                          <img
                            :src="url"
                            class="publish-config-url-list__candidate-img"
                            @error="onImagePreviewError($event, 'appendImageUrls', Number(index))"
                          />
                          <span
                            class="publish-config-url-list__candidate-remove"
                            @click="removeUrlCandidate('appendImageUrls', Number(index), ci)"
                          >×</span>
                        </div>
                      </div>
                      <el-button
                        text
                        type="danger"
                        @click="removeUrlListItem('appendImageUrls', Number(index))"
                      >
                        {{ t('common.delete') }}
                      </el-button>
                    </div>
                  </div>
                  <el-button
                    text
                    type="primary"
                    :icon="Plus"
                    :disabled="isAppendImageLimitReached('appendImageUrls')"
                    @click="addUrlListItem('appendImageUrls')"
                  >
                    {{ platformAppendImageUrlsField.buttonText || '添加附加图片' }}
                    <span
                      v-if="isAppendImageLimitReached('appendImageUrls')"
                      class="ml-1 text-xs opacity-75"
                    >
                      (已达上限 {{ getAppendImageMaxLimit('appendImageUrls') }} 张)
                    </span>
                  </el-button>
                  <div v-if="platformAppendImageUrlsField.tooltip" class="publish-config-field-tip">
                    {{ platformAppendImageUrlsField.tooltip }}
                  </div>
                </div>
              </el-form-item>
                </div>
              </div>
            </section>

            <el-dialog
              v-model="slotPreviewLightboxVisible"
              :title="slotPreviewLightboxTiles[slotPreviewLightboxIndex] ? `${slotPreviewLightboxTitle} · ${slotPreviewLightboxTiles[slotPreviewLightboxIndex].label}` : slotPreviewLightboxTitle"
              width="560px"
              append-to-body
              destroy-on-close
            >
              <div
                v-if="slotPreviewLightboxTiles[slotPreviewLightboxIndex]"
                class="slot-layer-lightbox"
              >
                <div class="slot-layer-lightbox__stage">
                  <img
                    v-if="slotPreviewLightboxTiles[slotPreviewLightboxIndex].baseUrl"
                    :src="slotPreviewLightboxTiles[slotPreviewLightboxIndex].baseUrl"
                    class="slot-layer-preview__base"
                  />
                  <img
                    v-for="(ov, oIdx) in slotPreviewLightboxTiles[slotPreviewLightboxIndex].overlays"
                    :key="oIdx"
                    :src="ov.url"
                    class="slot-layer-preview__overlay"
                    :style="ov.style"
                  />
                </div>
                <div v-if="slotPreviewLightboxTiles.length > 1" class="slot-layer-lightbox__nav">
                  <el-button
                    size="small"
                    plain
                    :disabled="slotPreviewLightboxIndex <= 0"
                    @click="slotPreviewLightboxIndex -= 1"
                  >
                    上一张
                  </el-button>
                  <span class="slot-layer-lightbox__pager">
                    {{ slotPreviewLightboxIndex + 1 }} / {{ slotPreviewLightboxTiles.length }}
                  </span>
                  <el-button
                    size="small"
                    plain
                    :disabled="slotPreviewLightboxIndex >= slotPreviewLightboxTiles.length - 1"
                    @click="slotPreviewLightboxIndex += 1"
                  >
                    下一张
                  </el-button>
                </div>
              </div>
            </el-dialog>

            <!-- 图案与素材规格配置 -->
            <section class="publish-config-panel publish-config-panel--spec">
              <div class="publish-config-panel__header">
                <div>
                  <div class="publish-config-panel__title">图案与素材规格配置</div>
                  <div class="publish-config-panel__desc">
                    {{
                      allMatchRules.length > 1
                        ? `已配置 ${allMatchRules.length} 套匹配方案，素材命中任意一套即算匹配`
                        : "设定商品所需的印花宽高比及分辨率要求，用于智能选图及套图匹配"
                    }}
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <el-button size="small" type="primary" plain @click="addExtraMatchRule">
                    + 添加匹配方案
                  </el-button>
                  <el-button
                    v-if="hasConfiguredImageSpec"
                    link
                    type="info"
                    size="small"
                    @click="resetImageSpecForm"
                  >
                    清空规格
                  </el-button>
                </div>
              </div>

              <div class="publish-config-spec-form">
                <div
                  v-for="(rule, rIdx) in allMatchRules"
                  :key="rIdx"
                  :class="
                    allMatchRules.length > 1
                      ? 'mb-3 p-3.5 pb-0.5 rounded-md border border-[var(--el-border-color-lighter)] bg-[var(--el-fill-color-blank)]'
                      : ''
                  "
                >
                  <div
                    v-if="allMatchRules.length > 1"
                    class="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-[var(--el-border-color-lighter)]"
                  >
                    <div class="flex items-center gap-2 flex-1 min-w-0">
                      <el-tag size="small" :type="rIdx === 0 ? 'primary' : 'info'" effect="plain">
                        方案 {{ rIdx + 1 }}
                      </el-tag>
                      <el-input
                        v-model="rule.label"
                        size="small"
                        placeholder="方案备注（选填，如：可裁剪宽松比例）"
                        style="max-width: 280px;"
                        clearable
                      />
                    </div>
                    <el-button size="small" link type="danger" @click="removeMatchRule(rIdx)">
                      删除
                    </el-button>
                  </div>

                  <el-row :gutter="20">
                    <el-col :xs="24" :sm="12" :md="12">
                      <el-form-item label="尺寸/比例模式">
                        <el-radio-group v-model="rule.ratioMode">
                          <el-radio-button value="fixed">固定比例</el-radio-button>
                          <el-radio-button value="range">比例范围</el-radio-button>
                          <el-radio-button value="unlimited">不限制尺寸/比例</el-radio-button>
                        </el-radio-group>
                      </el-form-item>
                    </el-col>

                    <el-col :xs="24" :sm="12" :md="12">
                      <el-form-item label="抠图要求">
                        <el-radio-group v-model="rule.cutoutMode">
                          <el-radio-button value="any">不限</el-radio-button>
                          <el-radio-button value="required">仅限抠图</el-radio-button>
                          <el-radio-button value="forbidden">仅限非抠图</el-radio-button>
                        </el-radio-group>
                      </el-form-item>
                    </el-col>
                  </el-row>

                  <el-row :gutter="20">
                    <el-col :span="24">
                      <el-form-item label="裁剪策略">
                        <el-radio-group v-model="rule.cropMode">
                          <el-radio-button value="any_no_crop">不限</el-radio-button>
                          <el-radio-button value="croppable_only">仅限可裁剪</el-radio-button>
                          <el-radio-button value="non_croppable_only">仅限不可裁剪</el-radio-button>
                        </el-radio-group>
                      </el-form-item>
                    </el-col>
                  </el-row>

                  <el-row v-if="rule.ratioMode !== 'unlimited'" :gutter="20">
                    <el-col :xs="24" :sm="12" :md="12">
                      <el-form-item v-if="rule.ratioMode === 'fixed'" label="目标宽高比">
                        <el-input-number
                          v-model="rule.aspectRatio"
                          :controls="false"
                          :precision="4"
                          :step="0.01"
                          :min="0.05"
                          :max="20"
                          placeholder="如 0.75 或 2.13 (选填)"
                          style="width: 100%;"
                        />
                        <div class="publish-config-spec-presets">
                          <span class="publish-config-spec-preset-label">快捷：</span>
                          <button
                            v-for="item in commonRatioPresets"
                            :key="item.label"
                            type="button"
                            class="publish-config-spec-preset-btn"
                            :class="{ 'is-active': isRatioPresetActiveFor(rule, item.value) }"
                            @click="applyRatioPresetFor(rule, item)"
                          >
                            {{ item.label }}
                          </button>
                        </div>
                      </el-form-item>
                      <el-form-item v-else label="比例范围">
                        <div class="publish-config-res-row">
                          <el-input-number
                            v-model="rule.aspectRatioMin"
                            :controls="false"
                            :precision="4"
                            :step="0.05"
                            :min="0.05"
                            :max="20"
                            placeholder="最小比例（如 1.6）"
                            style="width: 100%;"
                          />
                          <span class="publish-config-res-x">~</span>
                          <el-input-number
                            v-model="rule.aspectRatioMax"
                            :controls="false"
                            :precision="4"
                            :step="0.05"
                            :min="0.05"
                            :max="20"
                            placeholder="最大比例（如 2.2）"
                            style="width: 100%;"
                          />
                        </div>
                      </el-form-item>
                    </el-col>

                    <el-col :xs="24" :sm="12" :md="12">
                      <el-form-item label="容差比例">
                        <el-select
                          v-model="rule.aspectRatioTolerance"
                          :placeholder="rule.ratioMode === 'range' ? '默认 0% (严格范围)' : '默认 ±8%'"
                          style="width: 100%;"
                          clearable
                        >
                          <el-option
                            v-for="opt in ratioToleranceOptions"
                            :key="opt.value"
                            :value="opt.value"
                            :label="opt.label"
                          />
                        </el-select>
                        <div v-if="getEffectiveRatioPreview(rule)" class="publish-config-form-tip">
                          {{
                            getEffectiveRatioPreview(rule)!.tolPct > 0
                              ? `实际匹配：${getEffectiveRatioPreview(rule)!.min} ~ ${getEffectiveRatioPreview(rule)!.max}（含 ±${getEffectiveRatioPreview(rule)!.tolPct}% 容差）`
                              : `严格匹配：${getEffectiveRatioPreview(rule)!.min} ~ ${getEffectiveRatioPreview(rule)!.max}`
                          }}
                        </div>
                      </el-form-item>
                    </el-col>
                  </el-row>

                  <el-row v-if="allMatchRules.length > 1" :gutter="20">
                    <el-col :xs="24" :sm="12" :md="12">
                      <el-form-item label="规格说明">
                        <el-input
                          v-model="rule.aspectRatioLabel"
                          placeholder="如：横版笔袋 / 3:4 竖版"
                        />
                        <div class="publish-config-form-tip">选填，便于素材库中按规格归类与快速识别</div>
                      </el-form-item>
                    </el-col>
                  </el-row>
                </div>

                <el-row
                  :gutter="20"
                  :class="allMatchRules.length > 1 ? 'pt-2 border-t border-[var(--el-border-color-lighter)]' : ''"
                >
                  <el-col :xs="24" :sm="12" :md="12">
                    <el-form-item :label="allMatchRules.length > 1 ? '全局最小分辨率' : '最小分辨率'">
                      <div class="publish-config-res-wrapper">
                        <div class="publish-config-res-row">
                          <el-input-number
                            v-model="imageSpecForm.minWidth"
                            :controls="false"
                            :step="100"
                            :min="0"
                            :max="20000"
                            placeholder="宽 (px)"
                            style="width: 100%;"
                          />
                          <span class="publish-config-res-x">×</span>
                          <el-input-number
                            v-model="imageSpecForm.minHeight"
                            :controls="false"
                            :step="100"
                            :min="0"
                            :max="20000"
                            placeholder="高 (px)"
                            style="width: 100%;"
                          />
                        </div>
                        <div v-if="resolutionRatioHint" class="publish-config-res-hint">
                          <span>换算比值：{{ resolutionRatioHint }}:1</span>
                          <el-button
                            v-if="imageSpecForm.ratioMode === 'fixed'"
                            link
                            type="primary"
                            size="small"
                            style="font-size: 12px; padding: 0; margin-left: 6px;"
                            @click="applyRatioFromResolution"
                          >
                            填入目标比值
                          </el-button>
                        </div>
                      </div>
                    </el-form-item>
                  </el-col>

                  <el-col v-if="allMatchRules.length === 1" :xs="24" :sm="12" :md="12">
                    <el-form-item label="规格说明">
                      <el-input
                        v-model="imageSpecForm.aspectRatioLabel"
                        placeholder="如：横版笔袋 / 3:4 竖版"
                      />
                      <div class="publish-config-form-tip">选填，便于素材库中按规格归类与快速识别</div>
                    </el-form-item>
                  </el-col>
                </el-row>
              </div>
            </section>

            <div class="publish-config-workspace">
              <section class="publish-config-panel publish-config-panel--platform">
                <div class="publish-config-panel__header">
                  <div>
                    <div class="publish-config-panel__title">{{ t('publishConfig.taskTypeConfig') }}</div>
                    <div class="publish-config-panel__desc">{{ t('publishConfig.taskTypeConfigDesc') }}</div>
                  </div>
                  <el-tag v-if="currentPlatformConfig" type="info" effect="plain" round>
                    {{ currentPlatformConfig.label }}
                  </el-tag>
                </div>

                <template v-if="currentPlatformConfig && form.taskType">
                  <div
                    v-if="platformImageLimitTip"
                    class="publish-config-field-note publish-config-platform__notice"
                  >
                    {{ platformImageLimitTip }}
                  </div>

                  <el-row
                    v-if="currentPlatformConfig.fields.length > 0"
                    :gutter="10"
                    class="publish-config-fields-row"
                  >
                    <el-col
                      v-for="field in visiblePlatformFields"
                      :key="field.key"
                      :span="field.span || 24"
                      :class="[
                        'publish-config-field-col',
                        { 'publish-config-field-col--full': (field.span || 24) >= 24 },
                      ]"
                    >
                      <el-form-item
                        :label="field.label"
                        :required="field.required"
                        :class="{
                          'publish-config-form-item--stacked':
                            field.type === 'textarea' ||
                            field.type === 'url-list' ||
                            (field.type === 'select' &&
                              field.key === 'vendorId' &&
                              Boolean(field.tooltip)),
                        }"
                      >
                        <div
                          v-if="field.type === 'input'"
                          class="publish-config-input-row"
                        >
                          <el-input
                            v-model="platformConfigData[field.key]"
                            :type="field.inputType || 'text'"
                            :placeholder="field.placeholder"
                          />
                          <span
                            v-if="field.tooltip"
                            class="publish-config-input-tip"
                          >
                            {{ field.tooltip }}
                          </span>
                        </div>
                        <div
                          v-if="field.type === 'input' && getPsdImageIndexesError(String(field.key))"
                          class="publish-config-field-error"
                        >
                          {{ getPsdImageIndexesError(String(field.key)) }}
                        </div>

                        <template v-else-if="field.type === 'textarea'">
                          <el-input
                            v-model="platformConfigData[field.key]"
                            type="textarea"
                            :rows="field.rows || 3"
                            :placeholder="field.placeholder"
                          />

                          <div
                            v-if="isTemuProductTemplateField(field)"
                            class="publish-config-temu-template-actions"
                          >
                            <el-button
                              size="small"
                              type="primary"
                              plain
                              @click="openTemuTemplateInspector"
                            >
                              {{ t('publishConfig.auxiliaryTemplateParse') }}
                            </el-button>
                          </div>
                        </template>

                        <div v-else-if="field.type === 'url-list'">
                          <div class="publish-config-url-list">
                            <div
                              v-for="(_, index) in Array.isArray(platformConfigData[field.key])
                                ? platformConfigData[field.key]
                                : []"
                              :key="`${field.key}-${index}`"
                              class="publish-config-url-list__item"
                            >
                              <div class="publish-config-url-list__input-wrap">
                                <el-input
                                  v-model="platformConfigData[field.key][index]"
                                  type="textarea"
                                  :rows="3"
                                  :placeholder="field.placeholder"
                                />
                                <div
                                  v-if="getUrlListItemError(String(field.key), Number(index))"
                                  class="publish-config-field-error"
                                >
                                  {{ getUrlListItemError(String(field.key), Number(index)) }}
                                </div>
                              </div>
                              <template v-if="field.key === 'appendImageUrls'">
                                <div
                                  v-if="splitUrlCandidates(String(platformConfigData[field.key][index] || '')).length > 1"
                                  class="publish-config-url-list__random-tag"
                                >
                                  随机 {{ splitUrlCandidates(String(platformConfigData[field.key][index] || '')).length }} 选 1
                                </div>
                                <div class="publish-config-url-list__candidates">
                                  <div
                                    v-for="(url, ci) in splitUrlCandidates(String(platformConfigData[field.key][index] || ''))"
                                    :key="ci"
                                    class="publish-config-url-list__candidate"
                                  >
                                    <img
                                      :src="url"
                                      class="publish-config-url-list__candidate-img"
                                      @error="onImagePreviewError($event, String(field.key), index)"
                                    />
                                    <span
                                      class="publish-config-url-list__candidate-remove"
                                      @click="removeUrlCandidate(String(field.key), Number(index), ci)"
                                    >×</span>
                                  </div>
                                </div>
                              </template>
                              <template v-else>
                                <div class="publish-config-url-list__preview">
                                  <img
                                    v-if="platformConfigData[field.key][index]"
                                    :src="platformConfigData[field.key][index]"
                                    class="publish-config-url-list__thumb"
                                    @error="onImagePreviewError($event, String(field.key), index)"
                                  />
                                </div>
                              </template>
                              <el-button
                                text
                                type="danger"
                                @click="removeUrlListItem(String(field.key), Number(index))"
                              >
                                {{ t('common.delete') }}
                              </el-button>
                            </div>
                          </div>
                          <el-button
                            text
                            type="primary"
                            :icon="Plus"
                            :disabled="isAppendImageLimitReached(String(field.key))"
                            @click="addUrlListItem(String(field.key))"
                          >
                            {{ field.buttonText || (field.key === 'appendImageUrls' ? '添加附加图片' : `${t('common.add')} ${field.label || ''}`) }}
                            <span v-if="field.key === 'appendImageUrls' && isAppendImageLimitReached(String(field.key))" class="ml-1 text-xs opacity-75">
                              (已达上限 {{ getAppendImageMaxLimit(String(field.key)) }} 张)
                            </span>
                          </el-button>
                          <div v-if="field.tooltip" class="publish-config-field-tip">
                            {{ field.tooltip }}
                          </div>
                        </div>

                        <div v-else-if="field.type === 'vendor-products'" class="temu-vendor-products">
                          <div v-if="resolveTaskTypePlatform(form.taskType) === 'temu' && temuFirstSkcSkuCount > 0" class="publish-config-field-note">
                            {{ t('publishConfig.temuSkcSkuTip', { count: temuFirstSkcSkuCount }) }}
                          </div>
                          <div v-if="!platformConfigData.vendorId" class="publish-config-field-tip">
                            {{ t('publishConfig.selectVendorFirst') }}
                          </div>
                          <div v-else-if="!vendorProductOptions.length" class="publish-config-field-tip">
                            {{ t('publishConfig.vendorNoProducts') }}
                          </div>
                          <div
                            v-for="(mapping, index) in Array.isArray(platformConfigData.vendorProductMappings)
                              ? platformConfigData.vendorProductMappings
                              : []"
                            :key="`temu-vendor-product-${index}`"
                            class="temu-vendor-products__row"
                          >
                            <span class="temu-vendor-products__index">{{ index + 1 }}</span>
                            <el-select
                              v-model="mapping.vendorProductId"
                              filterable
                              :loading="vendorProductsLoading"
                              :placeholder="t('publishConfig.selectVendorProduct')"
                              @change="(value) => handleVendorProductChange(index, Number(value))"
                            >
                              <el-option
                                v-for="option in vendorProductOptions"
                                :key="option.value"
                                :label="option.label"
                                :value="option.value"
                              />
                            </el-select>
                            <code class="temu-vendor-products__code">{{ mapping.code || "-" }}</code>
                            <el-button text :disabled="index === 0" @click="moveVendorProductMapping(index, -1)">
                              {{ t('publishConfig.moveUp') }}
                            </el-button>
                            <el-button
                              text
                              :disabled="index >= platformConfigData.vendorProductMappings.length - 1"
                              @click="moveVendorProductMapping(index, 1)"
                            >
                              {{ t('publishConfig.moveDown') }}
                            </el-button>
                            <el-button text type="danger" @click="removeVendorProductMapping(index)">
                              {{ t('common.delete') }}
                            </el-button>
                          </div>
                          <el-button
                            text
                            type="primary"
                            :disabled="!platformConfigData.vendorId || !vendorProductOptions.length"
                            @click="addVendorProductMapping"
                          >
                            {{ t('publishConfig.addVendorProduct') }}
                          </el-button>
                          <div v-if="field.tooltip" class="publish-config-field-tip">
                            {{ field.tooltip }}
                          </div>
                        </div>

                        <el-input-number
                          v-else-if="field.type === 'number'"
                          v-model="platformConfigData[field.key]"
                          :placeholder="field.placeholder"
                        />

                        <div v-else-if="field.type === 'sku-list'" class="publish-config-sku-list">
                          <div
                            v-for="(_, index) in Array.isArray(platformConfigData[field.key])
                              ? platformConfigData[field.key]
                              : []"
                            :key="`${field.key}-${index}`"
                            class="publish-config-sku-list__item"
                          >
                            <span class="publish-config-sku-list__index">SKU {{ index + 1 }}</span>
                            <div v-if="resolveTaskTypePlatform(form.taskType) === 'pdd'" class="publish-config-sku-list__image-index">
                              <span class="publish-config-sku-list__label">{{ t('publishConfig.skuImageIndex') }}</span>
                              <el-input
                                v-model="platformConfigData[field.key][index].imageIndex"
                                :placeholder="t('publishConfig.skuImageIndexPlaceholder')"
                                class="publish-config-sku-list__image-index-input"
                                clearable
                              />
                            </div>
                            <div class="publish-config-sku-list__order">
                              <button
                                type="button"
                                class="publish-config-sku-list__order-btn"
                                :disabled="index === 0"
                                title="上移"
                                @click.stop="moveSkuItem(String(field.key), Number(index), -1)"
                              >↑</button>
                              <button
                                type="button"
                                class="publish-config-sku-list__order-btn"
                                :disabled="index === (Array.isArray(platformConfigData[field.key]) ? platformConfigData[field.key].length : 0) - 1"
                                title="下移"
                                @click.stop="moveSkuItem(String(field.key), Number(index), 1)"
                              >↓</button>
                            </div>
                            <div class="publish-config-sku-list__stock">
                              <span class="publish-config-sku-list__label">{{ t('publishConfig.skuStockLabel') }}</span>
                              <el-radio-group
                                v-model="platformConfigData[field.key][index].stockMode"
                                size="small"
                              >
                                <el-radio-button value="fixed">{{ t('publishConfig.skuStockFixed') }}</el-radio-button>
                                <el-radio-button value="random">{{ t('publishConfig.skuStockRandom') }}</el-radio-button>
                              </el-radio-group>
                              <el-input-number
                                v-if="platformConfigData[field.key][index].stockMode === 'fixed'"
                                v-model="platformConfigData[field.key][index].stock"
                                :min="0"
                                :placeholder="t('publishConfig.skuStockPlaceholder')"
                                class="publish-config-sku-list__stock-input"
                              />
                              <template v-else>
                                <el-input-number
                                  v-model="platformConfigData[field.key][index].stockMin"
                                  :min="0"
                                  :placeholder="t('publishConfig.skuStockMin')"
                                  class="publish-config-sku-list__stock-input"
                                />
                                <span class="publish-config-sku-list__stock-sep">-</span>
                                <el-input-number
                                  v-model="platformConfigData[field.key][index].stockMax"
                                  :min="0"
                                  :placeholder="t('publishConfig.skuStockMax')"
                                  class="publish-config-sku-list__stock-input"
                                />
                              </template>
                            </div>
                            <div class="publish-config-sku-list__price">
                              <span class="publish-config-sku-list__label">{{ t('publishConfig.skuPriceLabel') }}</span>
                              <el-radio-group
                                v-model="platformConfigData[field.key][index].priceMode"
                                size="small"
                              >
                                <el-radio-button value="fixed">{{ t('publishConfig.skuPriceFixed') }}</el-radio-button>
                                <el-radio-button value="random">{{ t('publishConfig.skuPriceRandom') }}</el-radio-button>
                              </el-radio-group>
                              <el-input-number
                                v-if="platformConfigData[field.key][index].priceMode === 'fixed'"
                                v-model="platformConfigData[field.key][index].price"
                                :min="0"
                                :precision="2"
                                :placeholder="t('publishConfig.skuPricePlaceholder')"
                                class="publish-config-sku-list__price-input"
                              />
                              <template v-else>
                                <el-input-number
                                  v-model="platformConfigData[field.key][index].priceMin"
                                  :min="0"
                                  :precision="2"
                                  :placeholder="t('publishConfig.skuPriceMin')"
                                  class="publish-config-sku-list__price-input"
                                />
                                <span class="publish-config-sku-list__stock-sep">-</span>
                                <el-input-number
                                  v-model="platformConfigData[field.key][index].priceMax"
                                  :min="0"
                                  :precision="2"
                                  :placeholder="t('publishConfig.skuPriceMax')"
                                  class="publish-config-sku-list__price-input"
                                />
                                <el-select
                                  v-model="platformConfigData[field.key][index].priceDecimals"
                                  :placeholder="t('publishConfig.skuPriceDecimal')"
                                  multiple
                                  filterable
                                  allow-create
                                  default-first-option
                                  class="publish-config-sku-list__price-decimal"
                                >
                                  <el-option
                                    v-for="d in defaultPriceDecimals"
                                    :key="d.value"
                                    :label="d.label"
                                    :value="d.value"
                                  />
                                </el-select>
                              </template>
                            </div>
                            <div v-if="resolveTaskTypePlatform(form.taskType) === 'pdd'" class="publish-config-sku-list__pdd-group-price">
                              <span class="publish-config-sku-list__label">{{ t('publishConfig.skuPddGroupPrice') }}</span>
                              <el-radio-group
                                v-model="platformConfigData[field.key][index].pddGroupPriceMode"
                                size="small"
                              >
                                <el-radio-button value="fixed">{{ t('publishConfig.skuPriceFixed') }}</el-radio-button>
                                <el-radio-button value="random">{{ t('publishConfig.skuPriceRandom') }}</el-radio-button>
                              </el-radio-group>
                              <el-input-number
                                v-if="platformConfigData[field.key][index].pddGroupPriceMode === 'fixed'"
                                v-model="platformConfigData[field.key][index].pddGroupPrice"
                                :min="0"
                                :precision="2"
                                :placeholder="t('publishConfig.skuPddGroupPricePlaceholder')"
                                class="publish-config-sku-list__price-input"
                              />
                              <template v-else-if="platformConfigData[field.key][index].pddGroupPriceMode === 'random'">
                                <el-input-number
                                  v-model="platformConfigData[field.key][index].pddGroupPriceMin"
                                  :min="0"
                                  :precision="2"
                                  :placeholder="t('publishConfig.skuPriceMin')"
                                  class="publish-config-sku-list__price-input"
                                />
                                <span class="publish-config-sku-list__stock-sep">-</span>
                                <el-input-number
                                  v-model="platformConfigData[field.key][index].pddGroupPriceMax"
                                  :min="0"
                                  :precision="2"
                                  :placeholder="t('publishConfig.skuPriceMax')"
                                  class="publish-config-sku-list__price-input"
                                />
                                <el-select
                                  v-model="platformConfigData[field.key][index].priceDecimals"
                                  :placeholder="t('publishConfig.skuPriceDecimal')"
                                  multiple
                                  filterable
                                  allow-create
                                  default-first-option
                                  class="publish-config-sku-list__price-decimal"
                                >
                                  <el-option
                                    v-for="d in defaultPriceDecimals"
                                    :key="d.value"
                                    :label="d.label"
                                    :value="d.value"
                                  />
                                </el-select>
                              </template>
                            </div>
                            <el-select
                              v-model="platformConfigData[field.key][index].vendorProductId"
                              :placeholder="t('publishConfig.skuVendorProductPlaceholder')"
                              clearable
                              filterable
                              class="publish-config-sku-list__input"
                            >
                              <el-option
                                v-for="option in vendorProductsList"
                                :key="option.id"
                                :label="option.name"
                                :value="option.id"
                              />
                            </el-select>
                            <el-input
                              v-model="platformConfigData[field.key][index].remark"
                              :placeholder="t('publishConfig.skuRemarkPlaceholder')"
                              class="publish-config-sku-list__remark"
                            />
                            <el-input
                              v-if="resolveTaskTypePlatform(form.taskType) === 'taobao'"
                              v-model="platformConfigData[field.key][index].skuSearchTitle"
                              :placeholder="t('publishConfig.skuSearchTitlePlaceholder')"
                              class="publish-config-sku-list__remark"
                            />
                            <el-button
                              text
                              type="primary"
                              @click="copySkuItem(String(field.key), Number(index))"
                            >
                              {{ t('publishConfig.copySku') }}
                            </el-button>
                            <el-button
                              text
                              type="danger"
                              @click="removeSkuItem(String(field.key), Number(index))"
                            >
                              {{ t('common.delete') }}
                            </el-button>
                          </div>
                          <el-button
                            text
                            type="primary"
                            :icon="Plus"
                            @click="addSkuItem(String(field.key))"
                          >
                            {{ t('publishConfig.addSku') }}
                          </el-button>
                        </div>

                        <template v-else-if="field.type === 'select'">
                          <el-select
                            v-model="platformConfigData[field.key]"
                            :placeholder="field.placeholder || t('common.selectText')"
                            :clearable="field.key === 'vendorId'"
                            :filterable="field.key === 'vendorId'"
                          >
                            <el-option
                              v-for="option in field.key === 'vendorId'
                                ? vendorOptions
                                : field.options"
                              :key="option.value"
                              :label="option.label"
                              :value="option.value"
                            />
                          </el-select>
                          <div
                            v-if="field.key === 'vendorId' && field.tooltip"
                            class="publish-config-field-tip"
                          >
                            {{ field.tooltip }}
                          </div>
                        </template>

                        <div v-else-if="field.type === 'switch'" class="publish-config-switch">
                          <el-switch v-model="platformConfigData[field.key]" />
                          <span v-if="field.tooltip" class="publish-config-switch__hint">{{
                            field.tooltip
                          }}</span>
                        </div>

                        <div
                          v-if="
                            field.tooltip &&
                            field.type !== 'input' &&
                            field.type !== 'url-list' &&
                            field.type !== 'vendor-products' &&
                            field.type !== 'switch' &&
                            !(field.type === 'select' && field.key === 'vendorId')
                          "
                          class="publish-config-field-tip"
                        >
                          {{ field.tooltip }}
                        </div>
                      </el-form-item>
                    </el-col>
                  </el-row>

                  <el-empty
                    v-else
                    :description="t('publishConfig.noFieldsDefined')"
                    :image-size="88"
                  />
                </template>

                <el-empty
                  v-else
                  :description="t('publishConfig.selectTaskTypeFirst')"
                  :image-size="92"
                />
              </section>

              <section class="publish-config-panel publish-config-panel--ai">
                <div class="publish-config-panel__header">
                  <div>
                    <div class="publish-config-panel__title">{{ titleConfigPanelTitle }}</div>
                    <div class="publish-config-panel__desc">{{ titleConfigPanelDesc }}</div>
                    <div class="publish-config-panel__image-tip">
                      <el-icon><InfoFilled /></el-icon>
                      <span>{{ t('publishConfig.titleImageTip') }}</span>
                    </div>
                  </div>
                  <div v-if="!isFixedTitleMode" class="image-suite-header-actions">
                    <el-select
                      v-if="titleTemplates.length > 1"
                      v-model="titleTemplateMode"
                      size="small"
                      class="image-suite-mode-select"
                    >
                      <el-option label="固定使用当前方案" value="fixed" />
                      <el-option label="随机抽取方案" value="random" />
                    </el-select>
                    <el-button size="small" type="primary" plain @click="addTitleTemplate(false)">
                      + 新增一套
                    </el-button>
                    <el-button
                      v-if="titleConfigForm.templateContent.trim()"
                      size="small"
                      plain
                      @click="addTitleTemplate(true)"
                    >
                      复制当前
                    </el-button>
                  </div>
                </div>

                <div
                  v-if="!isFixedTitleMode && titleTemplates.length > 0"
                  class="image-suite-switcher"
                >
                  <div class="image-suite-tabs">
                    <div
                      v-for="tpl in titleTemplates"
                      :key="tpl.id"
                      class="image-suite-tab"
                      :class="{ 'is-active': tpl.id === activeTitleTemplateId }"
                      @click="switchTitleTemplate(tpl.id)"
                    >
                      <span class="image-suite-tab__name">{{ tpl.name || '未命名方案' }}</span>
                      <span
                        v-if="titleTemplates.length > 1"
                        class="image-suite-tab__close"
                        title="删除该提示词方案"
                        @click.stop="removeTitleTemplate(tpl.id)"
                      >×</span>
                    </div>
                  </div>
                  <div
                    v-if="titleTemplates.length > 1 && activeTitleTemplate"
                    class="image-suite-meta-row"
                  >
                    <el-input
                      v-model="activeTitleTemplate.name"
                      size="small"
                      class="image-suite-name-input"
                      placeholder="方案名称（如：场景实用流）"
                    />
                    <span class="image-suite-hint">
                      {{
                        titleTemplateMode === 'random'
                          ? `随机模式：每次生成标题将从 ${usableTitleTemplateCount} 套非空提示词中随机抽取 1 套`
                          : '固定模式：生成标题时使用当前选中的提示词方案'
                      }}
                    </span>
                  </div>
                </div>

                <div class="publish-config-ai-grid">
                  <div class="publish-config-ai-grid__main">
                    <el-form-item v-if="supportsFixedTitle" :label="t('publishConfig.titleMode')">
                      <el-radio-group v-model="titleConfigForm.mode">
                        <el-radio value="fixed">{{ t('publishConfig.fixedTitle') }}</el-radio>
                        <el-radio value="ai">{{ t('publishConfig.aiGeneration') }}</el-radio>
                      </el-radio-group>
                    </el-form-item>

                    <el-form-item
                      v-if="isFixedTitleMode"
                      :label="t('publishConfig.fixedTitle')"
                      class="publish-config-ai-grid__editor publish-config-form-item--stacked"
                    >
                      <el-input
                        v-model="titleConfigForm.fixedTitle"
                        type="textarea"
                        :autosize="{ minRows: 4, maxRows: 6 }"
                        :placeholder="t('publishConfig.fixedTitlePlaceholder')"
                      />
                      <div class="publish-config-field-tip">
                        {{ t('publishConfig.fixedTitleDirectUse') }}
                        {{
                          currentPlatformConfig
                            ? t('publishConfig.titleLimit', {
                                limit:
                                  currentPlatformConfig.titleMaxLength || t('publishConfig.none'),
                              })
                            : ""
                        }}
                      </div>
                    </el-form-item>

                    <el-form-item
                      v-else
                      :label="t('publishConfig.titleTemplate')"
                      class="publish-config-ai-grid__editor publish-config-form-item--stacked"
                    >
                      <div class="publish-config-title-prompt-picker">
                        <el-button
                          type="primary"
                          plain
                          :loading="titlePromptDialogLoading"
                          @click="openTitlePromptDialog"
                        >
                          {{ t('publishConfig.selectPromptPlaceholder') }}
                        </el-button>
                        <span
                          v-if="titleConfigForm.templateContent"
                          class="publish-config-title-prompt-picker__status"
                        >
                          {{ t('publishConfig.promptConfigured') }}
                        </span>
                      </div>
                      <el-input
                        v-model="titleConfigForm.templateContent"
                        type="textarea"
                        :autosize="{ minRows: 10, maxRows: 16 }"
                        :placeholder="t('publishConfig.titleTemplatePlaceholder')"
                        @input="syncCurrentTitleContentIntoActiveTemplate"
                      />
                      <div class="publish-config-field-tip">
                        {{ t('publishConfig.promptIdNote') }}
                        {{
                          currentPlatformConfig
                            ? t('publishConfig.titleLimit', {
                                limit:
                                  currentPlatformConfig.titleMaxLength || t('publishConfig.none'),
                              })
                            : ""
                        }}
                      </div>
                    </el-form-item>

                    <el-form-item
                      v-if="!isFixedTitleMode && platformTitleOutputFields.length > 0"
                      :label="t('publishConfig.titleOutputStruct')"
                      class="publish-config-title-output"
                    >
                      <span class="publish-config-title-output__code">{ {{ platformTitleOutputFields.map(f => f.key).join(', ') }} }</span>
                    </el-form-item>
                  </div>

                </div>
              </section>
            </div>
          </el-form>
        </div>
      </div>
      <template #footer>
        <div class="publish-config-dialog__footer">
          <div class="publish-config-dialog__footer-actions">
            <el-button :disabled="submitLoading" @click="dialogVisible = false"
              >{{ t('common.cancel') }}</el-button
            >
            <el-button type="primary" :loading="submitLoading" @click="submitForm"
              >{{ t('publishConfig.saveConfig') }}</el-button
            >
          </div>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="titlePromptDialogVisible"
      :title="t('publishConfig.selectTitlePrompt')"
      :fullscreen="true"
      append-to-body
      class="publish-config-title-prompt-dialog"
    >
      <div class="publish-config-title-prompt-dialog__toolbar">
        <el-input
          v-model="titlePromptDialogSearchText"
          clearable
          :placeholder="t('publishConfig.searchTitlePromptPlaceholder')"
          @keyup.enter="handleTitlePromptDialogSearch"
          @clear="resetTitlePromptDialogSearch"
        />
        <el-button
          type="primary"
          :loading="titlePromptDialogLoading"
          @click="handleTitlePromptDialogSearch"
        >
          {{ t('common.search') }}
        </el-button>
        <el-button
          :disabled="titlePromptDialogLoading"
          @click="resetTitlePromptDialogSearch"
        >
          {{ t('common.reset') }}
        </el-button>
      </div>
      <div class="publish-config-title-prompt-dialog__table common-table">
        <vxe-table
          border="inner"
          size="mini"
          :height="titlePromptDialogTableHeight"
          :loading="titlePromptDialogLoading"
          :data="titlePromptDialogRows"
          :empty-text="t('publishConfig.noTitlePromptFound')"
          :row-config="{ keyField: 'id' }"
          header-cell-class-name="common-table__header-cell"
          cell-class-name="common-table__body-cell"
        >
          <vxe-column :title="t('publishConfig.titlePromptName')" field="title" min-width="260">
            <template #default="{ row }">
              <div class="publish-config-title-prompt-dialog__name">
                {{ row.title || t('publishConfig.promptWithId', { id: row.id }) }}
              </div>
              <div v-if="row.description" class="publish-config-title-prompt-dialog__desc">
                {{ row.description }}
              </div>
            </template>
          </vxe-column>
          <vxe-column :title="t('publishConfig.titlePromptPreview')" min-width="520">
            <template #default="{ row }">
              <div class="publish-config-title-prompt-dialog__content" :title="row.content">
                {{ row.content || '-' }}
              </div>
            </template>
          </vxe-column>
          <vxe-column :title="t('common.operation')" width="120" fixed="right" align="center">
            <template #default="{ row }">
              <el-button size="small" type="primary" @click="selectTitlePrompt(row)">
                {{ t('publishConfig.select') }}
              </el-button>
            </template>
          </vxe-column>
        </vxe-table>
      </div>
      <template #footer>
        <div class="publish-config-title-prompt-dialog__footer">
          <span>{{ t('publishConfig.totalTitlePrompts', { count: titlePromptDialogTotal }) }}</span>
          <el-pagination
            v-model:current-page="titlePromptDialogPage"
            v-model:page-size="titlePromptDialogPageSize"
            background
            layout="sizes, prev, pager, next, jumper"
            :page-sizes="[10, 20, 40]"
            :total="titlePromptDialogTotal"
            @current-change="handleTitlePromptDialogPageChange"
            @size-change="handleTitlePromptDialogSizeChange"
          />
          <el-button @click="titlePromptDialogVisible = false">{{ t('common.close') }}</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="templateBindingDialogVisible"
      :title="t('publishConfig.selectTemplate')"
      :fullscreen="true"
      append-to-body
      class="publish-config-template-picker-dialog"
    >
      <div class="publish-config-template-picker">
        <div class="publish-config-template-picker__toolbar">
          <el-input
            v-model="templateBindingDialogSearchText"
            clearable
            :placeholder="t('publishConfig.searchTemplatePlaceholder')"
            class="publish-config-template-picker__search"
            @keyup.enter="handleTemplateBindingDialogSearch"
            @clear="resetTemplateBindingDialogSearch"
          />
          <div class="publish-config-template-picker__toolbar-actions">
            <el-button
              type="primary"
              :loading="templateBindingDialogLoading"
              @click="handleTemplateBindingDialogSearch"
            >
              {{ t('common.search') }}
            </el-button>
            <el-button
              :disabled="templateBindingDialogLoading"
              @click="resetTemplateBindingDialogSearch"
            >
              {{ t('common.reset') }}
            </el-button>
          </div>
        </div>

        <div class="publish-config-template-picker__body common-table">
          <vxe-table
            border="inner"
            size="mini"
            :height="templateBindingDialogTableHeight"
            :loading="templateBindingDialogLoading"
            :data="templateBindingDialogRows"
            :empty-text="t('publishConfig.noTemplateFound')"
            :row-config="{ keyField: 'id' }"
            header-cell-class-name="common-table__header-cell"
            cell-class-name="common-table__body-cell"
            class="publish-config-template-picker__table"
          >
            <vxe-column :title="t('publishConfig.preview')" field="thumbnail" width="132">
              <template #default="{ row }">
                <div class="publish-config-template-table-preview">
                  <el-image
                    v-if="getPrimaryThumbnail(row.thumbnail)"
                    :src="getPrimaryThumbnail(row.thumbnail)"
                    :preview-src-list="normalizeThumbnailList(row.thumbnail)"
                    :initial-index="0"
                    preview-teleported
                    hide-on-click-modal
                    fit="cover"
                    class="publish-config-template-table-preview__image"
                  />
                  <div v-else class="publish-config-template-table-preview__placeholder">
                    {{ t('publishConfig.noImage') }}
                  </div>
                </div>
              </template>
            </vxe-column>

            <vxe-column :title="t('publishConfig.templateInfo')" field="name" min-width="320">
              <template #default="{ row }">
                <div class="publish-config-template-table-info">
                  <div class="publish-config-template-table-info__name-row">
                    <span class="publish-config-template-table-info__name">
                      {{ row.name || t('publishConfig.unnamedTemplate') }}
                    </span>
                    <el-tag
                      v-if="dialogTargetTemplateId === row.id"
                      size="small"
                      type="success"
                      effect="plain"
                    >
                      {{ t('publishConfig.current') }}
                    </el-tag>
                  </div>
                  <div class="publish-config-template-table-info__id">
                    {{ t('publishConfig.idLabel', { id: row.id }) }}
                  </div>
                  <div v-if="row.description" class="publish-config-template-table-info__desc">
                    {{ row.description }}
                  </div>
                </div>
              </template>
            </vxe-column>

            <vxe-column :title="t('publishConfig.uploadTimeTitle')" field="createTime" width="180">
              <template #default="{ row }">
                <span v-if="row.createTime">
                  {{ formatTime(row.createTime, "yyyy-MM-dd HH:mm") }}
                </span>
                <span v-else>-</span>
              </template>
            </vxe-column>

            <vxe-column :title="t('common.operation')" width="110" fixed="right" align="center">
              <template #default="{ row }">
                <el-button
                  size="small"
                  type="primary"
                  :plain="dialogTargetTemplateId !== row.id"
                  @click="selectTemplateBinding(row)"
                >
                  {{
                    dialogTargetTemplateId === row.id
                      ? t('publishConfig.selected')
                      : t('publishConfig.select')
                  }}
                </el-button>
              </template>
            </vxe-column>
          </vxe-table>
        </div>
      </div>
      <template #footer>
        <div class="publish-config-template-picker__footer">
          <div class="publish-config-template-picker__total">
            {{ t('publishConfig.totalTemplates', { count: templateBindingDialogTotal }) }}
          </div>
          <el-pagination
            v-model:current-page="templateBindingDialogPage"
            v-model:page-size="templateBindingDialogPageSize"
            background
            layout="sizes, prev, pager, next, jumper"
            :page-sizes="[12, 24, 48]"
            :total="templateBindingDialogTotal"
            @current-change="handleTemplateBindingDialogPageChange"
            @size-change="handleTemplateBindingDialogSizeChange"
          />
          <el-button @click="templateBindingDialogVisible = false">{{ t('common.close') }}</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="temuTemplateInspectorVisible"
      :title="t('publishConfig.auxiliaryTemplateParse')"
      :fullscreen="true"
      append-to-body
      class="publish-config-temu-inspector-dialog"
    >
      <div class="publish-config-temu-inspector">
        <TemuProductTemplateInspector v-model="temuProductTemplateValue" />
      </div>
    </el-dialog>

  </ContentWrap>
</template>

<style scoped lang="less">
:deep(.publish-config-page) {
  gap: 10px;
  padding: 8px 0 0;
}

:deep(.publish-config-page .list-page-layout__main) {
  gap: 10px;
}

:deep(.publish-config-page .list-page-filter--flat) {
  padding-bottom: 10px;
}

:deep(.publish-config-temu-inspector-dialog .el-dialog__body) {
  padding: 14px 16px 16px;
}

:deep(.publish-config-template-picker-dialog) {
  height: 100vh;
  margin: 0;
  display: flex;
  flex-direction: column;
}

:deep(.publish-config-template-picker-dialog .el-dialog__header) {
  flex-shrink: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

:deep(.publish-config-template-picker-dialog .el-dialog__body) {
  flex: 1;
  min-height: 0;
  padding: 0;
  background: var(--el-fill-color-light);
  overflow: hidden;
}

:deep(.publish-config-template-picker-dialog .el-dialog__footer) {
  flex-shrink: 0;
  padding: 12px 20px;
  border-top: 1px solid var(--el-border-color-lighter);
}

:deep(.publish-config-page .common-table .vxe-body--column),
:deep(.publish-config-page .common-table .common-table__body-cell) {
  vertical-align: middle !important;
}

:deep(.publish-config-page .common-table .common-table__body-cell .vxe-cell),
:deep(.publish-config-page .common-table .common-table__body-cell .vxe-cell--wrapper) {
  display: flex;
  align-items: center;
  min-height: 100%;
}

:deep(.publish-config-page .common-table .common-table__body-cell .vxe-cell--wrapper) {
  width: 100%;
}

/* ── 配置名称 ── */
.publish-config-name-cell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  width: 100%;
  gap: 2px;
}

.publish-config-name-text {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.15s ease;
}

.publish-config-id-text {
  display: inline-block;
  width: fit-content;
  max-width: 100%;
  font-size: 11px;
  line-height: 1.3;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  user-select: all;
  transition: color 0.15s ease;

  &:hover {
    color: var(--el-color-primary);
  }
}

.publish-config-dialog-id {
  flex-shrink: 0;
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  cursor: pointer;
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    color: var(--el-color-primary);
    border-color: var(--el-color-primary-light-5);
    background: var(--el-color-primary-light-9);
  }
}

/* ── 关联厂家/商品 ── */
.publish-config-vendor-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.publish-config-vendor-count {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-top: 1px;
}

.publish-config-empty-text {
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}

/* ── 图案规格 ── */
.publish-config-spec-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  line-height: 1.35;
  min-width: 0;
  width: 100%;
}

.publish-config-spec-primary {
  display: flex;
  align-items: baseline;
  gap: 5px;
  width: 100%;
  min-width: 0;
}

.publish-config-spec-ratio {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.publish-config-spec-ratio.is-unlimited {
  color: var(--el-color-warning-dark-2, #b88230);
  font-weight: 500;
}

.publish-config-spec-tol,
.publish-config-spec-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.publish-config-spec-extra {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 11px;
  line-height: 16px;
  padding: 0 5px;
  border-radius: 3px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
  cursor: default;
}

.publish-config-spec-meta {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.publish-config-spec-dot {
  color: var(--el-text-color-placeholder);
  user-select: none;
}

.publish-config-spec-crop.is-non-croppable {
  color: var(--el-color-danger);
  font-weight: 500;
}

.publish-config-spec-cutout.is-required {
  color: var(--el-color-success);
}

.publish-config-spec-cutout.is-forbidden {
  color: var(--el-color-warning-dark-2, #b88230);
}

.publish-config-spec-tooltip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}

.publish-config-spec-tooltip-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.publish-config-spec-tooltip-idx {
  color: var(--el-text-color-secondary);
  font-weight: 500;
  white-space: nowrap;
}

/* ── 创建人 ── */
.publish-config-uploader-name {
  font-size: 13px;
  color: var(--el-text-color-regular);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── 时间 ── */
.publish-config-time-text {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* 停用配置行的高透明淡化效果 */
:deep(.publish-config-row--disabled) {
  opacity: 0.25;
  filter: grayscale(35%);
  transition: opacity 0.2s ease, filter 0.2s ease;

  &:hover {
    opacity: 0.75;
    filter: grayscale(0%);
  }
}

.publish-config-dialog {
  :deep(.el-dialog) {
    height: 100vh;
    margin: 0;
    display: flex;
    flex-direction: column;
  }

  :deep(.el-dialog__header) {
    flex-shrink: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);
  }

  :deep(.el-dialog__body) {
    flex: 1;
    padding: 0;
    background: var(--el-fill-color-light);
    overflow: hidden;
  }

  :deep(.el-dialog__footer) {
    flex-shrink: 0;
    padding: 14px 24px 18px;
    border-top: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);
  }
}

.publish-config-dialog__body {
  height: 100%;
  padding: 0;
  box-sizing: border-box;
  overflow-y: auto;
}

.publish-config-form-shell {
  width: 100%;
  min-height: 100%;
}

.publish-config-form {
  min-height: 100%;
  width: 100%;

  :deep(.el-form-item__content) {
    min-width: 0;
    justify-content: flex-start;
    align-items: center;
    flex-wrap: wrap;
  }

  :deep(.el-form-item__label) {
    color: var(--el-text-color-primary);
    font-weight: 500;
  }

  :deep(.el-form-item__content > .el-input),
  :deep(.el-form-item__content > .el-select),
  :deep(.el-form-item__content > .el-input-number) {
    flex: 0 0 auto;
    width: min(100%, 280px);
  }

  :deep(.el-form-item__content > .el-textarea) {
    flex: 0 0 auto;
    width: min(100%, 440px);
  }

  :deep(.el-form-item__content > .el-radio-group) {
    flex: 0 0 auto;
    max-width: 420px;
    min-height: 32px;
    display: inline-flex;
    align-items: center;
  }
}

.publish-config-form-item--stacked {
  :deep(.el-form-item__content) {
    display: block;
    align-items: flex-start;
  }
}

.publish-config-panel {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  padding: 14px 14px 2px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);

  :deep(.el-form-item) {
    margin-bottom: 14px;
  }
}

.publish-config-panel--basic {
  margin-bottom: 10px;
}

.publish-config-panel--template {
  margin-bottom: 10px;
}

.publish-config-panel--spec {
  margin-bottom: 10px;

  .publish-config-spec-form {
    padding-top: 4px;

    :deep(.el-form-item) {
      margin-bottom: 14px;
    }

    :deep(.el-form-item__content) {
      flex: 1 1 auto;
      width: 100%;
      min-width: 0;
    }

    :deep(.el-form-item__content > .el-input),
    :deep(.el-form-item__content > .el-select),
    :deep(.el-form-item__content > .el-input-number) {
      width: 100%;
      max-width: 100%;
      flex: 1 1 auto;
    }

    :deep(.el-input-number .el-input__inner) {
      text-align: left;
    }
  }

  .publish-config-spec-presets {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
    width: 100%;
  }

  .publish-config-spec-preset-label {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  .publish-config-spec-preset-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    padding: 2px 8px;
    font-size: 12px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    line-height: 18px;
    transition: all 0.16s ease;

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary-light-3, var(--el-color-primary));
      background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
    }

    &.is-active {
      color: #ffffff !important;
      background: var(--el-color-primary) !important;
      border-color: var(--el-color-primary) !important;
      font-weight: 600;
      box-shadow: 0 1px 4px color-mix(in srgb, var(--el-color-primary) 40%, transparent);
    }
  }

  :global(html.dark) {
    .publish-config-spec-preset-btn {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(255, 255, 255, 0.14);
      color: var(--el-text-color-regular);

      &:hover {
        background: rgba(255, 255, 255, 0.12);
        border-color: var(--el-color-primary);
        color: var(--el-color-primary-light-3, var(--el-color-primary));
      }

      &.is-active {
        color: #ffffff !important;
        background: var(--el-color-primary) !important;
        border-color: var(--el-color-primary) !important;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
      }
    }
  }

  .publish-config-form-tip {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
    width: 100%;
  }

  .publish-config-res-wrapper {
    width: 100%;
  }

  .publish-config-res-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;

    :deep(.el-input-number) {
      flex: 1 1 0;
      min-width: 0;
      width: auto !important;
    }
  }

  .publish-config-res-x {
    color: var(--el-text-color-secondary);
    font-size: 14px;
    font-weight: 500;
    user-select: none;
    flex: 0 0 auto;
  }

  .publish-config-res-hint {
    display: flex;
    align-items: center;
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.publish-config-basic-row,
.publish-config-fields-row {
  justify-content: flex-start;
  align-items: flex-start;
}

.publish-config-basic-row :deep(.publish-config-basic-col),
.publish-config-fields-row :deep(.publish-config-field-col) {
  flex: 0 0 auto;
  width: auto;
  max-width: none;
}

.publish-config-basic-row :deep(.publish-config-basic-col .el-form-item),
.publish-config-fields-row :deep(.publish-config-field-col .el-form-item) {
  margin-right: 0;
}

.publish-config-basic-row :deep(.publish-config-basic-col) {
  width: min(100%, 430px) !important;
}

.publish-config-basic-row :deep(.publish-config-basic-col--switch) {
  width: min(100%, 260px) !important;
}

.publish-config-basic-row :deep(.publish-config-basic-col--full),
.publish-config-fields-row :deep(.publish-config-field-col--full) {
  flex-basis: 100% !important;
  width: 100% !important;
}

.publish-config-fields-row
  :deep(.publish-config-field-col--full .el-form-item__content > .el-textarea) {
  width: min(100%, 760px);
}

.publish-config-fields-row :deep(.publish-config-field-col) {
  width: min(100%, 430px) !important;
}

.publish-config-workspace {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.publish-config-template-option {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  width: 100%;
  min-width: 0;
  padding: 14px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    box-shadow 0.2s ease;
}

.publish-config-template-option__preview {
  width: 60px;
  height: 60px;
  flex: 0 0 60px;
  overflow: hidden;
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color);
}

.publish-config-template-option__image {
  width: 100%;
  height: 100%;
  cursor: zoom-in;
}

.publish-config-template-option__preview :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.publish-config-template-option__preview-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.publish-config-template-option__main {
  flex: 1;
  min-width: 0;
}

.publish-config-template-option__name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.publish-config-template-option__name {
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 600;
  word-break: break-word;
}

.publish-config-template-option__id,
.publish-config-template-option__meta,
.publish-config-template-option__desc {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.publish-config-template-option__id {
  word-break: break-all;
}

.publish-config-template-option__desc {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.publish-config-template-binding {
  width: min(100%, 760px);
}

.publish-config-template-binding__selected {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: flex-start;
  width: 100%;
}

.publish-config-template-binding__actions {
  display: flex;
  gap: 8px;
  align-items: center;
  padding-top: 14px;
}

.publish-config-template-binding__empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 14px;
  box-sizing: border-box;
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  background: var(--el-fill-color-blank);
}

.publish-config-template-binding__empty-text {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
}

.publish-config-template-picker {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 12px 16px;
  box-sizing: border-box;
}

.publish-config-template-picker__toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.publish-config-template-picker__search {
  width: min(100%, 460px);
}

.publish-config-template-picker__toolbar-actions {
  display: flex;
  gap: 8px;
}

.publish-config-template-picker__body {
  flex: 1;
  min-height: 0;
  background: var(--el-bg-color);
  border-radius: 8px;
  overflow: hidden;
}

.publish-config-template-picker__table {
  :deep(.vxe-cell) {
    line-height: 1.4;
  }

  :deep(.vxe-body--row.row--hover) {
    background: var(--el-fill-color-light);
  }
}

.publish-config-template-table-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 96px;
  height: 96px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color);
}

.publish-config-template-table-preview__image {
  width: 100%;
  height: 100%;
  cursor: zoom-in;
}

.publish-config-template-table-preview :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.publish-config-template-table-preview__placeholder {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

.publish-config-template-table-info {
  min-width: 0;
  padding: 4px 0;
}

.publish-config-template-table-info__name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.publish-config-template-table-info__name {
  color: var(--el-text-color-primary);
  font-weight: 600;
  line-height: 1.4;
  word-break: break-word;
}

.publish-config-template-table-info__id,
.publish-config-template-table-info__desc {
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.publish-config-template-table-info__id {
  word-break: break-all;
}

.publish-config-template-table-info__desc {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.publish-config-template-picker__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
}

.publish-config-template-picker__total {
  margin-right: auto;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.publish-config-panel__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.publish-config-panel__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.3;
}

.publish-config-panel__desc {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.publish-config-panel__image-tip {
  margin-top: 8px;
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 4px;
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.publish-config-panel__image-tip .el-icon {
  margin-top: 2px;
  font-size: 14px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.publish-config-platform__notice {
  margin-bottom: 12px;
}

.publish-config-title-output__code {
  font-family: monospace;
  padding: 2px 8px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
  color: var(--el-text-color-primary);
  font-size: 13px;
}

.publish-config-sku-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.publish-config-sku-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.publish-config-sku-list__item {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
}

.publish-config-sku-list__index {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
  width: 50px;
  flex: 0 0 50px;
}

.publish-config-sku-list__order {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 0 0 auto;
}

.publish-config-sku-list__order-btn {
  width: 22px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 1;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 3px;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
  padding: 0;
}

.publish-config-sku-list__order-btn:hover:not(:disabled) {
  color: var(--el-color-primary);
  background: var(--el-fill-color);
}

.publish-config-sku-list__order-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* 库存区块：空间不够就换行 */
.publish-config-sku-list__stock {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 280px;
}

.publish-config-sku-list__stock .el-radio-group {
  flex-shrink: 0;
}

.publish-config-sku-list__stock-input {
  flex: 0 0 90px;
}

.publish-config-sku-list__stock-sep {
  flex-shrink: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  padding: 0 2px;
}

/* 价格区块 */
.publish-config-sku-list__price {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 400px;
}

.publish-config-sku-list__price .el-radio-group {
  flex-shrink: 0;
}

.publish-config-sku-list__price-input {
  flex: 0 0 90px;
}

.publish-config-sku-list__price-decimal {
  flex: 0 0 120px;
  min-width: 0;
}

.publish-config-sku-list__price-decimal :deep(.el-select__wrapper) {
  flex-wrap: nowrap;
  overflow-x: auto;
  white-space: nowrap;
}

.publish-config-sku-list__price-decimal :deep(.el-select__selected-item) {
  flex-shrink: 0;
  display: inline-flex;
}

.publish-config-sku-list__price-decimal :deep(.el-tag) {
  flex-shrink: 0;
}

/* 拼单价区块 */
.publish-config-sku-list__pdd-group-price {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 320px;
}

.publish-config-sku-list__pdd-group-price .el-radio-group {
  flex-shrink: 0;
}

/* SKU 内数字输入框全局优化 */
.publish-config-sku-list__stock-input :deep(.el-input__wrapper),
.publish-config-sku-list__price-input :deep(.el-input__wrapper) {
  padding: 0 4px 0 8px;
}

.publish-config-sku-list__stock-input :deep(.el-input__inner),
.publish-config-sku-list__price-input :deep(.el-input__inner) {
  padding: 0;
}

/* 图片索引区块 */
.publish-config-sku-list__image-index {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.publish-config-sku-list__image-index-input {
  width: 70px;
}

/* 备注自适应填充 */
.publish-config-sku-list__remark {
  flex: 1 1 80px;
  min-width: 60px;
}

/* 供应商商品选择 */
.publish-config-sku-list__input {
  flex: 1 1 120px;
  min-width: 100px;
}

.publish-config-sku-list__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.publish-config-ai-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.publish-config-panel--ai {
  padding-bottom: 12px;
}

.publish-config-panel--ai .publish-config-ai-grid__main {
  :deep(.el-form-item__content > .el-textarea) {
    flex: 0 0 auto;
    width: min(100%, 680px);
  }
}

.publish-config-ai-grid__editor {
  :deep(.el-form-item__content) {
    display: block;
    align-items: flex-start;
  }
}

.publish-config-title-prompt-picker {
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(100%, 420px);
  margin-bottom: 8px;
}

.publish-config-title-prompt-picker__status {
  color: var(--el-color-success);
  font-size: 12px;
}

:deep(.publish-config-title-prompt-dialog) {
  height: 100vh;
  margin: 0;
  display: flex;
  flex-direction: column;
}

:deep(.publish-config-title-prompt-dialog .el-dialog__header) {
  flex-shrink: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

:deep(.publish-config-title-prompt-dialog .el-dialog__body) {
  flex: 1;
  min-height: 0;
  padding: 16px 20px;
  overflow: hidden;
  background: var(--el-fill-color-light);
}

:deep(.publish-config-title-prompt-dialog .el-dialog__footer) {
  flex-shrink: 0;
  padding: 12px 20px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.publish-config-title-prompt-dialog__toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.publish-config-title-prompt-dialog__toolbar :deep(.el-input) {
  flex: 1;
}

.publish-config-title-prompt-dialog__table {
  height: calc(100% - 52px);
  min-height: 360px;
}

.publish-config-title-prompt-dialog__name {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.publish-config-title-prompt-dialog__desc {
  margin-top: 4px;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.publish-config-title-prompt-dialog__content {
  display: -webkit-box;
  overflow: hidden;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: pre-wrap;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.publish-config-title-prompt-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.publish-config-title-prompt-dialog__footer > span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

@media (max-width: 700px) {
  .publish-config-title-prompt-dialog__toolbar {
    flex-wrap: wrap;
  }

  .publish-config-title-prompt-dialog__toolbar :deep(.el-input) {
    flex-basis: 100%;
  }

  .publish-config-title-prompt-dialog__footer {
    flex-wrap: wrap;
  }
}

.publish-config-field-tip {
  margin: 4px;
  font-size: 10px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}

.publish-config-temu-template-actions {
  display: flex;
  justify-content: flex-start;
  margin-top: 8px;
}

.temu-vendor-products {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.temu-vendor-products__row {
  display: grid;
  grid-template-columns: 32px minmax(220px, 1fr) 150px auto auto auto;
  gap: 8px;
  align-items: center;
}

.temu-vendor-products__index {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: center;
}

.temu-vendor-products__code {
  min-width: 0;
  height: 28px;
  padding: 0 8px;
  overflow: hidden;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 28px;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.publish-config-temu-inspector {
  height: calc(100vh - 72px);
  min-height: 0;
}

.publish-config-field-note {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 18%, transparent);
  color: var(--el-color-primary);
  font-size: 12px;
  line-height: 1.5;

  :global(html.dark) & {
    background: color-mix(in srgb, var(--el-color-primary) 15%, transparent);
    border-color: color-mix(in srgb, var(--el-color-primary) 30%, transparent);
    color: var(--el-color-primary-light-3);
  }
}

.image-suite-header-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.image-suite-count-pill {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);

  :global(html.dark) & {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.1);
  }

  &.is-fixed {
    color: var(--el-color-primary);
    border-color: color-mix(in srgb, var(--el-color-primary) 35%, transparent);
    background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
    font-weight: 500;
  }

  &.is-warning {
    color: var(--el-color-danger);
    border-color: color-mix(in srgb, var(--el-color-danger) 35%, transparent);
    background: color-mix(in srgb, var(--el-color-danger) 10%, transparent);
  }
}

.image-suite-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.image-suite-mode-select {
  width: 146px;
}

.image-suite-workspace {
  display: flex;
  width: 100%;

  &.is-multi {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 9px;
    background: var(--el-bg-color);
    overflow: hidden;

    :global(html.dark) & {
      background: #141417;
      border-color: rgba(255, 255, 255, 0.1);
    }
  }
}

.image-suite-rail {
  width: 272px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);

  :global(html.dark) & {
    background: #18181c;
    border-right-color: rgba(255, 255, 255, 0.09);
  }

  &__toolbar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);

    :global(html.dark) & {
      border-bottom-color: rgba(255, 255, 255, 0.08);
    }
  }
}

.image-suite-filter-group {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--el-fill-color-light);

  :global(html.dark) & {
    background: rgba(255, 255, 255, 0.05);
  }
}

.image-suite-filter-btn {
  height: 24px;
  padding: 0 4px;
  border: none;
  border-radius: 5px;
  background: transparent;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    font-weight: 500;

    :global(html.dark) & {
      background: rgba(255, 255, 255, 0.1);
    }
  }
}

.image-suite-list {
  display: flex;
  flex-direction: column;
  max-height: 620px;
  overflow-y: auto;

  &__empty {
    padding: 24px 12px;
    text-align: center;
    font-size: 12px;
    color: var(--el-text-color-placeholder);
  }
}

.image-suite-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  cursor: pointer;
  transition: background-color 0.12s ease;

  :global(html.dark) & {
    border-bottom-color: rgba(255, 255, 255, 0.05);
  }

  &:hover {
    background: var(--el-fill-color-light);

    :global(html.dark) & {
      background: rgba(255, 255, 255, 0.04);
    }
  }

  &.is-active {
    background: color-mix(in srgb, var(--el-color-primary) 9%, transparent);

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--el-color-primary);
    }

    .image-suite-item__name {
      color: var(--el-color-primary);
      font-weight: 500;
    }

    :global(html.dark) & {
      background: color-mix(in srgb, var(--el-color-primary) 16%, transparent);

      .image-suite-item__name {
        color: var(--el-color-primary-light-3);
      }
    }
  }

  &.is-fixed-selected {
    background: color-mix(in srgb, var(--el-color-primary) 13%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--el-color-primary) 40%, transparent);

    &::before {
      width: 3px;
    }

    :global(html.dark) & {
      background: color-mix(in srgb, var(--el-color-primary) 22%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--el-color-primary) 50%, transparent);
    }
  }

  &.is-disabled {
    .image-suite-item__index,
    .image-suite-item__content {
      opacity: 0.48;
    }
  }

  &__radio {
    width: 13px;
    height: 13px;
    border-radius: 50%;
    border: 1.5px solid var(--el-border-color-darker);
    flex-shrink: 0;
    position: relative;
    transition: border-color 0.12s ease, background-color 0.12s ease;

    &.is-checked {
      border-color: var(--el-color-primary);
      background: var(--el-color-primary);

      &::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #ffffff;
        transform: translate(-50%, -50%);
      }
    }
  }

  &__fixed-badge {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    height: 20px;
    padding: 0 7px;
    border-radius: 5px;
    background: var(--el-color-primary);
    color: #ffffff;
    font-size: 11px;
    font-weight: 500;
    line-height: 1;
  }

  &__index {
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-placeholder);
    flex-shrink: 0;
  }

  &__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__name {
    font-size: 12.5px;
    line-height: 1.35;
    color: var(--el-text-color-primary);
    word-break: break-word;
  }

  &__meta {
    font-size: 11px;
    line-height: 1.25;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__switch {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
  }
}

.image-suite-detail {
  flex: 1;
  min-width: 0;

  .image-suite-workspace.is-multi & {
    padding: 12px 14px;
  }

  &__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--el-border-color-lighter);

    :global(html.dark) & {
      border-bottom-color: rgba(255, 255, 255, 0.08);
    }
  }

  &__bar-left {
    flex: 1;
    min-width: 180px;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__bar-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  &__index {
    font-size: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }
}

.image-suite-name-input {
  flex: 1;
  max-width: 300px;
}

.image-suite-step-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;

  :deep(.el-button) {
    padding: 0 7px;
    margin-left: 0;
  }
}

.image-suite-fixed-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 35%, transparent);
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 500;

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-color-primary);
  }
}

.image-suite-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;

  &__label {
    font-size: 12px;
    color: var(--el-text-color-regular);

    &.is-off {
      color: var(--el-text-color-placeholder);
    }
  }
}

@media (max-width: 960px) {
  .image-suite-workspace.is-multi {
    flex-direction: column;
  }

  .image-suite-rail {
    width: 100%;
    border-right: none;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .image-suite-list {
    max-height: 220px;
  }
}

.template-slot-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.template-slot-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);

  :global(html.dark) & {
    background: rgba(255, 255, 255, 0.03);
    border-color: rgba(255, 255, 255, 0.1);
  }
}

.template-slot-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.template-slot-card__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.template-slot-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 30%, transparent);

  :global(html.dark) & {
    background: color-mix(in srgb, var(--el-color-primary) 20%, transparent);
    border-color: color-mix(in srgb, var(--el-color-primary) 45%, transparent);
    color: var(--el-color-primary-light-3);
  }
}

.template-slot-card__actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.template-slot-card__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--el-border-color-extra-light);

  :global(html.dark) & {
    border-top-color: rgba(255, 255, 255, 0.08);
  }
}

.template-slot-indexes {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.template-slot-indexes__label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.template-slot-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 2px;
}

.template-slot-summary {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.template-config-minimal {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(100%, 760px);

  &__select {
    width: 100%;
  }

  &__textarea :deep(textarea) {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
  }
}

.slot-layer-preview {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  &__card {
    position: relative;
    width: 108px;
    height: 108px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--el-border-color-lighter);
    background: var(--el-fill-color-light);
    cursor: pointer;
    flex-shrink: 0;
    transition: border-color 0.12s ease;

    :global(html.dark) & {
      background: #1c1c21;
      border-color: rgba(255, 255, 255, 0.1);
    }

    &:hover {
      border-color: var(--el-color-primary);
    }
  }

  &__base {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &__overlay {
    position: absolute;
    height: auto;
    pointer-events: none;
    display: block;
  }

  &__badge {
    position: absolute;
    left: 4px;
    top: 4px;
    display: inline-flex;
    align-items: center;
    height: 17px;
    padding: 0 5px;
    border-radius: 4px;
    background: rgba(15, 17, 21, 0.68);
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 500;
    line-height: 1;

    &.is-background {
      background: rgba(16, 185, 129, 0.82);
    }
  }
}

.slot-layer-lightbox {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;

  &__stage {
    position: relative;
    width: 100%;
    max-width: 500px;
    aspect-ratio: 1 / 1;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--el-border-color-lighter);
    background: var(--el-fill-color-light);
  }

  &__nav {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  &__pager {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-secondary);
  }
}

.publish-config-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.publish-config-input-row .el-input {
  width: 260px;
  flex-shrink: 0;
}

.publish-config-input-tip {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
}

.publish-config-url-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
}

.publish-config-url-list__item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: stretch;
  width: 100%;
  max-width: 100%;
}

.publish-config-url-list__input-wrap {
  min-width: 0;
}

.publish-config-url-list__random-tag {
  font-size: 12px;
  color: var(--el-color-warning);
  line-height: 1.4;
}

.publish-config-url-list__candidates {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.publish-config-url-list__candidate {
  position: relative;
  width: 90px;
  height: 90px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
  flex-shrink: 0;
}

.publish-config-url-list__candidate-img {
  width: 100%;
  height: 100%;
  object-fit: contain !important;
  display: block;
}

.publish-config-url-list__candidate-remove {
  position: absolute;
  top: 2px;
  right: 4px;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: 14px;
  line-height: 1;
  border-radius: 50%;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}

.publish-config-url-list__candidate:hover .publish-config-url-list__candidate-remove {
  opacity: 1;
}

.publish-config-url-list__preview {
  width: 100%;
  height: 140px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
  background: var(--el-fill-color-blank);
}

.publish-config-url-list__thumb {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  display: block;
}

.publish-config-field-error {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-danger);
  word-break: break-all;
}

.publish-config-switch {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  justify-content: flex-start;
}

.publish-config-switch__text,
.publish-config-switch__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.publish-config-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.publish-config-dialog__footer-actions {
  display: flex;
  gap: 10px;
  margin-left: auto;
}

@media (max-width: 768px) {
  .publish-config-template-binding__selected,
  .publish-config-template-binding__empty,
  .publish-config-template-picker__toolbar,
  .publish-config-template-picker__footer {
    align-items: stretch;
    flex-direction: column;
  }

  .publish-config-template-binding__selected {
    display: flex;
  }

  .publish-config-template-binding__actions,
  .publish-config-template-picker__toolbar-actions {
    justify-content: flex-start;
  }

  .publish-config-template-picker__search {
    width: 100%;
  }

  .publish-config-template-picker__total {
    margin-right: 0;
  }

  .publish-config-dialog__footer {
    flex-direction: column;
    align-items: stretch;
  }

  .publish-config-dialog__footer-actions {
    justify-content: flex-end;
  }

  .publish-config-temu-inspector {
    height: auto;
    min-height: calc(100vh - 72px);
  }
}


</style>
