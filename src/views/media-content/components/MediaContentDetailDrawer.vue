<template>
  <el-drawer
    v-model="visible"
    title="内容工单详情与质检报告"
    size="540px"
    destroy-on-close
  >
    <div v-if="record" class="detail-body">
      <div class="detail-header-bar">
        <div class="detail-badges">
          <el-tag size="small" effect="plain">{{ record.platform }}</el-tag>
          <el-tag size="small" effect="plain" type="info">{{ record.variant }}</el-tag>
          <el-tag
            size="small"
            effect="plain"
            :type="statusMeta.type"
          >
            {{ statusMeta.label }}
          </el-tag>
          <el-tag
            v-if="record.qcScore !== null && record.qcScore !== undefined"
            size="small"
            effect="plain"
            :type="
              record.qcStatus === 'passed'
                ? 'success'
                : record.qcStatus === 'warning'
                  ? 'warning'
                  : 'danger'
            "
          >
            质检 {{ record.qcScore }} 分
          </el-tag>
        </div>

        <div class="detail-actions">
          <el-switch
            v-model="autoApprove"
            size="small"
            active-text="达标自动放行"
          />
          <el-button size="small" :loading="actionLoading" @click="handleRunQc">
            仅质检
          </el-button>
          <el-button
            v-if="record.videoRecordId"
            size="small"
            :loading="actionLoading"
            @click="handleSyncVideo"
          >
            同步视频
          </el-button>
          <el-button
            size="small"
            type="primary"
            :loading="actionLoading"
            @click="handleRunPipeline(false)"
          >
            运行流水线
          </el-button>
          <el-button
            size="small"
            type="success"
            plain
            :loading="actionLoading"
            @click="handleRunPipeline(true)"
          >
            质检并入队发布
          </el-button>
        </div>
      </div>

      <div v-if="record.errorMessage" class="detail-error-box">
        最近异常：{{ record.errorMessage }}
      </div>

      <div class="detail-section">
        <div class="detail-section__title">文案内容</div>
        <div class="detail-title">{{ record.title }}</div>
        <div v-if="record.subtitle" class="detail-subtitle">{{ record.subtitle }}</div>
        <div class="detail-text">{{ record.body }}</div>
        <div v-if="record.tags?.length" class="detail-tags">
          <el-tag v-for="t in record.tags" :key="t" size="small" effect="plain">
            #{{ t }}
          </el-tag>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section__title">生成产物预览</div>
        <div class="asset-grid">
          <div class="asset-card">
            <div class="asset-card__label">封面图</div>
            <el-image
              v-if="record.coverUrl"
              :src="record.coverUrl"
              :preview-src-list="[record.coverUrl]"
              fit="cover"
              class="asset-cover"
            />
            <div v-else class="asset-empty">未生成</div>
          </div>

          <div class="asset-card">
            <div class="asset-card__label">
              配音音频
              <span v-if="record.audioDuration" class="muted">
                ({{ Number(record.audioDuration).toFixed(1) }}s)
              </span>
            </div>
            <audio
              v-if="record.audioUrl"
              :src="record.audioUrl"
              controls
              class="asset-audio"
            />
            <div v-else class="asset-empty">未生成</div>
          </div>
        </div>

        <div v-if="record.videoUrl" class="asset-video-wrap">
          <div class="asset-card__label">成片视频</div>
          <video :src="record.videoUrl" controls class="asset-video" />
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section__title">
          自动质检报告
          <span v-if="record.qcReport" class="muted">
            (最高历史相似度 {{ ((record.qcReport.maxSimilarity || 0) * 100).toFixed(1) }}%)
          </span>
        </div>

        <template v-if="record.qcReport">
          <div
            v-if="!record.qcReport.findings?.length"
            class="qc-pass-note"
          >
            全部规则通过，未命中违禁词、红线或重复项，允许自动放行。
          </div>
          <div v-else class="qc-findings">
            <div
              v-for="(item, idx) in record.qcReport.findings"
              :key="idx"
              class="qc-finding-item"
              :class="`qc-finding-item--${item.severity}`"
            >
              <span class="qc-finding-badge">
                {{ item.severity === 'blocker' ? '拦截' : '提示' }}
              </span>
              <span class="qc-finding-msg">{{ item.message }}</span>
            </div>
          </div>
        </template>
        <div v-else class="asset-empty">尚未执行质检</div>
      </div>

      <div v-if="record.publishMessageId" class="detail-section">
        <div class="detail-section__title">发布入队信息</div>
        <div class="detail-kv">
          <span>队列任务 ID：<code>{{ record.publishMessageId }}</code></span>
          <span>审核状态：{{ record.publishReviewStatus || '-' }}</span>
        </div>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  MEDIA_CONTENT_STATUS_META,
  checkMediaContentQc,
  getMediaContentDetail,
  runMediaContentPipeline,
  syncMediaContentVideo,
  type MediaContentItem,
} from '@/api/media-content'

