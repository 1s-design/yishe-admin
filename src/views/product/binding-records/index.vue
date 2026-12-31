<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="publish-binding-records-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item label="套图ID">
                  <el-input v-model="queryParams.psdSetId" size="small" placeholder="请输入套图ID" clearable />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item label="贴纸ID">
                  <el-input v-model="queryParams.stickerId" size="small" placeholder="请输入贴纸ID" clearable />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--base" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item label="发布配置">
                  <el-select v-model="queryParams.publishConfigId" size="small" placeholder="请选择发布配置" clearable filterable>
                    <el-option v-for="item in publishConfigOptions" :key="item.id" :label="item.name" :value="item.id" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item label="状态">
                  <el-select v-model="queryParams.status" size="small" placeholder="请选择状态" clearable>
                    <el-option label="待处理" value="pending" />
                    <el-option label="成功" value="success" />
                    <el-option label="失败" value="failed" />
                    <el-option label="已过期" value="expired" />
                    <el-option label="已删除" value="deleted" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <div class="list-page-search-form__actions">
              <el-button size="small" type="primary" :icon="Search" :loading="loading" @click="handleSearch">搜索</el-button>
              <el-button size="small" :icon="Refresh" :disabled="loading" @click="resetQuery">重置</el-button>
              <el-button size="small" :icon="Brush" :disabled="loading" @click="openCleanupDialog">清理失效记录</el-button>
              <el-button
                v-if="selectedIds.length > 0"
                size="small"
                type="danger"
                plain
                :icon="Delete"
                :loading="batchDeleting"
                @click="handleBatchDelete"
              >
                批量删除 ({{ selectedIds.length }})
              </el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #table>
        <VxeDataTable
          ref="gridRef"
          :columns="columns"
          :data="dataSource"
          :loading="loading"
          :total="total"
          v-model:page="queryParams.currentPage"
          v-model:limit="queryParams.pageSize"
          fixed-height
          @pagination="getList"
          @selection-change="handleSelectionChange"
        >
          <template #publishConfigDefaultSlot="{ row }">
            <span>{{ publishConfigNameMap[row.publishConfigId] || row.publishConfigId || "-" }}</span>
          </template>

          <template #statusDefaultSlot="{ row }">
            <el-tag :type="getStatusType(row.status)" size="small">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>

          <template #actionDefaultSlot="{ row }">
            <el-button link type="primary" size="small" @click="handleViewDetail(row)">
              详情
            </el-button>
            <el-button link type="danger" size="small" @click="handleDeleteRow(row)">
              删除
            </el-button>
          </template>
        </VxeDataTable>
      </template>
    </ListPageLayout>

    <!-- 清理失效记录弹窗 -->
    <el-dialog
      v-model="cleanupDialogVisible"
      title="清理失效绑定记录"
      width="560px"
      :close-on-click-modal="false"
    >
      <div v-loading="cleanupPreviewLoading" class="cleanup-dialog">
        <div class="cleanup-summary">
          <div class="cleanup-summary__metrics">
            <span>总记录 <strong>{{ cleanupPreview.totalCount }}</strong> 条</span>
            <span class="cleanup-summary__dot">·</span>
            <span>本次预计清理 <strong class="cleanup-summary__highlight">{{ cleanupPreview.matchedCount }}</strong> 条</span>
          </div>
          <el-button link size="small" :icon="Refresh" :disabled="cleanupPreviewLoading" @click="fetchCleanupPreview">
            刷新统计
          </el-button>
        </div>

        <el-checkbox-group v-model="selectedCleanupRules" class="cleanup-rule-list" @change="fetchCleanupPreview">
          <div
            v-for="rule in CLEANUP_RULE_ITEMS"
            :key="rule.key"
            class="cleanup-rule-item"
            @click="toggleCleanupRule(rule.key)"
          >
            <el-checkbox
              :label="rule.key"
              :value="rule.key"
              class="cleanup-rule-item__checkbox"
              @click.stop
            >
              <span />
            </el-checkbox>
            <div class="cleanup-rule-item__body">
              <div class="cleanup-rule-item__title">{{ rule.label }}</div>
              <div class="cleanup-rule-item__desc">{{ rule.desc }}</div>
            </div>
            <span
              class="cleanup-rule-item__count"
              :class="{ 'is-zero': (cleanupPreview.counts[rule.key] || 0) === 0 }"
            >
              {{ cleanupPreview.counts[rule.key] || 0 }} 条
            </span>
          </div>
        </el-checkbox-group>

        <div class="cleanup-note">
          同一条记录命中多项规则时会自动去重，清理后不可恢复。
        </div>
      </div>

      <template #footer>
        <el-button size="small" :disabled="cleanupExecuting" @click="cleanupDialogVisible = false">取消</el-button>
        <el-button
          size="small"
          type="danger"
          :loading="cleanupExecuting"
          :disabled="cleanupPreviewLoading || cleanupPreview.matchedCount === 0 || selectedCleanupRules.length === 0"
          @click="handleExecuteCleanup"
        >
          确认清理 ({{ cleanupPreview.matchedCount }})
        </el-button>
      </template>
    </el-dialog>

    <!-- 详情对话框 -->
    <el-dialog
      v-model="detailDialogVisible"
      title="绑定记录详情"
      width="1000px"
      :close-on-click-modal="false"
    >
      <div v-loading="detailLoading" v-if="detailData" class="detail-content">
        <!-- 图片（贴纸）模块 -->
        <div class="detail-section">
          <div class="detail-section__header">
            <el-icon><Picture /></el-icon>
            <span>图片</span>
          </div>
          <div v-if="detailData.sticker?.id" class="detail-body">
            <div class="detail-body__main">
              <el-image
                v-if="detailData.sticker.url"
                :src="detailData.sticker.url"
                fit="contain"
                class="detail-sticker-img"
                :preview-src-list="[detailData.sticker.url]"
              />
              <div class="detail-body__info">
                <div class="detail-row">
                  <span class="detail-label">名称</span>
                  <span class="detail-value">{{ detailData.sticker.name || "-" }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">ID</span>
                  <span class="detail-value detail-value--mono">{{ detailData.sticker.id }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">尺寸</span>
                  <span class="detail-value">
                    <template v-if="detailData.sticker.width && detailData.sticker.height">
                      {{ detailData.sticker.width }} × {{ detailData.sticker.height }}px
                      <span class="detail-value--sub">({{ detailData.sticker.aspectRatio?.toFixed(2) || '-' }})</span>
                    </template>
                    <template v-else>-</template>
                  </span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">格式</span>
                  <span class="detail-value">{{ detailData.sticker.suffix?.toUpperCase() || '-' }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">文件夹</span>
                  <span class="detail-value">{{ detailData.sticker.folder || '-' }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">属性</span>
                  <span class="detail-value">
                    <el-tag v-if="detailData.sticker.isCustom" size="small" style="margin-right: 4px">自定义</el-tag>
                    <el-tag v-if="detailData.sticker.isCutout" size="small" type="success" style="margin-right: 4px">抠图</el-tag>
                    <el-tag v-if="detailData.sticker.isInfringement" size="small" type="danger">侵权</el-tag>
                    <span v-if="!detailData.sticker.isCustom && !detailData.sticker.isCutout && !detailData.sticker.isInfringement" class="detail-value--sub">普通素材</span>
                  </span>
                </div>
                <div class="detail-row" v-if="detailData.sticker.keywords">
                  <span class="detail-label">关键字</span>
                  <span class="detail-value">{{ detailData.sticker.keywords }}</span>
                </div>
                <div class="detail-row" v-if="detailData.sticker.description">
                  <span class="detail-label">描述</span>
                  <span class="detail-value">{{ detailData.sticker.description }}</span>
                </div>
                <div class="detail-row">
                  <span class="detail-label">创建时间</span>
                  <span class="detail-value detail-value--sub">{{ formatTimestamp(detailData.sticker.createTime) }}</span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="detail-body detail-body--empty">
            <el-tag type="warning" size="small">贴纸信息丢失</el-tag>
          </div>
        </div>

        <!-- PSD模板（套图）模块 -->
        <div class="detail-section">
          <div class="detail-section__header">
            <el-icon><Grid /></el-icon>
            <span>PSD模板</span>
          </div>
          <div v-if="detailData.psdSet?.id" class="detail-body">
            <div class="detail-body__info">
              <div class="detail-row">
                <span class="detail-label">名称</span>
                <span class="detail-value">{{ detailData.psdSet.name || "-" }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">ID</span>
                <span class="detail-value detail-value--mono">{{ detailData.psdSet.id }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">图片数</span>
                <span class="detail-value">{{ detailData.psdSet.imageCount || 0 }} 张</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">状态</span>
                <span class="detail-value">
                  <el-tag size="small" :type="detailData.psdSet.status === 'completed' ? 'success' : detailData.psdSet.status === 'failed' ? 'danger' : 'info'">
                    {{ detailData.psdSet.status || '-' }}
                  </el-tag>
                </span>
              </div>
              <div class="detail-row" v-if="detailData.psdSet.keywords">
                <span class="detail-label">关键字</span>
                <span class="detail-value">{{ detailData.psdSet.keywords }}</span>
              </div>
              <div class="detail-row" v-if="detailData.psdSet.description">
                <span class="detail-label">描述</span>
                <span class="detail-value">{{ detailData.psdSet.description }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">创建时间</span>
                <span class="detail-value detail-value--sub">{{ formatTimestamp(detailData.psdSet.createTime) }}</span>
              </div>
            </div>
          </div>
          <div v-else class="detail-body detail-body--empty">
            <el-tag type="warning" size="small">套图信息丢失</el-tag>
          </div>
        </div>

        <!-- 发布任务模块 -->
        <div class="detail-section">
          <div class="detail-section__header">
            <el-icon><Upload /></el-icon>
            <span>发布任务</span>
          </div>
          <div class="detail-body">
            <div class="detail-body__info">
              <div class="detail-row">
                <span class="detail-label">记录ID</span>
                <span class="detail-value detail-value--mono">{{ detailData.id }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">任务ID</span>
                <span class="detail-value detail-value--mono">{{ detailData.taskId || '-' }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">状态</span>
                <span class="detail-value">
                  <el-tag :type="getStatusType(detailData.status)" size="small">{{ getStatusLabel(detailData.status) }}</el-tag>
                </span>
              </div>
              <div class="detail-row">
                <span class="detail-label">用户ID</span>
                <span class="detail-value">{{ detailData.userId || '-' }}</span>
              </div>

              <div class="detail-divider"></div>

              <div class="detail-row" v-if="detailData.publishConfig?.id">
                <span class="detail-label">发布配置</span>
                <span class="detail-value">
                  {{ detailData.publishConfig.name }}
                  <el-tag size="small" type="info" style="margin-left: 6px">{{ detailData.publishConfig.platform }}</el-tag>
                  <el-tag size="small" style="margin-left: 4px">{{ detailData.publishConfig.taskType }}</el-tag>
                </span>
              </div>
              <div class="detail-row" v-else>
                <span class="detail-label">发布配置</span>
                <span class="detail-value"><el-tag type="warning" size="small">配置信息丢失</el-tag></span>
              </div>
              <div class="detail-row" v-if="detailData.publishConfig?.description">
                <span class="detail-label">配置描述</span>
                <span class="detail-value">{{ detailData.publishConfig.description }}</span>
              </div>

              <div class="detail-divider" v-if="detailData.resultMessage || detailData.errorInfo"></div>

              <div class="detail-row" v-if="detailData.resultMessage">
                <span class="detail-label">结果</span>
                <span class="detail-value">{{ detailData.resultMessage }}</span>
              </div>
              <div class="detail-row" v-if="detailData.errorInfo">
                <span class="detail-label">错误</span>
                <span class="detail-value detail-value--error">{{ detailData.errorInfo }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">记录时间</span>
                <span class="detail-value detail-value--sub">{{ formatTimestamp(detailData.createTime) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <el-empty v-else-if="!detailLoading" description="暂无数据" />
    </el-dialog>
  </ContentWrap>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from "vue";
import { formatTimestamp } from "@/common/date";
import { defaultSortingValue } from "@/common/sort";
import { ElMessage, ElMessageBox } from "element-plus";
import { Search, Refresh, Picture, Grid, Upload, Delete, Brush } from "@element-plus/icons-vue";
import {
  podPublishImageBindingApi,
  type CleanupBindingRuleKey,
  type CleanupBindingPreviewResult,
} from "@/api/podPublishImageBinding";
import VxeDataTable from "@/components/VxeDataTable/index.vue";
import ListPageLayout from "@/components/ListPageLayout/index.vue";
import ContentWrap from "@/components/ContentWrap/src/ContentWrap.vue";

const CLEANUP_RULE_ITEMS: Array<{
  key: CleanupBindingRuleKey;
  label: string;
  desc: string;
}> = [
  {
    key: "missingPublishConfig",
    label: "关联发布配置已删除",
    desc: "绑定的发布配置已不存在",
  },
  {
    key: "missingSticker",
    label: "关联原图已删除或为空",
    desc: "素材库中已找不到对应的原始贴纸",
  },
  {
    key: "failedOrEnded",
    label: "失败 / 已过期 / 已删除状态",
    desc: "历史失败或已作废的绑定痕迹",
  },
  {
    key: "stalePending",
    label: "僵尸待处理记录",
    desc: "状态为待处理，但关联任务已删除或已失败",
  },
  {
    key: "missingPsdSetNonSuccess",
    label: "关联套图已删除（仅非成功）",
    desc: "套图已删且未发布成功，不影响已上架去重",
  },
  {
    key: "inactivePublishConfig",
    label: "关联发布配置已停用",
    desc: "对应发布配置当前处于停用状态（按需勾选）",
  },
];

const DEFAULT_CLEANUP_RULES: CleanupBindingRuleKey[] = [
  "missingPublishConfig",
  "missingSticker",
  "failedOrEnded",
  "stalePending",
  "missingPsdSetNonSuccess",
];

const queryParams = reactive({
  currentPage: 1,
  pageSize: 20,
  sortingFields: defaultSortingValue(),
  psdSetId: "",
  stickerId: "",
  publishConfigId: "",
  status: "",
});

const gridRef = ref();

const columns = [
  { type: "checkbox", width: 44, align: "center" },
  { title: "套图ID", field: "psdSetId", minWidth: 180 },
  { title: "贴纸ID", field: "stickerId", minWidth: 180 },
  { title: "发布配置", field: "publishConfigId", minWidth: 200, slots: { default: "publishConfigDefaultSlot" } },
  { title: "任务ID", field: "taskId", minWidth: 180 },
  { title: "状态", field: "status", width: 100, slots: { default: "statusDefaultSlot" } },
  { title: "创建时间", field: "createTime", width: 170, formatter: ({ cellValue }) => formatTimestamp(cellValue) },
  { title: "更新时间", field: "updateTime", width: 170, formatter: ({ cellValue }) => formatTimestamp(cellValue) },
  { title: "操作", width: 120, fixed: "right", slots: { default: "actionDefaultSlot" } },
];

const dataSource = ref<any[]>([]);
const loading = ref(false);
const total = ref(0);
const publishConfigOptions = ref<any[]>([]);
const selectedIds = ref<string[]>([]);
const batchDeleting = ref(false);

const publishConfigNameMap = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  for (const item of publishConfigOptions.value) {
    if (item?.id && item?.name) {
      map[item.id] = item.name;
    }
  }
  return map;
});

function handleSelectionChange(records: any[]) {
  selectedIds.value = records.map((item: any) => item.id).filter(Boolean);
}

async function getList() {
  loading.value = true;
  try {
    const res = await podPublishImageBindingApi.page({
      currentPage: queryParams.currentPage,
      pageSize: queryParams.pageSize,
      psdSetId: queryParams.psdSetId,
      stickerId: queryParams.stickerId,
      publishConfigId: queryParams.publishConfigId,
      status: queryParams.status,
    });
    dataSource.value = res.list || [];
    total.value = res.total || 0;
    selectedIds.value = [];
    gridRef.value?.clearCheckboxRow?.();
  } catch (error) {
    ElMessage.error("获取列表失败");
    dataSource.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

async function getPublishConfigOptions() {
  try {
    const res = await podPublishImageBindingApi.getPublishConfigOptions();
    publishConfigOptions.value = res || [];
  } catch (error) {
    publishConfigOptions.value = [];
  }
}

const handleSearch = () => {
  queryParams.currentPage = 1;
  getList();
};

const resetQuery = () => {
  queryParams.currentPage = 1;
  queryParams.psdSetId = "";
  queryParams.stickerId = "";
  queryParams.publishConfigId = "";
  queryParams.status = "";
  queryParams.sortingFields = defaultSortingValue();
  getList();
};

function getStatusType(status: string) {
  switch (status) {
    case "success": return "success";
    case "failed": return "danger";
    case "expired": return "warning";
    case "deleted": return "info";
    default: return "";
  }
}

function getStatusLabel(status: string) {
  switch (status) {
    case "pending": return "待处理";
    case "success": return "成功";
    case "failed": return "失败";
    case "expired": return "已过期";
    case "deleted": return "已删除";
    default: return status;
  }
}

// 单条删除 & 批量删除
async function handleDeleteRow(row: any) {
  try {
    await ElMessageBox.confirm("确认删除这条发布绑定记录？删除后不可恢复。", "删除确认", {
      type: "warning",
      confirmButtonText: "删除",
      cancelButtonText: "取消",
    });
    const res = await podPublishImageBindingApi.deleteOne(row.id);
    ElMessage.success(`已删除 ${res?.deletedCount ?? 1} 条记录`);
    getList();
  } catch (error) {
    if (error !== "cancel" && error !== "close") {
      ElMessage.error("删除失败");
    }
  }
}

async function handleBatchDelete() {
  if (!selectedIds.value.length) return;
  try {
    await ElMessageBox.confirm(
      `确认删除已勾选的 ${selectedIds.value.length} 条发布绑定记录？删除后不可恢复。`,
      "批量删除",
      {
        type: "warning",
        confirmButtonText: "删除",
        cancelButtonText: "取消",
      },
    );
    batchDeleting.value = true;
    const res = await podPublishImageBindingApi.batchDelete(selectedIds.value);
    ElMessage.success(`已删除 ${res?.deletedCount ?? selectedIds.value.length} 条记录`);
    getList();
  } catch (error) {
    if (error !== "cancel" && error !== "close") {
      ElMessage.error("批量删除失败");
    }
  } finally {
    batchDeleting.value = false;
  }
}

// 清理失效记录弹窗
const cleanupDialogVisible = ref(false);
const cleanupPreviewLoading = ref(false);
const cleanupExecuting = ref(false);
const selectedCleanupRules = ref<CleanupBindingRuleKey[]>([...DEFAULT_CLEANUP_RULES]);
const cleanupPreview = reactive<CleanupBindingPreviewResult>({
  totalCount: 0,
  matchedCount: 0,
  selectedRules: [...DEFAULT_CLEANUP_RULES],
  counts: {
    missingPublishConfig: 0,
    missingSticker: 0,
    failedOrEnded: 0,
    stalePending: 0,
    missingPsdSetNonSuccess: 0,
    inactivePublishConfig: 0,
  },
});

async function fetchCleanupPreview() {
  cleanupPreviewLoading.value = true;
  try {
    const res = await podPublishImageBindingApi.previewCleanup(selectedCleanupRules.value);
    cleanupPreview.totalCount = res?.totalCount ?? 0;
    cleanupPreview.matchedCount = res?.matchedCount ?? 0;
    cleanupPreview.counts = {
      missingPublishConfig: res?.counts?.missingPublishConfig ?? 0,
      missingSticker: res?.counts?.missingSticker ?? 0,
      failedOrEnded: res?.counts?.failedOrEnded ?? 0,
      stalePending: res?.counts?.stalePending ?? 0,
      missingPsdSetNonSuccess: res?.counts?.missingPsdSetNonSuccess ?? 0,
      inactivePublishConfig: res?.counts?.inactivePublishConfig ?? 0,
    };
  } catch (error) {
    ElMessage.error("获取失效记录统计失败");
  } finally {
    cleanupPreviewLoading.value = false;
  }
}

function openCleanupDialog() {
  selectedCleanupRules.value = [...DEFAULT_CLEANUP_RULES];
  cleanupDialogVisible.value = true;
  fetchCleanupPreview();
}

function toggleCleanupRule(ruleKey: CleanupBindingRuleKey) {
  const index = selectedCleanupRules.value.indexOf(ruleKey);
  if (index >= 0) {
    selectedCleanupRules.value.splice(index, 1);
  } else {
    selectedCleanupRules.value.push(ruleKey);
  }
  fetchCleanupPreview();
}

async function handleExecuteCleanup() {
  if (!selectedCleanupRules.value.length || cleanupPreview.matchedCount === 0) return;
  try {
    await ElMessageBox.confirm(
      `即将永久删除 ${cleanupPreview.matchedCount} 条失效发布绑定记录，确认继续？`,
      "确认清理",
      {
        type: "warning",
        confirmButtonText: "确认清理",
        cancelButtonText: "取消",
      },
    );
    cleanupExecuting.value = true;
    const res = await podPublishImageBindingApi.executeCleanup(selectedCleanupRules.value);
    ElMessage.success(`清理完成，共删除 ${res?.deletedCount ?? 0} 条记录`);
    cleanupDialogVisible.value = false;
    queryParams.currentPage = 1;
    getList();
  } catch (error) {
    if (error !== "cancel" && error !== "close") {
      ElMessage.error("清理失败");
    }
  } finally {
    cleanupExecuting.value = false;
  }
}

// 详情对话框
const detailDialogVisible = ref(false);
const detailLoading = ref(false);
const detailData = ref<any>(null);

async function handleViewDetail(row: any) {
  detailDialogVisible.value = true;
  detailLoading.value = true;
  try {
    const res = await podPublishImageBindingApi.getDetail(row.id);
    detailData.value = res;
  } catch (error) {
    ElMessage.error("获取详情失败");
    detailData.value = null;
  } finally {
    detailLoading.value = false;
  }
}

onMounted(() => {
  getList();
  getPublishConfigOptions();
});
</script>

<style scoped lang="less">
:deep(.publish-binding-records-page) {
  gap: 10px;
  padding: 8px 0 0;
}

:deep(.publish-binding-records-page .list-page-layout__main) {
  gap: 10px;
}

:deep(.publish-binding-records-page .list-page-filter--flat) {
  padding-bottom: 10px;
}

.cleanup-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cleanup-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  font-size: 13px;
  color: var(--el-text-color-regular);

  &__metrics {
    display: flex;
    align-items: center;
    gap: 8px;

    strong {
      font-weight: 600;
      color: var(--el-text-color-primary);
      font-variant-numeric: tabular-nums;
    }
  }

  &__dot {
    color: var(--el-text-color-placeholder);
  }

  &__highlight {
    color: var(--el-color-danger) !important;
  }
}

.cleanup-rule-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
}

.cleanup-rule-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  cursor: pointer;
  transition: background-color 0.15s ease;

  &:not(:last-child) {
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  &:hover {
    background: var(--el-fill-color-lighter);
  }

  &__checkbox {
    height: auto;
    margin-right: 0;
  }

  &__body {
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-size: 13px;
    font-weight: 500;
    color: var(--el-text-color-primary);
    line-height: 1.4;
  }

  &__desc {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    line-height: 1.4;
    margin-top: 2px;
  }

  &__count {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-primary);
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--el-fill-color-light);

    &.is-zero {
      color: var(--el-text-color-placeholder);
      background: transparent;
    }
  }
}

.cleanup-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail-content {
  max-height: 70vh;
  overflow-y: auto;
  padding-right: 4px;
}

.detail-section {
  margin-bottom: 16px;
  background: var(--el-bg-color-page);
  border-radius: 6px;

  &:last-child {
    margin-bottom: 0;
  }

  &__header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 14px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-regular);

    .el-icon {
      font-size: 15px;
      color: var(--el-color-primary);
    }
  }
}

.detail-body {
  padding: 8px 14px 14px;

  &__main {
    display: flex;
    gap: 16px;
  }

  &__info {
    flex: 1;
    min-width: 0;
  }

  &--empty {
    padding: 16px;
    text-align: center;
  }
}

.detail-sticker-img {
  width: 140px;
  height: 140px;
  flex-shrink: 0;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  cursor: pointer;
}

.detail-row {
  display: flex;
  align-items: baseline;
  padding: 5px 0;
  font-size: 13px;
  line-height: 1.5;

  &:not(:last-child) {
    border-bottom: 1px dashed var(--el-border-color-lighter);
  }
}

.detail-label {
  flex-shrink: 0;
  width: 70px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.detail-value {
  flex: 1;
  min-width: 0;
  color: var(--el-text-color-primary);
  word-break: break-all;

  &--mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &--sub {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &--error {
    color: var(--el-color-danger);
  }
}

.detail-divider {
  margin: 8px 0;
  border-top: 1px dashed var(--el-border-color-lighter);
}
</style>
