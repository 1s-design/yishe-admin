<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="media-content-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <div class="resource-toolbar">
            <div class="resource-toolbar__meta">
              <div class="resource-toolbar__actions">
                <el-select
                  v-model="query.platform"
                  size="small"
                  clearable
                  placeholder="全部平台"
                  style="width: 120px"
                  @change="handleSearch"
                >
                  <el-option
                    v-for="item in MEDIA_PLATFORM_OPTIONS"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>

                <el-select
                  v-model="query.status"
                  size="small"
                  clearable
                  placeholder="全部状态"
                  style="width: 132px"
                  @change="handleSearch"
                >
                  <el-option
                    v-for="(meta, key) in MEDIA_CONTENT_STATUS_META"
                    :key="key"
                    :label="meta.label"
                    :value="key"
                  />
                </el-select>

                <el-input
                  v-model="query.keyword"
                  size="small"
                  clearable
                  placeholder="搜索标题 / 文案"
                  style="width: 200px"
                  @keyup.enter="handleSearch"
                  @clear="handleSearch"
                />

                <el-button size="small" type="primary" @click="openDialog()">
                  新建工单
                </el-button>
                <el-button size="small" @click="getList">刷新</el-button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <template #table>
        <div class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat">
          <div class="list-page-table-panel__body">
            <div class="common-table">
              <vxe-grid
                v-bind="gridOptions"
                :max-height="gridOptions.maxHeight"
                :data="list"
                :loading="loading"
              >
                <template #coverSlot="{ row }">
                  <el-image lazy
                    v-if="row.coverUrl"
                    :src="getFastPreviewImageUrl(row.coverUrl, { width: 160 }) || (row.coverUrl)"
                    :preview-src-list="[row.coverUrl]"
                    preview-teleported
                    fit="cover"
                    class="content-cover-thumb"
                  />
                  <div v-else class="content-cover-placeholder">无封面</div>
                </template>

                <template #titleSlot="{ row }">
                  <div class="content-title-cell">
                    <div class="content-title-main" @click="openDetail(row.id)">
                      {{ row.title }}
                    </div>
                    <div class="content-title-sub">
                      {{ row.body }}
                    </div>
                  </div>
                </template>

                <template #platformSlot="{ row }">
                  <div class="content-platform-cell">
                    <el-tag size="small" effect="plain">{{ row.platform }}</el-tag>
                    <span class="content-variant-text">{{ row.variant }}</span>
                  </div>
                </template>

                <template #statusSlot="{ row }">
                  <el-tag
                    size="small"
                    effect="plain"
                    :type="getStatusMeta(row.status).type"
                  >
                    {{ getStatusMeta(row.status).label }}
                  </el-tag>
                </template>

                <template #assetsSlot="{ row }">
                  <div class="content-asset-chips">
                    <span
                      class="asset-chip"
                      :class="{ 'asset-chip--ready': Boolean(row.audioUrl) }"
                    >
                      语音
                    </span>
                    <span
                      class="asset-chip"
                      :class="{ 'asset-chip--ready': Boolean(row.coverUrl) }"
                    >
                      封面
                    </span>
                    <span
                      class="asset-chip"
                      :class="{ 'asset-chip--ready': Boolean(row.videoUrl) }"
                    >
                      视频
                    </span>
                  </div>
                </template>

                <template #qcSlot="{ row }">
                  <template v-if="row.qcScore !== null && row.qcScore !== undefined">
                    <el-tag
                      size="small"
                      effect="plain"
                      :type="
                        row.qcStatus === 'passed'
                          ? 'success'
                          : row.qcStatus === 'warning'
                            ? 'warning'
                            : 'danger'
                      "
                      class="cursor-pointer"
                      @click="openDetail(row.id)"
                    >
                      {{ row.qcScore }}分 ·
                      {{
                        row.qcStatus === 'passed'
                          ? '通过'
                          : row.qcStatus === 'warning'
                            ? '预警'
                            : '拦截'
                      }}
                    </el-tag>
                  </template>
                  <span v-else class="text-xs text-[var(--el-text-color-secondary)]">未质检</span>
                </template>

                <template #createTimeSlot="{ row }">
                  <span class="table-time-text">{{ formatDate(row.createTime) }}</span>
                </template>

                <template #operationSlot="{ row }">
                  <div class="flex justify-start">
                    <el-dropdown :persistent="false"
                      class="operation-dropdown"
                      placement="bottom-end"
                      @command="(cmd) => handleCommand(String(cmd), row)"
                    >
                      <el-button type="primary" link size="small" class="operation-trigger-button">
                        操作
                      </el-button>
                      <template #dropdown>
                        <el-dropdown-menu class="operation-menu-compact">
                          <el-dropdown-item command="detail">查看详情 / 质检</el-dropdown-item>
                          <el-dropdown-item command="run">运行流水线</el-dropdown-item>
                          <el-dropdown-item command="qc">仅执行质检</el-dropdown-item>
                          <el-dropdown-item v-if="row.videoRecordId" command="sync-video">
                            同步视频结果
                          </el-dropdown-item>
                          <el-dropdown-item command="edit">编辑文案</el-dropdown-item>
                          <el-dropdown-item command="delete" divided class="operation-menu-item--danger">
                            删除
                          </el-dropdown-item>
                        </el-dropdown-menu>
                      </template>
                    </el-dropdown>
                  </div>
                </template>
              </vxe-grid>
            </div>
          </div>

          <div class="content-pagination">
            <el-pagination
              v-model:current-page="query.page"
              v-model:page-size="query.pageSize"
              size="small"
              layout="total, prev, pager, next"
              :total="total"
              @current-change="getList"
            />
          </div>
        </div>
      </template>
    </ListPageLayout>

    <MediaContentDialog ref="dialogRef" @success="getList" />
    <MediaContentDetailDrawer ref="detailRef" @changed="getList" />
  </ContentWrap>
