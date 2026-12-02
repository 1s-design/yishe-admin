<template>
  <div class="chapter-panel">
    <!-- 单行紧凑筛选与操作栏 -->
    <div class="dd-toolbar">
      <div class="dd-toolbar__left">
        <div class="dd-mode-seg" role="tablist">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="dd-mode-seg__btn"
            :class="{ 'is-active': activeTab === tab.key }"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <el-input
          v-model="keyword"
          :placeholder="activeTab === 'search' ? '输入搜索词，如：鼠标垫' : '输入类目词，如：鼠标垫'"
          size="small"
          clearable
          class="dd-keyword-input"
          @keyup.enter="loadData"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>

        <div class="dd-num-field">
          <span class="dd-num-field__label">第</span>
          <el-input-number
            v-model="pageNo"
            :min="1"
            :max="999"
            size="small"
            controls-position="right"
            class="dd-num-input"
          />
          <span class="dd-num-field__label">页</span>
        </div>

        <div class="dd-num-field">
          <el-input-number
            v-model="pageSize"
            :min="5"
            :max="50"
            size="small"
            controls-position="right"
            class="dd-num-input"
          />
          <span class="dd-num-field__label">条/页</span>
        </div>

        <el-button
          type="primary"
          size="small"
          class="dd-run-btn"
          :loading="loading"
          @click="loadData"
        >
          {{ loading ? "采集中..." : "开始采集" }}
        </el-button>
      </div>

      <div class="dd-toolbar__right">
        <el-button
          size="small"
          class="dd-util-btn"
          :disabled="!filteredData.length"
          :icon="CopyDocument"
          @click="copyAllTitles"
        >
          复制标题
        </el-button>
        <el-button
          size="small"
          class="dd-util-btn"
          :disabled="!data.length"
          @click="showJson = true"
        >
          原始 JSON
        </el-button>
        <el-button
          size="small"
          class="dd-util-btn"
          :disabled="!data.length"
          :icon="Download"
          @click="exportJson"
        >
          导出
        </el-button>
      </div>
    </div>

    <!-- 结果元信息与本地快筛条 -->
    <div v-if="data.length" class="dd-meta-bar">
      <div class="dd-meta-bar__info">
        <span class="dd-meta-pill">
          当前 <strong>{{ filteredData.length }}</strong> 条
          <template v-if="totalCount && totalCount !== data.length"> / 共 {{ totalCount }} 条</template>
        </span>
        <span v-if="isChannelTab && matchedCategory?.path" class="dd-meta-cat">
          类目：{{ matchedCategory.path }}
        </span>
        <span v-if="capturedAt" class="dd-meta-time">
          采集于 {{ formatTime(capturedAt) }}
        </span>
      </div>
      <el-input
        v-model="localFilter"
        size="small"
        clearable
        placeholder="结果内筛选商品名 / 标签 / 热卖..."
        class="dd-local-filter"
      />
    </div>

    <!-- 错误提示 -->
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="dd-alert"
    />

    <!-- 空态 -->
    <div v-else-if="!loading && !data.length" class="dd-empty">
      <div class="dd-empty__title">
        {{ activeTab === "search" ? "输入商品关键词，一键拉取抖店商机线索" : "输入类目关键词，拉取潜力爆品与抖音热词" }}
      </div>
      <div class="dd-empty__hints">
        <span>快捷示例：</span>
        <button
          v-for="sample in sampleKeywords"
          :key="sample"
          type="button"
          class="dd-sample-chip"
          @click="applySample(sample)"
        >
          {{ sample }}
        </button>
      </div>
    </div>

    <!-- 紧凑高密度数据表 -->
    <div v-else class="dd-table-shell">
      <el-table
        v-loading="loading"
        :data="filteredData"
        size="small"
        class="dd-table"
        :header-cell-style="{ background: 'var(--el-fill-color-lighter)', color: 'var(--el-text-color-secondary)', fontWeight: 500, fontSize: '12px' }"
      >
        <el-table-column type="index" label="#" width="44" align="center" />

        <el-table-column label="商品与类目" min-width="360">
          <template #default="{ row }">
            <div class="clue-product">
              <el-image
                :src="row.clue_detail?.product_pic_url"
                fit="cover"
                class="clue-product__img"
                :preview-src-list="[row.clue_detail?.product_pic_url]"
                preview-teleported
              />
              <div class="clue-product__info">
                <div class="clue-product__title-row">
                  <span class="clue-product__name">{{ row.clue_detail?.name || "-" }}</span>
                  <button
                    v-if="row.clue_detail?.name"
                    type="button"
                    class="copy-inline-btn"
                    title="复制商品标题"
                    @click="copyText(row.clue_detail.name)"
                  >
                    <el-icon><CopyDocument /></el-icon>
                  </button>
                </div>
                <div v-if="(row.clue_detail?.category_path || []).length" class="clue-product__cats">
                  {{ (row.clue_detail?.category_path || []).join(" / ") }}
                </div>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="推荐理由 / 卖点标签" min-width="190">
          <template #default="{ row }">
            <div class="label-list" :title="labelTitle(row.clue_detail)">
              <span
                v-for="l in labelNames(row.clue_detail)"
                :key="l"
                class="flat-badge flat-badge--amber"
              >
                {{ l }}
              </span>
              <span v-if="!labelNames(row.clue_detail).length" class="dim">-</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="同款热卖标题" min-width="300">
          <template #default="{ row }">
            <div v-if="hotSaleNames(row).length" class="hotsale-list">
              <div
                v-for="(name, idx) in hotSaleNames(row)"
                :key="`${idx}-${name}`"
                class="hotsale-item"
              >
                <span class="hotsale-item__text">{{ name }}</span>
                <button
                  type="button"
                  class="copy-inline-btn"
                  title="复制同款标题"
                  @click="copyText(name)"
                >
                  <el-icon><CopyDocument /></el-icon>
                </button>
              </div>
            </div>
            <span v-else class="dim">-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 原始 JSON 弹窗 -->
    <el-dialog v-model="showJson" title="原始采集结果 (JSON)" width="72%" destroy-on-close>
      <template #header>
        <div class="json-dialog-head">
          <span>原始采集结果 (JSON)</span>
          <el-button size="small" :icon="CopyDocument" @click="copyText(JSON.stringify(data, null, 2))">
            复制全部 JSON
          </el-button>
        </div>
      </template>
      <pre class="json-pre">{{ JSON.stringify(data, null, 2) }}</pre>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { CopyDocument, Download, Search } from "@element-plus/icons-vue";
