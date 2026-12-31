<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="remotion-record-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col
                class="list-page-search-form__col--wide"
                :xs="24"
                :sm="12"
                :md="8"
                :lg="6"
                :xl="6"
              >
                <el-form-item :label="t('videoRecord.keyword')">
                  <el-input
                    v-model="queryParams.keyword"
                    size="small"
                    clearable
                    :placeholder="t('videoRecord.titlePlaceholder')"
                    @keyup.enter="getList"
                    @change="handleKeywordChange"
                  />
                </el-form-item>
              </el-col>
              <el-col
                class="list-page-search-form__col--base"
                :xs="24"
                :sm="12"
                :md="8"
                :lg="5"
                :xl="4"
              >
                <el-form-item :label="t('common.status')">
                  <el-select
                    v-model="queryParams.status"
                    size="small"
                    clearable
                    :placeholder="t('videoRecord.allStatus')"
                    @change="getList"
                  >
                    <el-option :label="t('videoRecord.statusPending')" value="pending" />
                    <el-option :label="t('videoRecord.statusPendingClient')" value="pending_client" />
                    <el-option :label="t('videoRecord.statusAssigned')" value="assigned" />
                    <el-option :label="t('videoRecord.statusQueued')" value="queued" />
                    <el-option :label="t('videoRecord.statusProcessing')" value="processing" />
                    <el-option :label="t('common.success')" value="success" />
                    <el-option :label="t('videoRecord.statusFailed')" value="failed" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col
                class="list-page-search-form__col--base"
                :xs="24"
                :sm="12"
                :md="8"
                :lg="4"
                :xl="4"
              >
                <el-form-item label="存储方式">
                  <el-select
                    v-model="queryParams.storageType"
                    size="small"
                    clearable
                    placeholder="全部存储"
                    @change="getList"
                  >
                    <el-option label="本地存储" value="local" />
                    <el-option label="云端存储 (COS)" value="cloud" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <div class="list-page-search-form__actions">
              <el-button
                size="small"
                :icon="Search"
                :loading="loading"
                @click="getList"
              >
                {{ t('common.search') }}
              </el-button>
              <el-button size="small" type="primary" :icon="MagicStick" @click="openCreateDialog()">
                创作视频
              </el-button>
              <el-button size="small" plain @click="openRegisterLocalDialog()">
                登记本地视频
              </el-button>
              <el-button
                v-if="selectedRows.length > 0"
                size="small"
                type="danger"
                plain
                :icon="Delete"
                :disabled="loading"
                @click="handleBatchDelete"
              >
                {{ t('videoRecord.batchDelete', { count: selectedRows.length }) }}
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
            <div class="common-table">
              <vxe-grid
                v-bind="gridOptions"
                :data="dataSource"
                :loading="loading"
                @checkbox-change="handleCheckboxChange"
                @checkbox-all="handleCheckboxAll"
              >
                <template #videoSlot="{ row }">
                  <div class="record-video-cell">
                    <div
                      class="cell-video-wrapper"
                      :class="getVideoRatioClass(row)"
                      :title="hasPlayableVideo(row) ? '点击预览视频' : ''"
                      @click.stop="previewVideo(row)"
                    >
                      <template v-if="hasPlayableVideo(row)">
                        <video
                          :src="resolveRecordVideoUrl(row)"
                          preload="metadata"
                          class="cell-video-player"
                          muted
                          playsinline
                          :controls="false"
                        ></video>
                        <div class="cell-video-hover-badge">
                          <el-icon class="cell-video-play-icon"><VideoPlay /></el-icon>
                        </div>
                      </template>
                      <span v-else class="cell-video-placeholder">-</span>
                    </div>
                  </div>
                </template>

                <template #titleSlot="{ row }">
                  <div class="record-title-cell">
                    <span class="record-title-main">{{ row.title || "-" }}</span>
                    <span v-if="resolveRecordPrompt(row)" class="record-prompt-text">
                      {{ resolveRecordPrompt(row) }}
                    </span>
                  </div>
                </template>

                <template #storageSlot="{ row }">
                  <div class="record-storage-cell">
                    <el-tag
                      :type="isLocalStorageRecord(row) ? 'info' : 'success'"
                      size="small"
                      effect="light"
                    >
                      {{ isLocalStorageRecord(row) ? '本地存储' : '云端 COS' }}
                    </el-tag>
                    <el-tooltip
                      v-if="resolveRecordLocalPath(row)"
                      :content="`点击复制：${resolveRecordLocalPath(row)}`"
                      placement="top"
                    >
                      <span
                        class="record-local-filename"
                        @click.stop="copyText(resolveRecordLocalPath(row), '本地路径已复制')"
                      >
                        {{ resolveRecordLocalPath(row).split(/[\\/]/).pop() }}
                      </span>
                    </el-tooltip>
                  </div>
                </template>

                <template #statusSlot="{ row }">
                  <el-tag :type="getStatusTagType(row.status)" size="small">
                    {{ getStatusLabel(row.status) }}
                  </el-tag>
                </template>

                <template #progressSlot="{ row }">
                  <div class="record-progress-cell">
                    <el-progress
                      v-if="typeof resolveRowProgress(row) === 'number'"
                      :percentage="resolveRowProgress(row) || 0"
                      :status="getProgressStatus(row)"
                      :stroke-width="4"
                    />
                    <span v-else class="record-progress-placeholder">
                      {{ getProgressPlaceholder(row) }}
                    </span>
                    <div v-if="getProgressMessage(row)" class="record-progress-message">
                      {{ getProgressMessage(row) }}
                    </div>
                  </div>
                </template>

                <template #createTimeSlot="{ row }">
                  <span class="table-time-text">{{ formatTimestamp(row.createTime) }}</span>
                </template>

                <template #operationDefaultSlot="{ row }">
                  <div class="flex justify-start">
                    <el-dropdown
                      :persistent="false"
                      trigger="click"
                      placement="bottom-end"
                      class="operation-dropdown"
                      @command="(command) => handleOperationCommand(command, row)"
                    >
                      <el-button type="primary" link size="small" class="operation-trigger-button">
                        {{ t('common.operation') }}
                      </el-button>
                      <template #dropdown>
                        <el-dropdown-menu class="operation-menu-compact">
                          <el-dropdown-item command="detail">
                            {{ t('videoRecord.viewDetail') }}
                          </el-dropdown-item>
                          <el-dropdown-item v-if="hasPlayableVideo(row)" command="preview">
                            {{ t('videoRecord.videoPreview') }}
                          </el-dropdown-item>
                          <el-dropdown-item v-if="resolveRecordPrompt(row)" command="recreate">
                            基于此创作
                          </el-dropdown-item>
                          <el-dropdown-item v-if="resolveRecordLocalPath(row)" command="copyLocalPath">
                            复制本地路径
                          </el-dropdown-item>
                          <el-dropdown-item
                            v-if="isLocalStorageRecord(row) && (row.status === 'success' || row.status === 'completed')"
                            command="uploadCloud"
                          >
                            转存到云端 (COS)
                          </el-dropdown-item>
                          <el-dropdown-item v-if="canRetryRecord(row)" command="retry">
                            重试任务
                          </el-dropdown-item>
                          <el-dropdown-item
                            command="delete"
                            divided
                            class="operation-menu-item--danger"
                          >
                            {{ t('common.delete') }}
                          </el-dropdown-item>
                        </el-dropdown-menu>
                      </template>
                    </el-dropdown>
                  </div>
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
          <Pagination
            :total="total"
            v-model:page="queryParams.currentPage"
            v-model:limit="queryParams.pageSize"
            @pagination="getList"
          />
        </div>
      </template>
    </ListPageLayout>
  </ContentWrap>

  <!-- 极简创作弹窗 -->
  <el-dialog
    v-model="createVisible"
    title="创作视频"
    width="560px"
    destroy-on-close
    class="minimal-create-dialog"
    :close-on-click-modal="false"
  >
    <el-form label-position="top" class="minimal-create-form" @submit.prevent>
      <el-form-item label="创作想法 / 文案" required>
        <el-input
          v-model="createForm.prompt"
          type="textarea"
          :rows="6"
          maxlength="2000"
          show-word-limit
          placeholder="输入一句话想法、热点主题或口播文案，其余分镜、动效与配乐由 AI 自动完成"
          @keydown.meta.enter.prevent="submitCreate"
          @keydown.ctrl.enter.prevent="submitCreate"
        />
      </el-form-item>

      <div class="minimal-create-row">
        <el-form-item label="画幅比例" class="minimal-create-field">
          <el-radio-group v-model="createForm.orientation" size="small">
            <el-radio-button value="portrait">竖屏 9:16</el-radio-button>
            <el-radio-button value="landscape">横屏 16:9</el-radio-button>
            <el-radio-button value="square">方屏 1:1</el-radio-button>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="时长" class="minimal-create-field">
          <el-radio-group v-model="createForm.duration" size="small">
            <el-radio-button value="auto">自动</el-radio-button>
            <el-radio-button :value="15">15s</el-radio-button>
            <el-radio-button :value="30">30s</el-radio-button>
            <el-radio-button :value="60">60s</el-radio-button>
          </el-radio-group>
        </el-form-item>
      </div>

      <div class="minimal-create-row minimal-create-row--bottom">
        <el-form-item label="AI 口播" class="minimal-create-voice">
          <el-switch v-model="createForm.enableVoiceover" />
        </el-form-item>

        <el-form-item label="标题（选填）" class="minimal-create-title">
          <el-input
            v-model="createForm.title"
            size="small"
            clearable
            maxlength="60"
            placeholder="留空由 AI 自动拟定"
          />
        </el-form-item>
      </div>
    </el-form>

    <template #footer>
      <div class="minimal-create-footer">
        <span class="minimal-create-shortcut">⌘ / Ctrl + Enter 快速提交</span>
        <div class="minimal-create-footer-actions">
          <el-button size="small" @click="createVisible = false">{{ t('common.cancel') }}</el-button>
          <el-button
            size="small"
            type="primary"
            :disabled="!createForm.prompt.trim()"
            @click="submitCreate"
          >
            开始创作
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>

  <!-- 视频详情弹窗 -->
  <el-dialog
    v-model="detailVisible"
    :title="t('videoRecord.videoDetail')"
    fullscreen
    destroy-on-close
    class="remotion-detail-dialog"
  >
    <div v-if="currentRow" class="detail-layout">
      <div class="detail-video-area">
        <video
          v-if="hasPlayableVideo(currentRow)"
          :src="resolveRecordVideoUrl(currentRow)"
          controls
          class="detail-video"
        ></video>
        <el-empty v-else :description="t('videoRecord.noVideoResult')" :image-size="96" />
      </div>

      <div class="detail-info">
        <div class="detail-block">
          <div class="detail-block-title">基本信息</div>
          <div class="detail-info-list">
            <div class="detail-info-item">
              <span class="detail-info-label">标题</span>
              <span class="detail-info-value">{{ currentRow.title || "-" }}</span>
            </div>
            <div class="detail-info-item">
              <span class="detail-info-label">状态</span>
              <span class="detail-info-value">
                <el-tag :type="getStatusTagType(currentRow.status)" size="small">
                  {{ getStatusLabel(currentRow.status) }}
                </el-tag>
              </span>
            </div>
            <div class="detail-info-item">
              <span class="detail-info-label">存储方式</span>
              <span class="detail-info-value detail-inline-actions">
                <el-tag :type="isLocalStorageRecord(currentRow) ? 'info' : 'success'" size="small">
                  {{ isLocalStorageRecord(currentRow) ? '本地存储' : '云端 COS' }}
                </el-tag>
                <el-button
                  v-if="isLocalStorageRecord(currentRow) && (currentRow.status === 'success' || currentRow.status === 'completed')"
                  type="primary"
                  link
                  size="small"
                  :loading="uploadingCloudId === currentRow.id"
                  @click="handleUploadToCloud(currentRow)"
                >
                  转存到云端
                </el-button>
              </span>
            </div>
            <div v-if="resolveRecordLocalPath(currentRow)" class="detail-info-item">
              <span class="detail-info-label">本地路径</span>
              <span class="detail-info-value detail-inline-actions">
                <span>{{ resolveRecordLocalPath(currentRow) }}</span>
                <el-button
                  type="primary"
                  link
                  size="small"
                  @click="copyText(resolveRecordLocalPath(currentRow), '本地路径已复制')"
                >
                  复制
                </el-button>
              </span>
            </div>
            <div class="detail-info-item">
              <span class="detail-info-label">进度</span>
              <span class="detail-info-value">{{ getProgressDisplayText(currentRow) }}</span>
            </div>
            <div class="detail-info-item">
              <span class="detail-info-label">创建时间</span>
              <span class="detail-info-value">{{ formatTimestamp(currentRow.createTime) }}</span>
            </div>
            <div v-if="currentRow.errorMessage" class="detail-info-item">
              <span class="detail-info-label">错误信息</span>
              <span class="detail-info-value detail-info-error">{{ currentRow.errorMessage }}</span>
            </div>
          </div>
        </div>

        <div v-if="resolveRecordPrompt(currentRow)" class="detail-block">
          <div class="detail-block-title">
            <span>创作提示词</span>
            <div class="detail-inline-actions">
              <el-button
                type="primary"
                link
                size="small"
                @click="copyText(resolveRecordPrompt(currentRow), '提示词已复制')"
              >
                复制
              </el-button>
              <el-button type="primary" link size="small" @click="recreateFromRecord(currentRow)">
                基于此创作
              </el-button>
            </div>
          </div>
          <div class="detail-prompt-box">{{ resolveRecordPrompt(currentRow) }}</div>
        </div>

        <div class="detail-block detail-debug-block">
          <el-collapse v-model="detailDebugCollapse" class="detail-debug-collapse">
            <el-collapse-item title="调试数据 (JSON)" name="json">
              <div class="detail-json-toolbar">
                <el-radio-group v-model="detailJsonTab" size="small">
                  <el-radio-button value="responseData">响应</el-radio-button>
                  <el-radio-button v-if="currentRow.inputProps?.videoConfig" value="videoConfig">
                    分镜
                  </el-radio-button>
                  <el-radio-button value="inputProps">参数</el-radio-button>
                  <el-radio-button value="record">完整记录</el-radio-button>
                </el-radio-group>
                <el-button type="primary" link size="small" @click="copyCurrentDetailJson">
                  复制
                </el-button>
              </div>
              <pre class="detail-json-code">{{ currentDetailJson }}</pre>
            </el-collapse-item>
          </el-collapse>
        </div>
      </div>
    </div>
  </el-dialog>

  <!-- 视频预览弹窗 -->
  <el-dialog
    v-model="previewVisible"
    fullscreen
    destroy-on-close
    class="remotion-preview-dialog"
    @closed="handleClosePreview"
  >
    <template #header>
      <div class="preview-simple-header">
        <span class="preview-simple-title">{{ previewRow?.title || t('videoRecord.videoPreview') }}</span>
        <div class="preview-simple-actions">
          <el-button size="small" @click="copyPreviewUrl">复制地址</el-button>
          <el-button size="small" @click="openPreviewInNewTab">新窗口打开</el-button>
          <el-button size="small" @click="downloadPreviewVideo">下载视频</el-button>
        </div>
      </div>
    </template>

    <div class="preview-simple-body">
      <video
        v-if="previewUrl"
        ref="previewVideoRef"
        :src="previewUrl"
        controls
        autoplay
        playsinline
        class="preview-simple-video"
      ></video>
    </div>
  </el-dialog>

  <!-- 登记本地视频弹窗 -->
  <el-dialog
    v-model="registerLocalVisible"
    title="登记本地视频"
    width="520px"
    destroy-on-close
  >
    <el-form label-position="top" :model="registerLocalForm">
      <el-form-item label="本地视频绝对路径" required>
        <el-input
          v-model="registerLocalForm.localPath"
          size="small"
          :placeholder="`${storageInfo.defaultLocalDir}/demo.mp4`"
          clearable
        />
      </el-form-item>
      <el-form-item label="标题（选填，留空默认使用文件名）">
        <el-input
          v-model="registerLocalForm.title"
          size="small"
          placeholder="例如：热点科普短视频"
          clearable
        />
      </el-form-item>
      <el-form-item label="归档管理">
        <div class="register-archive-row">
          <el-switch v-model="registerLocalForm.copyToDefaultDir" />
          <span class="register-archive-label">复制到默认目录（{{ storageInfo.defaultLocalDir }}）</span>
        </div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button size="small" @click="registerLocalVisible = false">{{ t('common.cancel') }}</el-button>
      <el-button
        size="small"
        type="primary"
        :loading="registerLocalLoading"
        @click="submitRegisterLocal"
      >
        确认登记
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, MagicStick, Search, VideoPlay } from "@element-plus/icons-vue";
import { useI18n } from "@/hooks/web/useI18n";
import { formatTimestamp } from "@/common/date";
import { buildOperationColumn, buildTimeColumn, commonGridOptions, useSharedWindowSize } from "@/common/table";
import {
  aiGenerateVideoRecord,
  batchDeleteVideoRecord,
  deleteVideoRecord,
  getVideoRecordDetail,
  getVideoRecordPage,
  getVideoRecordStorageInfo,
  registerLocalVideoRecord,
  retryVideoRecord,
  uploadVideoRecordToCloud,
} from "@/api/video-record";
import ContentWrap from "@/components/ContentWrap/src/ContentWrap.vue";
import ListPageLayout from "@/components/ListPageLayout/index.vue";
import Pagination from "@/components/Pagination/index.vue";
import { websocketClient, type VideoRecordStatusEvent } from "@/services/websocketClient";