</template>

<script setup lang="ts">
import { getFastPreviewImageUrl } from "@/utils/image";
import { onMounted, reactive, ref, watchEffect, shallowRef } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { buildOperationColumn, buildTimeColumn, commonGridOptions, useSharedWindowSize } from '@/common/table'
import { formatDate } from '@/utils/formatTime'
import ListPageLayout from '@/components/ListPageLayout/index.vue'
import { MEDIA_PLATFORM_OPTIONS } from '@/api/media-account'
import {
  MEDIA_CONTENT_STATUS_META,
  checkMediaContentQc,
  deleteMediaContent,
  getMediaContentPage,
  runMediaContentPipeline,
  syncMediaContentVideo,
  type MediaContentItem,
} from '@/api/media-content'
import MediaContentDialog from './components/MediaContentDialog.vue'
import MediaContentDetailDrawer from './components/MediaContentDetailDrawer.vue'

const loading = ref(false)
const list = shallowRef<MediaContentItem[]>([])
const total = ref(0)
const dialogRef = ref()
const detailRef = ref()

const query = reactive({
  page: 1,
  pageSize: 20,
  platform: '',
  status: '',
  keyword: '',
})

const { height } = useSharedWindowSize()

const gridOptions = ref({
  ...commonGridOptions,
  maxHeight: Math.max(height.value - 320, 360),
  rowConfig: { keyField: 'id', height: 64 },
  columns: [
    { title: '封面', field: 'coverUrl', width: 76, slots: { default: 'coverSlot' } },
    { title: '标题与文案', field: 'title', minWidth: 260, slots: { default: 'titleSlot' } },
    { title: '平台/变体', field: 'platform', width: 120, slots: { default: 'platformSlot' } },
    { title: '状态', field: 'status', width: 112, slots: { default: 'statusSlot' } },
    { title: '产物就绪', field: 'assets', width: 154, slots: { default: 'assetsSlot' } },
    { title: '质检门禁', field: 'qcScore', width: 116, slots: { default: 'qcSlot' } },
    { ...buildTimeColumn('创建时间', 'createTime', 164), slots: { default: 'createTimeSlot' } },
    buildOperationColumn('operationSlot'),
  ],
})

watchEffect(() => {
  gridOptions.value.maxHeight = Math.max(height.value - 320, 360)
})

const getStatusMeta = (status: string) =>
  MEDIA_CONTENT_STATUS_META[status] || { label: status, type: 'info' as const }

const getList = async () => {
  loading.value = true
  try {
    const res: any = await getMediaContentPage({
      page: query.page,
      pageSize: query.pageSize,
      platform: query.platform || undefined,
      status: query.status || undefined,
      keyword: query.keyword.trim() || undefined,
    })
    list.value = Array.isArray(res?.list) ? res.list : []
    total.value = Number(res?.total || 0)
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  query.page = 1
  getList()
}

const openDialog = (id?: string) => {
  dialogRef.value?.open(id)
}

const openDetail = (id: string) => {
  detailRef.value?.open(id)
}

const handleCommand = async (command: string, row: MediaContentItem) => {
  if (command === 'detail') {
    openDetail(row.id)
    return
  }
  if (command === 'edit') {
    openDialog(row.id)
    return
  }
  if (command === 'qc') {
    const res: any = await checkMediaContentQc({ contentId: row.id })
    ElMessage.success(`质检完成：${res?.report?.score ?? '-'} 分`)
    await getList()
    return
  }
  if (command === 'run') {
    const res: any = await runMediaContentPipeline(row.id, {})
    if (res?.status === 'qc_failed') {
      ElMessage.warning('质检拦截，请点击详情查看命中项')
    } else {
      ElMessage.success('流水线已执行')
    }
    await getList()
    return
  }
  if (command === 'sync-video') {
    const res: any = await syncMediaContentVideo(row.id)
    ElMessage.success(res?.videoUrl ? '视频已同步' : `当前视频状态：${res?.videoStatus || '处理中'}`)
    await getList()
    return
  }
  if (command === 'delete') {
    try {
      await ElMessageBox.confirm('确认删除该内容工单吗？', '提示', { type: 'warning' })
      await deleteMediaContent(row.id)
      ElMessage.success('已删除')
      await getList()
    } catch {}
  }
}

onMounted(() => {
  getList()
})
</script>

<style scoped>
:deep(.media-content-page) {
  gap: 10px;
  padding: 8px 0 0;
}

:deep(.media-content-page .resource-toolbar) {
  justify-content: flex-start;
}

:deep(.media-content-page .resource-toolbar__meta) {
  flex: 0 1 auto;
}

:deep(.media-content-page .list-page-layout__main) {
  gap: 10px;
}

:deep(.media-content-page .list-page-filter--flat) {
  padding-bottom: 10px;
}

.content-cover-thumb {
  width: 44px;
  height: 52px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color-lighter);
}

.content-cover-placeholder {
  width: 44px;
  height: 52px;
  border-radius: 4px;
  border: 1px dashed var(--el-border-color);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: var(--el-text-color-placeholder);
}

.content-title-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.35;
}

.content-title-main {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content-title-main:hover {
  color: var(--el-color-primary);
}

.content-title-sub {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content-platform-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.content-variant-text {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.content-asset-chips {
  display: flex;
  align-items: center;
  gap: 4px;
}

.asset-chip {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}

.asset-chip--ready {
  color: var(--el-color-success);
  border-color: var(--el-color-success-light-7);
  background: var(--el-color-success-light-9);
}

.content-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 10px 4px 2px;
}
</style>