import {
  ElAlert,
  ElButton,
  ElDialog,
  ElIcon,
  ElImage,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElTable,
  ElTableColumn,
} from "element-plus";
import { collectDoudianOpportunity, collectDoudianSearch } from "@/api/external/toolkit";

const props = defineProps<{ clientId: string; profileId?: string }>();

const tabs = [
  { key: "search", label: "商机搜索" },
  { key: "all_product", label: "跟潜力爆品" },
  { key: "all_word", label: "追抖音热词" },
];

const sampleKeywords = ["鼠标垫", "桌垫", "手机壳", "冰箱贴", "帆布包"];

const activeTab = ref("search");
const isChannelTab = computed(() => activeTab.value !== "search");
const keyword = ref("");
const localFilter = ref("");
const pageNo = ref(1);
const pageSize = ref(21);
const loading = ref(false);
const error = ref("");
const data = ref<any[]>([]);
const totalCount = ref<number>(0);
const matchedCategory = ref<any>(null);
const capturedAt = ref<string>("");
const showJson = ref(false);

const filteredData = computed(() => {
  const q = localFilter.value.trim().toLowerCase();
  if (!q) return data.value;
  return data.value.filter((row) => {
    const name = String(row?.clue_detail?.name || "").toLowerCase();
    const cats = (row?.clue_detail?.category_path || []).join(" ").toLowerCase();
    const labels = labelNames(row?.clue_detail).join(" ").toLowerCase();
    const hotSales = hotSaleNames(row).join(" ").toLowerCase();
    return name.includes(q) || cats.includes(q) || labels.includes(q) || hotSales.includes(q);
  });
});

function labelNames(cd: any): string[] {
  return (cd?.clue_label_list || []).map((l: any) => l?.label_name).filter(Boolean);
}

function labelTitle(cd: any) {
  return (cd?.clue_label_list || [])
    .map((l: any) => l?.top_rank_label_hover_text || l?.label_name)
    .filter(Boolean)
    .join("；");
}

function hotSaleNames(row: any): string[] {
  return (row?.hot_sale_products || []).map((p: any) => p?.prod_name).filter(Boolean);
}

function formatTime(iso: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString();
}

async function copyText(text: string) {
  const val = String(text || "").trim();
  if (!val) return;
  try {
    await navigator.clipboard.writeText(val);
    ElMessage.success("已复制到剪贴板");
  } catch {
    ElMessage.warning("复制失败，请手动选中复制");
  }
}

function copyAllTitles() {
  const titles = filteredData.value
    .map((row) => String(row?.clue_detail?.name || "").trim())
    .filter(Boolean);
  if (!titles.length) return;
  void copyText(titles.join("\n"));
}

function applySample(sample: string) {
  keyword.value = sample;
  void loadData();
}

function extractResult(raw: any): any {
  if (!raw) return {};
  const inner = raw?.data;
  let v = raw;
  if (
    inner &&
    typeof inner === "object" &&
    !Array.isArray(inner) &&
    ("data" in inner || "error" in inner || "success" in inner)
  ) {
    v = inner;
  } else {
    v = raw?.result ?? raw?.actionResult ?? raw?.data?.result ?? raw;
  }
  if (v && typeof v === "object") return v;
  return {};
}