const { t } = useI18n();
const { height } = useSharedWindowSize();

const loading = ref(false);
const total = ref(0);
const dataSource = shallowRef<any[]>([]);
const selectedRows = ref<any[]>([]);

const queryParams = reactive({
  currentPage: 1,
  pageSize: 20,
  keyword: "",
  status: "",
  storageType: "" as "" | "local" | "cloud",
});

// 极简创作弹窗状态
const createVisible = ref(false);
const createForm = reactive({
  prompt: "",
  orientation: "portrait" as "portrait" | "landscape" | "square",
  duration: "auto" as "auto" | 15 | 30 | 60,
  enableVoiceover: true,
  title: "",
});

const ORIENTATION_SPECS = {
  portrait: { aspectRatio: "9:16", width: 1080, height: 1920 },
  landscape: { aspectRatio: "16:9", width: 1920, height: 1080 },
  square: { aspectRatio: "1:1", width: 1080, height: 1080 },
} as const;

// 详情 / 预览 / 登记本地视频
const detailVisible = ref(false);
const currentRow = ref<any>(null);
const detailDebugCollapse = ref<string[]>([]);
const detailJsonTab = ref<string>("responseData");

const previewVisible = ref(false);
const previewUrl = ref("");
const previewRow = ref<any>(null);
const previewVideoRef = ref<HTMLVideoElement | null>(null);

