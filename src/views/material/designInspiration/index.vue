<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="design-inspiration-page">
      <template #filter>
        <!-- 轻量工位状态摘要条 -->
        <div class="station-summary-bar">
          <div class="station-summary-left">
            <span class="station-live-pill" :class="{ 'is-active': stats.onlineStations > 0 }">
              <span class="station-dot" :class="{ 'is-active': stats.onlineStations > 0 }"></span>
              在线工位 <strong>{{ stats.onlineStations }}</strong>
            </span>
            <span class="station-metric">制作中 <strong>{{ stats.activeJobs }}</strong></span>
            <span class="station-metric">今日产出 <strong>{{ stats.todayCompleted }}</strong></span>
            <span class="station-metric is-success">已入库 <strong>{{ stats.todayApproved }}</strong></span>
            <span class="station-metric">通过率 <strong>{{ stats.approvalRate }}%</strong></span>
          </div>
          <el-button link size="small" :icon="Refresh" @click="fetchStats">刷新</el-button>
        </div>

        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="10" :lg="8">
                <el-form-item label="关键词">
                  <el-input
                    v-model="queryParams.keyword"
                    size="small"
                    clearable
                    placeholder="搜索标题、描述、标签或分类"
                    @keyup.enter="handleSearch"
                    @clear="handleSearch"
                  >
                    <template #prefix>
                      <el-icon><Search /></el-icon>
                    </template>
                  </el-input>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="7" :lg="4">
                <el-form-item label="分类">
                  <el-input
                    v-model="queryParams.category"
                    size="small"
                    clearable
                    placeholder="全部分类"
                    @keyup.enter="handleSearch"
                    @clear="handleSearch"
                  />
                </el-form-item>
              </el-col>
            </el-row>

            <div class="list-page-search-form__actions">
              <el-button
                size="small"
                type="primary"
                :icon="Search"
                :loading="loading"
                @click="handleSearch"
              >
                搜索
              </el-button>
              <el-button size="small" :disabled="loading" @click="handleReset">重置</el-button>
              <el-button size="small" type="primary" :icon="Plus" @click="handleAdd">
                记录灵感
              </el-button>
              <el-button
                v-if="ids.length > 0"
                size="small"
                type="danger"
                :icon="Delete"
                :loading="deleteLoading"
                @click="handleDelete(null)"
              >
                删除选中 ({{ ids.length }})
              </el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #table>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat"
        >
          <div class="list-page-table-panel__body">
            <!-- 桌面端精简表格视图（6 列核心信息） -->
            <div v-if="!isMobile" class="common-table">
              <vxe-grid
                v-bind="gridOptions"
                :max-height="gridOptions.maxHeight"
                :data="dataSource"
                :loading="loading"
                @checkbox-change="checkboxChange"
                @checkbox-all="checkboxAllChange"
              >
                <template #imagesSlot="{ row }">
                  <div v-if="row.images?.length" class="thumb-cell">
                    <el-image lazy
                      :src="getFastPreviewImageUrl(row.images[0], { width: 160 }) || (row.images[0])"
                      :preview-src-list="row.images"
                      preview-teleported
                      fit="cover"
                      class="thumb-cover"
                    />
                    <span v-if="row.images.length > 1" class="thumb-count">
                      +{{ row.images.length - 1 }}
                    </span>
                  </div>
                  <span v-else class="text-placeholder">无图</span>
                </template>

                <template #summarySlot="{ row }">
                  <div class="inspiration-summary">
                    <div class="inspiration-summary__head">
                      <span
                        class="inspiration-summary__title"
                        :class="{ 'is-empty': !row.title }"
                      >
                        {{ row.title || "未命名灵感" }}
                      </span>
                      <el-tag
                        v-if="row.category"
                        size="small"
                        effect="plain"
                        class="inspiration-summary__cat"
                      >
                        {{ row.category }}
                      </el-tag>
                      <span v-if="row.sizeHint" class="inspiration-summary__size">
                        {{ row.sizeHint }}
                      </span>
                    </div>

                    <div v-if="row.content" class="inspiration-summary__desc">
                      {{ row.content }}
                    </div>

                    <div v-if="row.keywords?.length" class="inspiration-summary__tags">
                      <span
                        v-for="tag in row.keywords.slice(0, 6)"
                        :key="tag"
                        class="inspiration-tag-chip"
                      >
                        #{{ tag }}
                      </span>
                      <span v-if="row.keywords.length > 6" class="inspiration-tag-more">
                        +{{ row.keywords.length - 6 }}
                      </span>
                    </div>
                  </div>
                </template>

                <template #productionSlot="{ row }">
                  <div class="production-cell">
                    <div class="production-status-row">
                      <el-tag
                        v-if="row.status === 'producing'"
                        type="success"
                        size="small"
                        effect="dark"
                      >
                        <span class="mini-pulse-dot"></span> 制作中
                      </el-tag>
                      <el-tag
                        v-else-if="row.status === 'done'"
                        type="info"
                        size="small"
                        effect="plain"
                      >
                        已达标
                      </el-tag>
                      <el-tag v-else size="small" type="info" effect="light">
                        待排产
                      </el-tag>
                      <el-switch
                        v-model="row.autoEnabled"
                        size="small"
                        :loading="row._switchLoading"
                        inline-prompt
                        active-text="挂机"
                        inactive-text="停"
                        @change="(val: boolean) => handleToggleAutoEnabled(row, val)"
                      />
                    </div>
                    <div class="production-progress-row">
                      <span class="progress-text">
                        <template v-if="row.targetCount">
                          已产 {{ row.approvedCount || 0 }}/{{ row.targetCount }} 款
                        </template>
                        <template v-else>
                          持续变体 ({{ row.approvedCount || 0 }} 款)
                        </template>
                      </span>
                      <el-button
                        type="primary"
                        link
                        size="small"
                        class="history-btn"
                        @click.stop="openJobHistory(row)"
                      >
                        流水
                      </el-button>
                    </div>
                  </div>
                </template>

                <template #operationDefaultSlot="{ row }">
                  <div class="flex justify-start">
                    <el-dropdown :persistent="false" class="operation-dropdown" placement="bottom-end">
                      <el-button type="primary" link size="small" class="operation-trigger-button">
                        操作
                      </el-button>
                      <template #dropdown>
                        <el-dropdown-menu class="operation-menu-compact">
                          <el-dropdown-item @click="handleEdit(row)">编辑</el-dropdown-item>
                          <el-dropdown-item @click="openJobHistory(row)">制作历史流水</el-dropdown-item>
                          <el-dropdown-item @click="copyId(row.id)">复制 ID</el-dropdown-item>
                          <el-dropdown-item
                            divided
                            :disabled="loading || deleteLoading"
                            class="operation-menu-item--danger"
                            @click="handleDelete(row)"
                          >
                            删除
                          </el-dropdown-item>
                        </el-dropdown-menu>
                      </template>
                    </el-dropdown>
                  </div>
                </template>
              </vxe-grid>
            </div>

            <!-- 移动端卡片视图 -->
            <div v-else class="mobile-inspiration-container">
              <div v-if="dataSource.length" class="mobile-batch-bar">
                <el-checkbox
                  :model-value="isAllSelected"
                  :indeterminate="isIndeterminate"
                  @change="handleSelectAllMobile"
                >
                  <span class="mobile-batch-text">
                    全选本页 ({{ selectedCountInPage }}/{{ dataSource.length }})
                  </span>
                </el-checkbox>
                <el-button
                  v-if="ids.length > 0"
                  type="danger"
                  link
                  size="small"
                  :loading="deleteLoading"
                  @click="handleDelete(null)"
                >
                  删除 ({{ ids.length }})
                </el-button>
              </div>

              <div v-if="loading" class="mobile-loading-skeleton">
                <el-skeleton :rows="3" animated />
                <el-skeleton :rows="3" animated style="margin-top: 12px" />
              </div>

              <el-empty v-else-if="!dataSource.length" description="暂无设计灵感" />

              <div v-else class="mobile-inspiration-list">
                <div
                  v-for="item in dataSource"
                  :key="item.id"
                  class="mobile-inspiration-card"
                  :class="{ 'is-selected': item.id && ids.includes(item.id) }"
                  @click="item.id && toggleCardSelect(item.id)"
                >
                  <div class="mobile-card-header">
                    <div class="mobile-card-header__left">
                      <el-checkbox
                        :model-value="Boolean(item.id && ids.includes(item.id))"
                        @click.stop
                        @change="(val: any) => item.id && handleCardSelect(item.id, Boolean(val))"
                      />
                      <div class="mobile-card-title">{{ item.title || "未命名灵感" }}</div>
                    </div>
                    <el-tag
                      v-if="item.category"
                      size="small"
                      effect="light"
                      class="mobile-card-category"
                    >
                      {{ item.category }}
                    </el-tag>
                  </div>

                  <div v-if="item.images?.length" class="mobile-card-images" @click.stop>
                    <div class="mobile-card-images__scroll">
                      <el-image
                        v-for="(img, idx) in item.images"
                        :key="idx"
                        :src="img"
                        :preview-src-list="item.images"
                        :initial-index="idx"
                        preview-teleported
                        fit="cover"
                        class="mobile-card-thumb"
                      />
                    </div>
                  </div>

                  <div v-if="item.content" class="mobile-card-body">
                    <div
                      class="mobile-card-content"
                      :class="{
                        'is-clamped':
                          item.id && !expandedCards[item.id] && (item.content?.length || 0) > 120,
                      }"
                    >
                      {{ item.content }}
                    </div>
                    <button
                      v-if="(item.content?.length || 0) > 120 && item.id"
                      type="button"
                      class="mobile-card-expand-toggle"
                      @click.stop="toggleExpand(item.id!)"
                    >
                      {{ expandedCards[item.id] ? "收起" : "展开" }}
                    </button>
                  </div>

                  <div v-if="item.keywords?.length" class="mobile-card-keywords">
                    <span v-for="tag in item.keywords" :key="tag" class="inspiration-tag-chip">
                      #{{ tag }}
                    </span>
                  </div>

                  <div class="mobile-card-footer" @click.stop>
                    <div class="mobile-card-time">
                      <span class="mobile-prod-tag">
                        <template v-if="item.targetCount">
                          {{ item.approvedCount || 0 }}/{{ item.targetCount }}款
                        </template>
                        <template v-else>
                          {{ item.approvedCount || 0 }}款
                        </template>
                      </span>
                      <span>{{ formatTime(item.updateTime || item.createTime) }}</span>
                    </div>
                    <div class="mobile-card-actions">
                      <el-button size="small" type="primary" link @click="openJobHistory(item)">
                        流水
                      </el-button>
                      <el-button size="small" type="primary" link @click="handleEdit(item)">
                        编辑
                      </el-button>
                      <el-button
                        size="small"
                        type="danger"
                        link
                        :loading="deleteLoading"
                        @click="handleDelete(item)"
                      >
                        删除
                      </el-button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <template #pagination>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel__pagination list-page-table-panel__pagination--flat"
        >
          <Pagination
            :total="total"
            v-model:page="queryParams.currentPage"
            v-model:limit="queryParams.pageSize"
            @pagination="getList"
          />
        </div>
      </template>
    </ListPageLayout>

    <!-- 精简录入 / 编辑弹窗：核心 4 项直出，高级生产设置折叠 -->
    <el-dialog
      :title="dialogTitle"
      v-model="dialogVisible"
      :width="isMobile ? 'calc(100vw - 16px)' : '660px'"
      align-center
      class="design-inspiration-dialog"
      :class="{ 'is-mobile': isMobile }"
      :style="isMobile ? { width: 'calc(100vw - 16px)', margin: '8px auto' } : { maxWidth: '94vw' }"
      :close-on-click-modal="!isMobile"
      @close="dialogClose"
    >
      <div @paste="handleDialogPaste">
        <el-scrollbar
          :max-height="isMobile ? '62vh' : '68vh'"
          class="design-inspiration-dialog__scroll"
        >
          <el-form
            ref="formRef"
            :model="form"
            :rules="rules"
            label-position="top"
            class="design-inspiration-form"
          >
            <!-- 1. 参考图（支持选图 & 直接 Ctrl/Cmd+V 粘贴） -->
            <el-form-item label="参考图">
              <div class="inspiration-image-upload-wrapper w-full">
                <el-upload
                  v-model:file-list="imageFileList"
                  action="#"
                  list-type="picture-card"
                  :auto-upload="false"
                  :multiple="true"
                  :limit="30"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                  :on-preview="handleImagePreview"
                  class="inspiration-image-upload"
                >
                  <el-icon><Plus /></el-icon>
                </el-upload>
                <div class="inspiration-image-upload__tip">
                  支持多图上传或直接粘贴剪贴板图片（Ctrl/Cmd + V），最多 30 张。
                </div>
              </div>
            </el-form-item>

            <!-- 2. 标题 -->
            <el-form-item label="标题" prop="title">
              <el-input
                v-model="form.title"
                maxlength="200"
                clearable
                placeholder="可选，如：复古浮世绘浪花 / 极简几何猫"
              />
            </el-form-item>

            <!-- 3. 灵感描述 -->
            <el-form-item label="灵感描述" prop="content">
              <el-input
                v-model="form.content"
                type="textarea"
                :rows="4"
                maxlength="4000"
                placeholder="记录画面元素、配色、构图或设计方向（可只传图不写字）"
              />
            </el-form-item>

            <!-- 4. 关键词标签 -->
            <el-form-item label="关键词标签">
              <el-input
                v-model="form.keywordsText"
                clearable
                placeholder="多个标签用逗号分隔，如：国潮, 赛博, 霓虹"
              />
            </el-form-item>

            <!-- 折叠区：高级生产设置（默认收起） -->
            <el-collapse v-model="advancedCollapse" class="inspiration-advanced-collapse">
              <el-collapse-item name="advanced">
                <template #title>
                  <div class="advanced-collapse-title">
                    <span>高级生产设置</span>
                    <span v-if="advancedSummaryText" class="advanced-collapse-hint">
                      {{ advancedSummaryText }}
                    </span>
                  </div>
                </template>

                <el-row :gutter="12">
                  <el-col :xs="24" :sm="12">
                    <el-form-item label="分类" prop="category">
                      <el-input v-model="form.category" maxlength="80" clearable placeholder="可选" />
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :sm="12">
                    <el-form-item label="尺寸规格建议">
                      <el-input
                        v-model="form.sizeHint"
                        maxlength="200"
                        clearable
                        placeholder="如：横版 3:1 / 手机壳（留空默认 2400×2400）"
                      />
                    </el-form-item>
                  </el-col>
                </el-row>

                <el-row :gutter="12">
                  <el-col :xs="24" :sm="12">
                    <el-form-item label="制作优先级">
                      <el-select v-model="form.priority" style="width: 100%">
                        <el-option :value="0" label="0 - 紧急" />
                        <el-option :value="1" label="1 - 高优" />
                        <el-option :value="2" label="2 - 普通" />
                        <el-option :value="3" label="3 - 低" />
                      </el-select>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :sm="12">
                    <el-form-item label="目标制作量">
                      <el-input-number
                        v-model="form.targetCount"
                        :min="1"
                        :max="999"
                        style="width: 100%"
                        placeholder="留空则持续变体"
                      />
                    </el-form-item>
                  </el-col>
                </el-row>

                <el-form-item label="自动挂机">
                  <el-switch
                    v-model="form.autoEnabled"
                    active-text="参与设计工具自动工位制作"
                    inactive-text="暂停自动制作"
                  />
                </el-form-item>

                <el-form-item label="提示词片段">
                  <el-input
                    v-model="form.promptHints"
                    type="textarea"
                    :rows="2"
                    placeholder="供设计 Agent 使用的提示词补充"
                  />
                </el-form-item>

                <el-form-item label="避让事项">
                  <el-input
                    v-model="form.avoidNotes"
                    type="textarea"
                    :rows="2"
                    placeholder="如：不要直接复刻 Logo，避免具体人物肖像"
                  />
                </el-form-item>
              </el-collapse-item>
            </el-collapse>
          </el-form>
        </el-scrollbar>
      </div>

      <template #footer>
        <div class="design-inspiration-dialog__footer">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="submitLoading" @click="submitForm">保存</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 参考图大图预览弹窗 -->
    <el-dialog v-model="previewDialogVisible" title="参考图预览" width="560px" append-to-body>
      <div class="preview-image-box">
        <img :src="previewImageUrl" alt="参考图预览" class="preview-image-box__img" />
      </div>
    </el-dialog>

    <!-- 制作历史流水抽屉 -->
    <DesignJobHistoryDrawer
      v-model="historyDrawerVisible"
      :inspiration="activeHistoryInspiration"
    />
  </ContentWrap>