async function loadData() {
  loading.value = true;
  error.value = "";
  try {
    if (!keyword.value.trim()) {
      error.value =
        activeTab.value === "search"
          ? "请输入搜索词（如：鼠标垫）"
          : "请输入类目关键词（如：鼠标垫）";
      return;
    }
    const res =
      activeTab.value === "search"
        ? await collectDoudianSearch(props.clientId, {
            keyword: keyword.value.trim(),
            page: pageNo.value,
            pageSize: pageSize.value,
            profileId: props.profileId,
          })
        : await collectDoudianOpportunity(props.clientId, {
            channel: activeTab.value as any,
            keyword: keyword.value.trim(),
            page: pageNo.value,
            pageSize: pageSize.value,
            profileId: props.profileId,
          });

    const parsed = extractResult(res);

    if (parsed.error) {
      error.value = `采集接口返回错误：${parsed.error}`;
      data.value = [];
      totalCount.value = 0;
      matchedCategory.value = null;
    } else if (parsed.data) {
      data.value = Array.isArray(parsed.data) ? parsed.data : [];
      totalCount.value = Number(parsed.count) || data.value.length;
      matchedCategory.value = parsed.matchedCategory || null;
      capturedAt.value = new Date().toISOString();
    } else if (parsed.success === false) {
      error.value = parsed.message || "采集失败（success=false）";
      data.value = [];
      totalCount.value = 0;
      matchedCategory.value = parsed.matchedCategory || null;
    } else {
      error.value = `返回结构异常，keys: ${parsed ? Object.keys(parsed).join(",") : "null"}`;
      data.value = [];
      totalCount.value = 0;
      matchedCategory.value = null;
    }
  } catch (e: any) {
    error.value = e?.message || "采集失败";
  } finally {
    loading.value = false;
  }
}

function exportJson() {
  const blob = new Blob([JSON.stringify(data.value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `doudian-${activeTab.value}-${keyword.value || "data"}-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

watch(activeTab, () => {
  data.value = [];
  localFilter.value = "";
  error.value = "";
  totalCount.value = 0;
  matchedCategory.value = null;
});
</script>

<style scoped lang="scss">
.chapter-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dd-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.dd-toolbar__left,
.dd-toolbar__right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dd-mode-seg {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  gap: 2px;
}

.dd-mode-seg__btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  height: 24px;
  padding: 0 10px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    border-color: var(--el-border-color-light);
  }
}

.dd-keyword-input {
  width: 220px;

  :deep(.el-input__wrapper) {
    height: 28px;
    border-radius: 6px;
  }
}

.dd-num-field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dd-num-field__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.dd-num-input {
  width: 72px;

  :deep(.el-input__wrapper) {
    height: 28px;
    border-radius: 6px;
  }
}

.dd-run-btn,
.dd-util-btn {
  height: 28px;
  border-radius: 6px;
  font-size: 12px;
}

.dd-meta-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 10px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dd-meta-bar__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.dd-meta-pill strong {
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.dd-meta-cat {
  color: var(--el-text-color-regular);
}

.dd-local-filter {
  width: 220px;

  :deep(.el-input__wrapper) {
    height: 26px;
    border-radius: 5px;
    background: var(--el-bg-color);
  }
}

.dd-alert {
  border-radius: 6px;
}

.dd-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 52px 20px;
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  background: var(--el-fill-color-blank);
}

.dd-empty__title {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.dd-empty__hints {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dd-sample-chip {
  appearance: none;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1;
  padding: 5px 10px;
  border-radius: 4px;
  cursor: pointer;

  &:hover {
    border-color: var(--el-color-primary);
    color: var(--el-color-primary);
  }
}

.dd-table-shell {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
}

.dd-table {
  width: 100%;

  :deep(.el-table__cell) {
    padding: 8px 0;
    vertical-align: top;
  }
}

.clue-product {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.clue-product__img {
  width: 48px;
  height: 48px;
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
  background: var(--el-fill-color-lighter);
}

.clue-product__info {
  min-width: 0;
  flex: 1;
  user-select: text;
}

.clue-product__title-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.clue-product__name {
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.45;
  color: var(--el-text-color-primary);
  word-break: break-word;
}

.clue-product__cats {
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  margin-top: 3px;
  line-height: 1.4;
}

.label-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  user-select: text;
}

.flat-badge {
  display: inline-block;
  font-size: 11.5px;
  line-height: 1.3;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid transparent;

  &--amber {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
    border-color: var(--el-color-warning-light-7);
  }
}

.hotsale-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  user-select: text;
}

.hotsale-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  padding: 3px 6px;
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}

.hotsale-item__text {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-regular);
  word-break: break-word;
}

.copy-inline-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--el-text-color-placeholder);
  padding: 2px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  border-radius: 4px;

  &:hover {
    color: var(--el-color-primary);
    background: var(--el-fill-color);
  }
}

.dim {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

.json-dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: 24px;
  font-size: 14px;
  font-weight: 600;
}

.json-pre {
  max-height: 62vh;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  padding: 12px 14px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-all;
  user-select: text;
}
</style>