const storageInfo = reactive({
  defaultLocalDir: "~/yisheworkspace/video-template/renders",
});
const registerLocalVisible = ref(false);
const registerLocalLoading = ref(false);
const uploadingCloudId = ref("");
const registerLocalForm = reactive({
  title: "",
  localPath: "",
  copyToDefaultDir: true,
});

let processingPollTimer: ReturnType<typeof setTimeout> | null = null;
const ACTIVE_RECORD_STATUSES = new Set([
  "pending",
  "pending_ai",
  "pending_client",
  "assigned",
  "queued",
  "processing",
]);

const gridOptions = computed(() => ({
  ...commonGridOptions,
  maxHeight: Math.max(height.value - 260, 360),
  rowConfig: { keyField: "id" },
  columns: [
    { type: "checkbox", width: 48 },
    { title: t("videoRecord.video"), field: "url", width: 176, slots: { default: "videoSlot" } },
    { title: "标题 / 提示词", field: "title", minWidth: 280, slots: { default: "titleSlot" } },
    { title: "存储", field: "storageType", width: 150, slots: { default: "storageSlot" } },
    { title: t("common.status"), field: "status", width: 110, slots: { default: "statusSlot" } },
    {
      title: t("videoRecord.progress"),
      field: "responseData.progress",
      minWidth: 200,
      slots: { default: "progressSlot" },
    },
    { ...buildTimeColumn(t("common.createTime"), "createTime", 168), slots: { default: "createTimeSlot" } },
    buildOperationColumn("operationDefaultSlot"),
  ],
}));