</template>

<script setup lang="ts">
import { getFastPreviewImageUrl } from "@/utils/image";
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref, watchEffect } from "vue";
import type { FormInstance, FormRules, UploadUserFile } from "element-plus";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, Plus, Refresh, Search } from "@element-plus/icons-vue";
import { uploadToCOS } from "@/api/cos";
import {
  createDesignInspiration,
  deleteDesignInspiration,
  getDesignInspirationPage,
  updateDesignInspiration,
  type DesignInspiration,
} from "@/api/design-inspiration";
import { getDesignJobStats, type DesignJobStats } from "@/api/design-job";
import DesignJobHistoryDrawer from "./DesignJobHistoryDrawer.vue";
import { formatTimestamp } from "@/common/date";
import { buildOperationColumn, buildTimeColumn, commonGridOptions, useSharedWindowSize } from "@/common/table";
import ContentWrap from "@/components/ContentWrap/src/ContentWrap.vue";
import ListPageLayout from "@/components/ListPageLayout/index.vue";
import Pagination from "@/components/Pagination/index.vue";
import { useUserStore } from "@/store/modules/user";

const { width, height } = useSharedWindowSize();
const isMobile = computed(() => width.value < 768);
const userStore = useUserStore();

const queryParams = reactive({
  currentPage: 1,
  pageSize: 20,
  keyword: "",
  category: "",
});