const emit = defineEmits<{ (e: 'changed'): void }>()

const visible = ref(false)
const actionLoading = ref(false)
const autoApprove = ref(true)
const record = ref<MediaContentItem | null>(null)

const statusMeta = computed(() => {
  const key = record.value?.status || 'draft'
  return MEDIA_CONTENT_STATUS_META[key] || { label: key, type: 'info' as const }
})

const reload = async (id: string) => {
  const detail: any = await getMediaContentDetail(id)
  record.value = detail || null
}

const open = async (id: string) => {
  visible.value = true
  await reload(id)
}

const handleRunQc = async () => {
  if (!record.value) return
  actionLoading.value = true
  try {
    const res: any = await checkMediaContentQc({ contentId: record.value.id })
    await reload(record.value.id)
    emit('changed')
    ElMessage.success(`质检完成：${res?.report?.score ?? '-'} 分（${res?.report?.qcStatus || '-'}）`)
  } finally {
    actionLoading.value = false
  }
}

const handleSyncVideo = async () => {
  if (!record.value) return
  actionLoading.value = true
  try {
    const res: any = await syncMediaContentVideo(record.value.id)
    await reload(record.value.id)
    emit('changed')
    ElMessage.success(res?.videoUrl ? '视频地址已同步' : `当前视频状态：${res?.videoStatus || '处理中'}`)
  } finally {
    actionLoading.value = false
  }
}

const handleRunPipeline = async (submitPublish: boolean) => {
  if (!record.value) return
  actionLoading.value = true
  try {
    const res: any = await runMediaContentPipeline(record.value.id, {
      submitPublish,
      autoApprove: autoApprove.value,
    })
    await reload(record.value.id)
    emit('changed')
    if (res?.status === 'qc_failed') {
      ElMessage.warning('流水线在质检阶段拦截，请查看下方命中项')
    } else if (res?.status === 'published_queued') {
      ElMessage.success('已通过质检并进入发布队列')
    } else {
      ElMessage.success('流水线执行完成')
    }
  } finally {
    actionLoading.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.detail-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-size: 13px;
}

.detail-header-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.detail-badges,
.detail-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.detail-error-box {
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-color-danger);
  background: var(--el-color-danger-light-9);
  border: 1px solid var(--el-color-danger-light-7);
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.detail-section__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.detail-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.detail-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.detail-text {
  white-space: pre-wrap;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-lighter);
  padding: 8px 10px;
  border-radius: 6px;
}

.detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.asset-grid {
  display: grid;
  grid-template-columns: 140px 1fr;
  gap: 10px;
}

.asset-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.asset-card__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.asset-cover {
  width: 100%;
  height: 150px;
  border-radius: 4px;
}

.asset-audio {
  width: 100%;
  height: 36px;
}

.asset-video-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.asset-video {
  width: 100%;
  max-height: 260px;
  border-radius: 6px;
  background: #000;
}

.asset-empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.muted {
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.qc-pass-note {
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-color-success);
  background: var(--el-color-success-light-9);
  border: 1px solid var(--el-color-success-light-7);
}

.qc-findings {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.qc-finding-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  font-size: 12px;
  border: 1px solid var(--el-border-color-lighter);
}

.qc-finding-item--blocker {
  background: var(--el-color-danger-light-9);
  border-color: var(--el-color-danger-light-7);
  color: var(--el-color-danger);
}

.qc-finding-item--warning {
  background: var(--el-color-warning-light-9);
  border-color: var(--el-color-warning-light-7);
  color: var(--el-color-warning-dark-2);
}

.qc-finding-badge {
  font-weight: 600;
  flex-shrink: 0;
}

.detail-kv {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
</style>