function handleKeywordChange(val: string) {
  if (!val) getList();
}

function handleCheckboxChange({ records }: any) {
  selectedRows.value = records || [];
}

function handleCheckboxAll({ records }: any) {
  selectedRows.value = records || [];
}

function openCreateDialog(initial?: {
  prompt?: string;
  orientation?: "portrait" | "landscape" | "square";
  duration?: number;
  enableVoiceover?: boolean;
  title?: string;
}) {
  createForm.prompt = initial?.prompt || "";
  createForm.orientation = initial?.orientation || "portrait";
  const d = initial?.duration;
  createForm.duration = d === 15 || d === 30 || d === 60 ? d : "auto";
  createForm.enableVoiceover = initial?.enableVoiceover !== false;
  createForm.title = initial?.title || "";
  createVisible.value = true;
}

function recreateFromRecord(row: any) {
  if (!row) return;
  const prompt = resolveRecordPrompt(row);
  const rawParams = row.responseData?.params || row.inputProps?.params || {};
  const orientation =
    rawParams.orientation === "landscape" || rawParams.orientation === "square"
      ? rawParams.orientation
      : "portrait";
  detailVisible.value = false;
  openCreateDialog({
    prompt,
    orientation,
    duration: Number(rawParams.duration) || undefined,
    enableVoiceover: rawParams.enableVoiceover !== false,
  });
}