const gridOptions = ref<any>({
  ...commonGridOptions,
  maxHeight: Math.max(height.value - 260, 360),
  columns: [
    { type: "checkbox", width: 48 },
    { title: "参考图", field: "images", width: 118, slots: { default: "imagesSlot" } },
    { title: "灵感内容", field: "title", minWidth: 340, slots: { default: "summarySlot" } },
    {
      title: "生产 / 挂机",
      field: "production",
      width: 185,
      slots: { default: "productionSlot" },
    },
    buildTimeColumn("更新时间", "updateTime", 155),
    buildOperationColumn("operationDefaultSlot"),
  ],
});

watchEffect(() => {
  gridOptions.value.maxHeight = Math.max(height.value - 260, 360);
});

const dataSource = ref<DesignInspiration[]>([]);
const loading = ref(false);
const ids = ref<string[]>([]);
const total = ref(0);
const deleteLoading = ref(false);
const formRef = ref<FormInstance>();
const dialogTitle = ref("");
const dialogVisible = ref(false);
const submitLoading = ref(false);
const isEdit = ref(false);
const advancedCollapse = ref<string[]>([]);

// 工位统计与历史流水抽屉
const historyDrawerVisible = ref(false);
const activeHistoryInspiration = ref<DesignInspiration | null>(null);

function openJobHistory(row: DesignInspiration) {
  activeHistoryInspiration.value = row;
  historyDrawerVisible.value = true;
}

const stats = reactive<DesignJobStats>({
  onlineStations: 0,
  activeJobs: 0,
  todayCompleted: 0,
  todayApproved: 0,
  todayRejected: 0,
  todayReworked: 0,
  approvalRate: 100,
});

async function fetchStats() {
  try {
    const res = await getDesignJobStats();
    if (res) {
      Object.assign(stats, res);
    }
  } catch (error) {
    console.warn("获取工位统计失败:", error);
  }
}

async function handleToggleAutoEnabled(row: any, val: boolean) {
  row._switchLoading = true;
  try {
    await updateDesignInspiration({
      id: row.id,
      title: row.title,
      autoEnabled: val,
    });
    ElMessage.success(val ? "已加入自动制作队列" : "已暂停自动制作");
  } catch (error: any) {
    row.autoEnabled = !val;
    ElMessage.error(error?.message || "切换失败");
  } finally {
    row._switchLoading = false;
  }
}

const imageFileList = ref<UploadUserFile[]>([]);
const previewDialogVisible = ref(false);
const previewImageUrl = ref("");
const expandedCards = reactive<Record<string, boolean>>({});

function toggleExpand(id: string) {
  expandedCards[id] = !expandedCards[id];
}