function submitCreate() {
  const prompt = createForm.prompt.trim();
  if (!prompt) return;

  const spec = ORIENTATION_SPECS[createForm.orientation];
  const params: Record<string, any> = {
    orientation: createForm.orientation,
    aspectRatio: spec.aspectRatio,
    width: spec.width,
    height: spec.height,
    enableVoiceover: createForm.enableVoiceover,
    storageType: "local",
    autoRouteSkills: true,
  };
  if (createForm.duration !== "auto") {
    params.duration = createForm.duration;
  }
  if (createForm.title.trim()) {
    params.title = createForm.title.trim();
  }

  createVisible.value = false;
  createForm.prompt = "";
  createForm.title = "";
  ElMessage.success("创作任务已提交，AI 正在后台生成");

  aiGenerateVideoRecord({
    action: "ai-free-generate",
    prompt,
    params,
  })
    .then((result: any) => {
      if (result?.success !== false) {
        void getList();
      } else {
        ElMessage.error(result?.error || "任务提交失败");
      }
    })
    .catch((error: any) => {
      ElMessage.error(error?.message || "网络错误，任务提交失败");
    });
}

function getStatusLabel(status?: string) {
  const map: Record<string, string> = {
    pending: "待处理",
    pending_ai: "AI构思中",
    pending_client: "等待客户端",
    assigned: "已派发",
    queued: "排队中",
    processing: "处理中",
    success: "成功",
    completed: "成功",
    failed: "失败",
  };
  return map[status || ""] || status || "-";
}

function getStatusTagType(status?: string) {
  if (status === "success" || status === "completed") return "success";
  if (status === "failed") return "danger";
  if (status === "queued") return "primary";
  if (status === "assigned" || status === "processing" || status === "pending_ai") return "warning";
  return "info";
}

function isActiveRecordStatus(status?: string) {
  return ACTIVE_RECORD_STATUSES.has(String(status || ""));
}

function hasConnectedRealtimeChannel() {
  return websocketClient.state.status === "connected";
}

function normalizeProgressValue(progress: unknown) {
  const numericValue = Number(progress);
  if (!Number.isFinite(numericValue)) return null;
  return Math.max(0, Math.min(100, Math.round(numericValue)));
}

function resolveRowProgress(row: any) {
  const progress = normalizeProgressValue(row?.responseData?.progress);
  if (progress !== null) return progress;
  if (row?.status === "success" || row?.status === "completed") return 100;
  if (row?.status === "processing") return 0;
  return null;
}

function getProgressStatus(row: any) {
  if (row?.status === "success" || row?.status === "completed") return "success";
  if (row?.status === "failed") return "exception";
  return undefined;
}

function getProgressPlaceholder(row: any) {
  return getStatusLabel(row?.status);
}

function getProgressMessage(row: any) {
  const placeholder = getProgressPlaceholder(row);
  const candidates = [row?.responseData?.message, row?.errorMessage];
  for (const item of candidates) {
    const message = String(item || "").trim();
    if (message && message !== placeholder) return message;
  }
  return "";
}

function getProgressDisplayText(row: any) {
  const progress = resolveRowProgress(row);
  if (progress !== null) return `${progress}%`;
  return getProgressMessage(row) || getProgressPlaceholder(row);
}

function resolveRecordPrompt(row: any): string {
  if (!row) return "";
  return String(row.responseData?.prompt || row.inputProps?.prompt || row.prompt || "").trim();
}

function resolveRecordVideoUrl(row: any): string {
  if (!row) return "";
  const rawUrl = String(row.url || row.resultUrl || row.remotionVideoUrl || "").trim();
  if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
    return rawUrl;
  }
  if (row.id) {
    return `/api/remotion-video-record/stream/${row.id}`;
  }
  return rawUrl;
}

function resolveRecordLocalPath(row: any): string {
  if (!row) return "";
  const candidates = [row.localPath, row.responseData?.localPath, row.response_data?.localPath];
  for (const c of candidates) {
    const s = String(c || "").trim();
    if (s && !s.startsWith("http://") && !s.startsWith("https://")) return s;
  }
  return "";
}

function isLocalStorageRecord(row: any): boolean {
  if (!row) return true;
  if (row.storageType === "cloud") return false;
  if (row.storageType === "local") return true;
  const rawUrl = String(row.url || row.resultUrl || row.remotionVideoUrl || "").trim();
  return !(rawUrl.startsWith("http://") || rawUrl.startsWith("https://"));
}

function hasPlayableVideo(row: any): boolean {
  if (!row) return false;
  if (resolveRecordLocalPath(row)) return true;
  const rawUrl = String(row.url || row.resultUrl || row.remotionVideoUrl || "").trim();
  if (rawUrl) return true;
  return row.status === "success" || row.status === "completed";
}

function getVideoRatioClass(row: any): string {
  const orientation = String(row?.inputProps?.params?.orientation || "").toLowerCase();
  if (orientation === "portrait") return "is-portrait";
  if (orientation === "landscape") return "is-landscape";
  if (orientation === "square") return "is-square";
  const width = Number(row?.inputProps?.width || 0);
  const height = Number(row?.inputProps?.height || 0);
  if (width && height) {
    if (width === height) return "is-square";
    return width > height ? "is-landscape" : "is-portrait";
  }
  return "is-landscape";
}

function formatJson(value: any) {
  if (value === null || value === undefined) return "{}";
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  try {
    return JSON.stringify(value || {}, null, 2);
  } catch {
    return "{}";
  }
}