function formatTime(val?: string | number | Date) {
  if (!val) return "-";
  return formatTimestamp(val);
}

const selectedCountInPage = computed(() => {
  return dataSource.value.filter(
    (item: DesignInspiration) => item.id && ids.value.includes(item.id),
  ).length;
});

const isAllSelected = computed(() => {
  return dataSource.value.length > 0 && selectedCountInPage.value === dataSource.value.length;
});

const isIndeterminate = computed(() => {
  return selectedCountInPage.value > 0 && selectedCountInPage.value < dataSource.value.length;
});

function handleCardSelect(id: string, checked: boolean) {
  if (checked) {
    if (!ids.value.includes(id)) {
      ids.value.push(id);
    }
  } else {
    ids.value = ids.value.filter((item) => item !== id);
  }
}

function toggleCardSelect(id: string) {
  handleCardSelect(id, !ids.value.includes(id));
}

function handleSelectAllMobile(val: any) {
  const pageIds = dataSource.value
    .map((item: DesignInspiration) => item.id)
    .filter(Boolean) as string[];
  if (val) {
    ids.value = Array.from(new Set([...ids.value, ...pageIds]));
  } else {
    const pageIdSet = new Set(pageIds);
    ids.value = ids.value.filter((id) => !pageIdSet.has(id));
  }
}

function handleImagePreview(file: UploadUserFile) {
  previewImageUrl.value = file.url || "";
  previewDialogVisible.value = true;
}

/** 支持在弹窗内直接 Ctrl/Cmd + V 粘贴图片 */
function handleDialogPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items;
  if (!items?.length) return;
  let pasted = 0;
  for (const item of Array.from(items)) {
    if (!item.type.startsWith("image/")) continue;
    const file = item.getAsFile();
    if (!file) continue;
    if (imageFileList.value.length >= 30) {
      ElMessage.warning("最多上传 30 张参考图");
      break;
    }
    const uid = Date.now() + Math.floor(Math.random() * 10000);
    const ext = file.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
    const namedFile = new File([file], file.name || `paste_${uid}.${ext}`, {
      type: file.type,
    }) as any;
    namedFile.uid = uid;
    imageFileList.value.push({
      uid,
      name: namedFile.name,
      url: URL.createObjectURL(file),
      raw: namedFile,
    });
    pasted++;
  }
  if (pasted > 0) {
    ElMessage.success(`已粘贴 ${pasted} 张参考图`);
  }
}

const defaultForm = () => ({
  id: "",
  title: "",
  content: "",
  keywordsText: "",
  category: "",
  promptHints: "",
  avoidNotes: "",
  priority: 2,
  autoEnabled: true,
  targetCount: null as number | null,
  sizeHint: "",
  images: [] as string[],
});

const form = ref(defaultForm());

const advancedSummaryText = computed(() => {
  const parts: string[] = [];
  if (form.value.category) parts.push(form.value.category);
  if (form.value.sizeHint) parts.push(form.value.sizeHint);
  if (form.value.targetCount) parts.push(`目标 ${form.value.targetCount} 款`);
  if (!form.value.autoEnabled) parts.push("暂停挂机");
  if (form.value.priority !== 2) {
    const pMap: Record<number, string> = { 0: "紧急", 1: "高优", 3: "低优" };
    if (pMap[form.value.priority]) parts.push(pMap[form.value.priority]);
  }
  return parts.join(" · ");
});

const rules: FormRules = {
  title: [{ max: 200, message: "标题长度不能超过 200 个字符", trigger: "blur" }],
  content: [{ max: 4000, message: "内容长度不能超过 4000 个字符", trigger: "blur" }],
  category: [{ max: 80, message: "分类长度不能超过 80 个字符", trigger: "blur" }],
};

async function copyId(id?: string | number) {
  const text = String(id || "");
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success("ID 已复制");
  } catch {
    ElMessage.info(`ID：${text}`);
  }
}