const currentDetailJson = computed(() => {
  if (!currentRow.value) return "{}";
  switch (detailJsonTab.value) {
    case "responseData":
      return formatJson(currentRow.value.responseData || currentRow.value.response_data || {});
    case "videoConfig":
      return formatJson(currentRow.value.inputProps?.videoConfig || currentRow.value.responseData?.videoConfig || {});
    case "inputProps":
      return formatJson(currentRow.value.inputProps || currentRow.value.input_props || {});
    case "record":
      return formatJson(currentRow.value);
    default:
      return "{}";
  }
});

function copyText(text: string, successMsg = "已复制到剪贴板") {
  if (!text) return;
  navigator.clipboard
    .writeText(text)
    .then(() => ElMessage.success(successMsg))
    .catch(() => ElMessage.info("复制失败，请手动选取复制"));
}

function copyCurrentDetailJson() {
  copyText(currentDetailJson.value, "JSON 数据已复制");
}

async function openDetail(row: any) {
  try {
    const result: any = await getVideoRecordDetail(row.id);
    const data = result?.data || result || row;
    if (typeof data.inputProps === "string") {
      try {
        data.inputProps = JSON.parse(data.inputProps);
      } catch {}
    }
    if (typeof data.responseData === "string") {
      try {
        data.responseData = JSON.parse(data.responseData);
      } catch {}
    }
    currentRow.value = data;
  } catch {
    currentRow.value = row;
  }
  detailDebugCollapse.value = [];
  detailJsonTab.value = "responseData";
  detailVisible.value = true;
}

function previewVideo(row: any) {
  const url = resolveRecordVideoUrl(row);
  if (!url) {
    ElMessage.warning("暂无可用视频播放地址");
    return;
  }
  previewRow.value = row;
  previewUrl.value = url;
  previewVisible.value = true;
}

function handleClosePreview() {
  if (previewVideoRef.value) {
    try {
      previewVideoRef.value.pause();
    } catch {}
  }
  previewVisible.value = false;
  previewUrl.value = "";
  previewRow.value = null;
}

function copyPreviewUrl() {
  if (!previewUrl.value) return;
  const fullUrl = previewUrl.value.startsWith("http")
    ? previewUrl.value
    : `${window.location.origin}${previewUrl.value}`;
  copyText(fullUrl, "视频地址已复制");
}

function openPreviewInNewTab() {
  if (!previewUrl.value) return;
  const fullUrl = previewUrl.value.startsWith("http")
    ? previewUrl.value
    : `${window.location.origin}${previewUrl.value}`;
  window.open(fullUrl, "_blank");
}