function parseKeywords(value: string) {
  return value
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function getList() {
  loading.value = true;
  try {
    const res = await getDesignInspirationPage({ ...queryParams });
    dataSource.value = res.list || [];
    total.value = Number(res.total || 0);
    ids.value = [];
  } catch (error) {
    console.error("获取设计灵感失败:", error);
    ElMessage.error("获取设计灵感失败");
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  queryParams.currentPage = 1;
  getList();
}

function handleReset() {
  queryParams.keyword = "";
  queryParams.category = "";
  handleSearch();
}

function handleAdd() {
  isEdit.value = false;
  dialogTitle.value = "记录设计灵感";
  form.value = defaultForm();
  imageFileList.value = [];
  advancedCollapse.value = [];
  dialogVisible.value = true;
}

function handleEdit(row: DesignInspiration) {
  isEdit.value = true;
  dialogTitle.value = "编辑设计灵感";
  form.value = {
    id: row.id || "",
    title: row.title || "",
    content: row.content || "",
    keywordsText: (row.keywords || []).join(", "),
    category: row.category || "",
    promptHints: row.promptHints || "",
    avoidNotes: row.avoidNotes || "",
    priority: row.priority ?? 2,
    autoEnabled: row.autoEnabled ?? true,
    targetCount: row.targetCount ?? null,
    sizeHint: row.sizeHint ?? "",
    images: [...(row.images || [])],
  };
  imageFileList.value = (row.images || []).map((url: string, idx: number) => ({
    name: `ref-${idx + 1}`,
    url,
  }));
  advancedCollapse.value = [];
  dialogVisible.value = true;
}

function checkboxChange(e: any) {
  ids.value = e.records.map((item: any) => item.id);
}

function checkboxAllChange(e: any) {
  ids.value = e.records.map((item: any) => item.id);
}

function handleDelete(row?: DesignInspiration | null) {
  const delIds = row?.id ? [row.id] : [...ids.value];
  if (!delIds.length) {
    return ElMessage.warning("请选择要删除的数据");
  }

  const label = row ? row.title || "未命名灵感" : `选中的 ${delIds.length} 条灵感`;
  ElMessageBox.confirm(
    `确认删除「${label}」吗？（关联的参考图将同步从云存储移除）`,
    "删除提示",
    {
      confirmButtonText: "确认删除",
      cancelButtonText: "取消",
      type: "warning",
    },
  )
    .then(async () => {
      try {
        deleteLoading.value = true;
        await deleteDesignInspiration(delIds);
        ElMessage.success(`成功删除 ${delIds.length} 条灵感`);
        if (dataSource.value.length === delIds.length && queryParams.currentPage > 1) {
          queryParams.currentPage--;
        }
        getList();
      } catch (error) {
        console.error("删除设计灵感失败:", error);
        ElMessage.error("删除失败");
      } finally {
        deleteLoading.value = false;
      }
    })
    .catch(() => {});
}

function revokePendingObjectUrls() {
  for (const file of imageFileList.value) {
    if (file.url && file.url.startsWith("blob:")) {
      URL.revokeObjectURL(file.url);
    }
  }
}

function dialogClose() {
  dialogVisible.value = false;
  submitLoading.value = false;
  revokePendingObjectUrls();
  imageFileList.value = [];
  formRef.value?.resetFields();
}

async function uploadPendingImages(): Promise<string[]> {
  const finalUrls: string[] = [];
  const userAccount =
    (userStore.user as any)?.account ||
    userStore.user?.shortName ||
    userStore.user?.name ||
    "anonymous";
  const userId = (userStore.user as any)?.id || (userStore as any).userInfo?.id;

  for (const file of imageFileList.value) {
    if (file.raw) {
      const res = await uploadToCOS({
        file: file.raw as File,
        category: "design-inspiration",
        account: userAccount,
        userId,
      });
      const url = (res as any)?.url || (typeof res === "string" ? res : "");
      if (url) finalUrls.push(url);
    } else if (file.url) {
      finalUrls.push(file.url);
    }
  }
  return finalUrls;
}

async function submitForm() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();

    const keywords = parseKeywords(form.value.keywordsText);
    const hasContent =
      Boolean(form.value.title.trim()) ||
      Boolean(form.value.content.trim()) ||
      keywords.length > 0 ||
      imageFileList.value.length > 0;

    if (!hasContent) {
      return ElMessage.warning("请至少上传一张参考图，或填写标题、描述、标签中的任意一项");
    }

    submitLoading.value = true;
    const images = await uploadPendingImages();

    const payload: DesignInspiration = {
      id: form.value.id || undefined,
      title: form.value.title.trim(),
      content: form.value.content.trim(),
      category: form.value.category.trim(),
      keywords,
      images,
      promptHints: form.value.promptHints.trim(),
      avoidNotes: form.value.avoidNotes.trim(),
      priority: form.value.priority,
      autoEnabled: form.value.autoEnabled,
      targetCount: form.value.targetCount,
      sizeHint: form.value.sizeHint.trim(),
    };

    if (isEdit.value) {
      await updateDesignInspiration(payload);
      ElMessage.success("更新成功");
    } else {
      await createDesignInspiration(payload);
      ElMessage.success("已记录设计灵感");
    }

    dialogVisible.value = false;
    getList();
  } catch (error: any) {
    if (error) {
      console.error("[设计灵感提交] 失败:", error);
      ElMessage.error(error?.message || "操作失败");
    }
  } finally {
    submitLoading.value = false;
  }
}

let statsIntervalTimer: ReturnType<typeof setInterval> | null = null;

const startStatsPolling = () => {
  if (!statsIntervalTimer) {
    statsIntervalTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchStats();
    }, 20000);
  }
};

const stopStatsPolling = () => {
  if (statsIntervalTimer) {
    clearInterval(statsIntervalTimer);
    statsIntervalTimer = null;
  }
};

onMounted(() => {
  getList();
  fetchStats();
  startStatsPolling();
});

onActivated(() => {
  startStatsPolling();
});

onDeactivated(() => {
  stopStatsPolling();
});

onUnmounted(() => {
  stopStatsPolling();
  revokePendingObjectUrls();
});
</script>

<style scoped>
/* ================= 轻量工位状态摘要条 ================= */
.station-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 12px;
  margin-bottom: 8px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  font-size: 12px;
}

.station-summary-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
}

.station-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.station-live-pill.is-active {
  color: var(--el-color-success);
}

.station-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--el-color-info-light-3);
}

.station-dot.is-active {
  background: var(--el-color-success);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-success) 20%, transparent);
}

.station-metric {
  color: var(--el-text-color-secondary);
}

.station-metric strong {
  color: var(--el-text-color-primary);
  font-weight: 600;
  margin-left: 2px;
  font-variant-numeric: tabular-nums;
}

.station-metric.is-success strong {
  color: var(--el-color-success);
}

/* ================= 精简表格单元格 ================= */
.thumb-cell {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 4px 0;
}

.thumb-cover {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
  cursor: pointer;
  flex-shrink: 0;
}

.thumb-count {
  position: absolute;
  right: -6px;
  bottom: 2px;
  padding: 0 5px;
  height: 18px;
  line-height: 18px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  background: rgba(15, 23, 42, 0.72);
}

.text-placeholder {
  color: var(--el-text-color-placeholder);
  font-size: 12px;
}

.inspiration-summary {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 4px 0;
}

.inspiration-summary__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.inspiration-summary__title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.4;
}

.inspiration-summary__title.is-empty {
  color: var(--el-text-color-secondary);
  font-weight: 500;
}

.inspiration-summary__cat {
  height: 20px;
  padding: 0 6px;
  font-size: 11px;
}

.inspiration-summary__size {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  padding: 1px 6px;
  border-radius: 4px;
}

.inspiration-summary__desc {
  display: -webkit-box;
  overflow: hidden;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.inspiration-summary__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.inspiration-tag-chip {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  padding: 1px 6px;
  border-radius: 4px;
}

.inspiration-tag-more {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

/* ================= 生产进度单元格 ================= */
.production-cell {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.production-status-row,
.production-progress-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.progress-text {
  color: var(--el-text-color-secondary);
  font-size: 11.5px;
}

.history-btn {
  padding: 0;
  height: auto;
  font-size: 11.5px;
}

.mini-pulse-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ffffff;
  margin-right: 2px;
}

:deep(.design-inspiration-page) {
  gap: 8px;
  padding: 8px 0 0;
}

:deep(.design-inspiration-page .list-page-filter--flat) {
  gap: 8px;
  padding-bottom: 8px;
}

/* ================= 弹窗与折叠高级区 ================= */
.inspiration-image-upload-wrapper {
  width: 100%;
}

.inspiration-image-upload :deep(.el-upload--picture-card),
.inspiration-image-upload :deep(.el-upload-list--picture-card .el-upload-list__item) {
  width: 72px;
  height: 72px;
}

.inspiration-image-upload__tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
  margin-top: 6px;
}

.inspiration-advanced-collapse {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  overflow: hidden;
  margin-top: 4px;
}

.inspiration-advanced-collapse :deep(.el-collapse-item__header) {
  padding: 0 12px;
  height: 40px;
  background: var(--el-fill-color-lighter);
  border-bottom: none;
  font-size: 13px;
  font-weight: 500;
}

.inspiration-advanced-collapse :deep(.el-collapse-item__wrap) {
  border-bottom: none;
}

.inspiration-advanced-collapse :deep(.el-collapse-item__content) {
  padding: 14px 12px 4px;
}

.advanced-collapse-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.advanced-collapse-hint {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.design-inspiration-dialog :deep(.el-dialog) {
  border-radius: 12px;
  overflow: hidden;
}

.design-inspiration-dialog :deep(.el-dialog__header) {
  padding: 16px 20px 12px;
  margin-right: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.design-inspiration-dialog :deep(.el-dialog__body) {
  padding: 16px 20px 8px;
  overflow-x: hidden !important;
}

.design-inspiration-dialog__scroll :deep(.el-scrollbar__wrap) {
  overflow-x: hidden !important;
}

.design-inspiration-dialog__scroll :deep(.el-scrollbar__view) {
  padding-right: 8px;
  box-sizing: border-box;
}

.design-inspiration-form :deep(.el-form-item) {
  margin-bottom: 14px;
}

.design-inspiration-form :deep(.el-form-item__label) {
  font-weight: 500;
  font-size: 13px;
  padding-bottom: 4px;
}

.design-inspiration-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 20px 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.preview-image-box {
  display: flex;
  justify-content: center;
  align-items: center;
  max-height: 65vh;
  overflow: hidden;
}

.preview-image-box__img {
  max-width: 100%;
  max-height: 65vh;
  object-fit: contain;
}

/* ================= 移动端卡片样式 ================= */
.mobile-inspiration-container {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.mobile-batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.mobile-batch-text {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.mobile-loading-skeleton {
  padding: 16px;
  background: var(--el-bg-color-overlay);
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
}

.mobile-inspiration-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mobile-inspiration-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  cursor: pointer;
}

.mobile-inspiration-card.is-selected {
  border-color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 5%, var(--el-bg-color-overlay));
}

.mobile-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mobile-card-header__left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.mobile-card-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  word-break: break-word;
}

.mobile-card-images__scroll {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.mobile-card-thumb {
  width: 68px;
  height: 68px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;
}

.mobile-card-content {
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-word;
}

.mobile-card-content.is-clamped {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}

.mobile-card-expand-toggle {
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  font-size: 12px;
  padding: 0;
  margin-top: 4px;
  cursor: pointer;
}

.mobile-card-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.mobile-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.mobile-card-time {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.mobile-prod-tag {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  margin-right: 6px;
}

.mobile-card-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