async function downloadPreviewVideo() {
  if (!previewUrl.value) return;
  const filename = `${previewRow.value?.title || "video"}.mp4`;
  try {
    const response = await fetch(previewUrl.value, { mode: "cors" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch {
    const link = document.createElement("a");
    link.href = previewUrl.value;
    link.target = "_blank";
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

async function loadStorageInfo() {
  try {
    const res: any = await getVideoRecordStorageInfo();
    const info = res?.data ?? res;
    if (info?.defaultLocalDir) {
      storageInfo.defaultLocalDir = info.defaultLocalDir;
    }
  } catch {
    // ignore
  }
}

function openRegisterLocalDialog() {
  registerLocalForm.title = "";
  registerLocalForm.localPath = "";
  registerLocalForm.copyToDefaultDir = true;
  registerLocalVisible.value = true;
  void loadStorageInfo();
}

async function submitRegisterLocal() {
  const localPath = registerLocalForm.localPath.trim();
  if (!localPath) {
    ElMessage.warning("请输入本地视频文件路径");
    return;
  }
  registerLocalLoading.value = true;
  try {
    await registerLocalVideoRecord({
      title: registerLocalForm.title.trim() || undefined,
      localPath,
      copyToDefaultDir: registerLocalForm.copyToDefaultDir,
    });
    ElMessage.success("本地视频已登记");
    registerLocalVisible.value = false;
    await getList();
  } catch (error: any) {
    ElMessage.error(error?.message || "登记本地视频失败");
  } finally {
    registerLocalLoading.value = false;
  }
}

async function handleUploadToCloud(row: any) {
  if (!row?.id) return;
  uploadingCloudId.value = row.id;
  try {
    const res: any = await uploadVideoRecordToCloud(row.id);
    const updated = res?.data ?? res;
    if (updated?.id) {
      mergeRecordRow(updated);
    }
    ElMessage.success("已成功转存至云端 COS");
    await getList();
  } catch (error: any) {
    ElMessage.error(error?.message || "转存到云端失败");
  } finally {
    uploadingCloudId.value = "";
  }
}

function canRetryRecord(row: any) {
  const s = String(row?.status || "").toLowerCase();
  return s !== "success" && s !== "completed";
}

async function handleRetry(row: any) {
  try {
    await ElMessageBox.confirm(`确定重试任务「${row.title || row.id}」吗？`, "重试确认", {
      type: "warning",
    });
    await retryVideoRecord(row.id);
    ElMessage.success("已重新提交任务");
    await getList();
  } catch (err: any) {
    if (err !== "cancel") {
      ElMessage.error(err?.message || "重试任务失败");
    }
  }
}

async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(`确认删除记录「${row.title || row.id}」吗？`, "删除确认", {
      type: "warning",
    });
    await deleteVideoRecord(row.id);
    ElMessage.success("删除成功");
    await getList();
  } catch (error: any) {
    if (error !== "cancel") {
      ElMessage.error(error?.message || "删除视频记录失败");
    }
  }
}

async function handleBatchDelete() {
  if (!selectedRows.value.length) return;
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${selectedRows.value.length} 条记录吗？`, "批量删除确认", {
      type: "warning",
    });
    loading.value = true;
    const ids = selectedRows.value.map((r: any) => r.id);
    const res: any = await batchDeleteVideoRecord(ids);
    const payload = res?.data ?? res;
    if (payload?.failed?.length) {
      ElMessage.warning(`部分删除失败：${payload.failed.length} 条`);
    } else {
      ElMessage.success(`已删除 ${payload?.successIds?.length || ids.length} 条记录`);
    }
    selectedRows.value = [];
    await getList();
  } catch (error: any) {
    if (error !== "cancel") {
      ElMessage.error(error?.message || "批量删除失败");
    }
  } finally {
    loading.value = false;
  }
}

function handleOperationCommand(command: string, row: any) {
  if (command === "detail") return void openDetail(row);
  if (command === "preview") return previewVideo(row);
  if (command === "recreate") return recreateFromRecord(row);
  if (command === "copyLocalPath") {
    const p = resolveRecordLocalPath(row);
    if (p) copyText(p, "本地路径已复制");
    return;
  }
  if (command === "uploadCloud") return void handleUploadToCloud(row);
  if (command === "retry") return void handleRetry(row);
  if (command === "delete") return void handleDelete(row);
}

function stopProcessingPoll() {
  if (processingPollTimer) {
    clearTimeout(processingPollTimer);
    processingPollTimer = null;
  }
}

function scheduleProcessingPoll() {
  stopProcessingPoll();
  if (hasConnectedRealtimeChannel()) return;
  const hasPending = dataSource.value.some((item) => isActiveRecordStatus(item?.status));
  if (!hasPending) return;
  processingPollTimer = setTimeout(() => {
    void refreshActiveRows();
  }, 3000);
}

function mergeRecordRow(nextRow: any) {
  const rowData = nextRow?.data || nextRow;
  if (!rowData?.id) return;
  const targetRow = dataSource.value.find((item) => item.id === rowData.id);
  if (targetRow) {
    Object.assign(targetRow, rowData);
  }
  if (currentRow.value?.id === rowData.id) {
    currentRow.value = { ...currentRow.value, ...rowData };
  }
}

function applyVideoRecordStatusEvent(event: VideoRecordStatusEvent) {
  const recordId = String(event?.recordId || "").trim();
  if (!recordId) return;
  const existing =
    dataSource.value.find((item) => item.id === recordId) ||
    (currentRow.value?.id === recordId ? currentRow.value : null);
  if (!existing) return;

  const nextStatus = String(event?.status || existing?.status || "").trim();
  if (queryParams.status && nextStatus && queryParams.status !== nextStatus) {
    void getList();
    return;
  }

  mergeRecordRow({
    id: recordId,
    status: nextStatus || existing?.status,
    storageType: (event as any)?.storageType ?? existing?.storageType ?? "local",
    localPath: (event as any)?.localPath ?? existing?.localPath ?? null,
    remotionJobId: event?.remotionJobId ?? existing?.remotionJobId ?? null,
    remotionVideoUrl: event?.remotionVideoUrl ?? existing?.remotionVideoUrl ?? null,
    resultUrl: event?.resultUrl ?? existing?.resultUrl ?? null,
    url: event?.url ?? existing?.url ?? null,
    errorMessage:
      event?.errorMessage ??
      (nextStatus === "failed" ? event?.message || existing?.errorMessage || null : existing?.errorMessage ?? null),
    responseData: {
      ...(existing?.responseData || {}),
      ...(typeof event?.progress === "number" ? { progress: event.progress } : {}),
      ...(event?.message ? { message: event.message } : {}),
    },
  });

  if (!hasConnectedRealtimeChannel()) {
    scheduleProcessingPoll();
  }
}

async function refreshActiveRows() {
  stopProcessingPoll();
  const activeIds = dataSource.value
    .filter((item) => isActiveRecordStatus(item?.status))
    .map((item) => String(item?.id || ""))
    .filter(Boolean);
  if (!activeIds.length) return;
  try {
    const results = await Promise.allSettled(activeIds.map((id) => getVideoRecordDetail(id)));
    results.forEach((res) => {
      if (res.status === "fulfilled") mergeRecordRow(res.value);
    });
  } finally {
    scheduleProcessingPoll();
  }
}

async function getList() {
  stopProcessingPoll();
  loading.value = true;
  try {
    const result: any = await getVideoRecordPage({ ...queryParams });
    dataSource.value = result?.list || result?.records || [];
    total.value = result?.total || 0;
  } catch (error: any) {
    dataSource.value = [];
    total.value = 0;
    ElMessage.error(error?.message || "获取视频生成记录失败");
  } finally {
    loading.value = false;
    scheduleProcessingPoll();
  }
}

onMounted(async () => {
  websocketClient.events.on("videoRecordStatus", applyVideoRecordStatusEvent);
  await Promise.allSettled([getList(), loadStorageInfo()]);
});

onBeforeUnmount(() => {
  websocketClient.events.off("videoRecordStatus", applyVideoRecordStatusEvent);
  stopProcessingPoll();
});

watch(
  () => websocketClient.state.status,
  (status) => {
    if (status === "connected") {
      stopProcessingPoll();
    } else {
      scheduleProcessingPoll();
    }
  },
);
</script>

<style scoped>
:deep(.remotion-record-page) {
  gap: 10px;
  padding: 8px 0 0;
}

:deep(.remotion-record-page .list-page-layout__main) {
  gap: 10px;
}

:deep(.remotion-record-page .list-page-filter--flat) {
  gap: 10px;
  padding-bottom: 10px;
}

:deep(.remotion-record-page .list-page-table-panel__pagination--flat) {
  padding-top: 10px;
}

.record-title-cell,
.record-storage-cell,
.record-video-cell,
.record-progress-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.record-storage-cell {
  align-items: flex-start;
}

.record-title-main {
  font-weight: 500;
  color: var(--el-text-color-primary);
  word-break: break-word;
  user-select: text;
}

.record-prompt-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
  user-select: text;
}

.record-local-filename {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  max-width: 136px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.record-progress-placeholder,
.record-progress-message {
  font-size: 11px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
  word-break: break-word;
}

.record-progress-cell :deep(.el-progress) {
  align-items: center;
  gap: 6px;
  width: 100%;
}

.record-progress-cell :deep(.el-progress__text) {
  min-width: 28px;
  font-size: 11px !important;
  color: var(--el-text-color-secondary);
}

.cell-video-wrapper {
  position: relative;
  display: inline-flex;
  overflow: hidden;
  background: var(--app-content-surface-muted-color);
  border-radius: 6px;
  align-items: center;
  justify-content: center;
  width: 144px;
  aspect-ratio: 16 / 9;
  cursor: pointer;
}

.cell-video-wrapper.is-portrait {
  width: 72px;
  aspect-ratio: 9 / 16;
}

.cell-video-wrapper.is-landscape {
  aspect-ratio: 16 / 9;
}

.cell-video-wrapper.is-square {
  width: 96px;
  aspect-ratio: 1 / 1;
}

.cell-video-player {
  width: 100%;
  height: 100%;
  background: #000;
  object-fit: cover;
}

.cell-video-placeholder {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.cell-video-hover-badge {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.15s ease;
  pointer-events: none;
}

.cell-video-wrapper:hover .cell-video-hover-badge {
  opacity: 1;
}

.cell-video-play-icon {
  font-size: 24px;
  color: #fff;
}

/* 极简创作弹窗 */
.minimal-create-form :deep(.el-form-item) {
  margin-bottom: 14px;
}

.minimal-create-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.minimal-create-row--bottom {
  align-items: center;
}

.minimal-create-field {
  flex: 1 1 auto;
}

.minimal-create-voice {
  flex: 0 0 auto;
}

.minimal-create-title {
  flex: 1 1 260px;
}

.minimal-create-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.minimal-create-shortcut {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.minimal-create-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.register-archive-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.register-archive-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

/* 详情弹窗 */
:global(.remotion-detail-dialog.el-dialog.is-fullscreen) {
  display: flex !important;
  flex-direction: column !important;
  padding: 0 !important;
  overflow: hidden !important;
  background: var(--el-bg-color-overlay) !important;
}

:deep(.remotion-detail-dialog .el-dialog__body) {
  padding: 0 !important;
  flex: 1 1 auto !important;
  overflow: hidden !important;
  min-height: 0 !important;
}

.detail-layout {
  display: grid;
  grid-template-columns: 55% 1fr;
  height: calc(100vh - 56px);
  min-height: 0;
  overflow: hidden;
}

.detail-video-area {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  min-height: 0;
  overflow: hidden;
}

.detail-video {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #000;
}

.detail-info {
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  border-left: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.detail-block {
  padding: 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.detail-block-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 12px;
}

.detail-info-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-info-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.5;
}

.detail-info-label {
  flex-shrink: 0;
  width: 64px;
  color: var(--el-text-color-secondary);
}

.detail-info-value {
  color: var(--el-text-color-primary);
  word-break: break-all;
  user-select: text;
}

.detail-inline-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.detail-info-error {
  color: var(--el-color-danger);
}

.detail-prompt-box {
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.detail-debug-block {
  border-bottom: none;
}

.detail-debug-collapse {
  border: none;
}

.detail-debug-collapse :deep(.el-collapse-item__header) {
  height: 32px;
  line-height: 32px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: transparent;
  border-bottom: none;
}

.detail-debug-collapse :deep(.el-collapse-item__wrap) {
  background: transparent;
  border-bottom: none;
}

.detail-json-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.detail-json-code {
  padding: 12px;
  margin: 0;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
  max-height: 380px;
  overflow: auto;
  word-break: break-all;
  white-space: pre-wrap;
}

/* 视频预览弹窗 */
:global(.remotion-preview-dialog.el-dialog.is-fullscreen) {
  display: flex !important;
  flex-direction: column !important;
  padding: 0 !important;
  overflow: hidden !important;
  background: var(--el-bg-color-overlay) !important;
}

:global(.remotion-preview-dialog .el-dialog__header) {
  position: relative !important;
  padding: 12px 20px !important;
  margin-right: 0 !important;
  border-bottom: 1px solid var(--el-border-color-lighter) !important;
  flex-shrink: 0 !important;
  background: var(--el-bg-color-overlay) !important;
}

:global(.remotion-preview-dialog .el-dialog__body) {
  padding: 0 !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
  overflow: hidden !important;
  background: #000 !important;
}

.preview-simple-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: 48px;
  gap: 16px;
}

.preview-simple-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.preview-simple-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.preview-simple-body {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: #000;
  overflow: hidden;
}

.preview-simple-video {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  outline: none;
}

@media (width <= 1024px) {
  .detail-layout {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(280px, 46vh) minmax(0, 1fr);
  }

  .detail-info {
    border-left: none;
    border-top: 1px solid var(--el-border-color-lighter);
  }
}
</style>
