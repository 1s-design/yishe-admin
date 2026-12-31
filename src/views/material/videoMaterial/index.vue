<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="video-material-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="query" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col
                class="list-page-search-form__col--wide"
                :xs="24"
                :sm="12"
                :md="8"
                :lg="6"
                :xl="5"
              >
                <el-form-item label="关键词">
                  <el-input
                    v-model="query.keyword"
                    size="small"
                    placeholder="素材名称或备注"
                    clearable
                    @keyup.enter="handleSearch"
                    @change="(val: string) => { if (!val) handleSearch(); }"
                  />
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="12" :md="6" :lg="4" :xl="4">
                <el-form-item label="文件类型">
                  <el-select
                    v-model="query.mediaType"
                    size="small"
                    placeholder="全部类型"
                    clearable
                    @change="handleSearch"
                  >
                    <el-option
                      v-for="item in mediaTypeOptions"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="12" :md="6" :lg="4" :xl="4">
                <el-form-item label="用途分类">
                  <el-select
                    v-model="query.category"
                    size="small"
                    placeholder="全部分类"
                    clearable
                    @change="handleSearch"
                  >
                    <el-option
                      v-for="item in categoryOptions"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>

            <div class="list-page-search-form__actions">
              <el-button size="small" type="primary" :icon="Search" :loading="loading" @click="handleSearch">
                搜索
              </el-button>
              <el-button size="small" @click="handleReset">重置</el-button>
              <el-button size="small" type="primary" :icon="Upload" @click="openUploadDialog">
                上传素材
              </el-button>
              <el-button
                size="small"
                type="danger"
                plain
                :disabled="!selectedIds.length"
                @click="handleBatchDelete"
              >
                批量删除{{ selectedIds.length ? ` (${selectedIds.length})` : '' }}
              </el-button>
              <el-button size="small" @click="loadList">刷新</el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #table>
        <div class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat">
          <div class="list-page-table-panel__body">
            <div class="common-table">
              <vxe-grid
                ref="gridRef"
                v-bind="gridOptions"
                :max-height="tableMaxHeight"
                :data="list"
                :loading="loading"
                @checkbox-change="syncSelected"
                @checkbox-all="syncSelected"
              >
                <template #previewSlot="{ row }">
                  <div class="material-thumb" @click="openPreview(row)">
                    <video
                      v-if="getMediaType(row) === 'video'"
                      :src="getStreamUrl(row)"
                      preload="metadata"
                      muted
                      playsinline
                      class="material-thumb__media"
                      @mouseenter="handleThumbHover($event, true)"
                      @mouseleave="handleThumbHover($event, false)"
                    />
                    <img
                      v-else-if="getMediaType(row) === 'image'"
                      :src="getStreamUrl(row)"
                      :alt="row.name"
                      loading="lazy"
                      class="material-thumb__media"
                    />
                    <div
                      v-else-if="getMediaType(row) === 'audio'"
                      class="material-thumb__badge material-thumb__badge--audio"
                    >
                      <span class="badge-icon">♪</span>
                      <span class="badge-text">{{ formatDuration(row.duration) || '音频' }}</span>
                    </div>
                    <div v-else class="material-thumb__badge material-thumb__badge--other">
                      <span class="badge-text">{{ getFileExtLabel(row) }}</span>
                    </div>
                  </div>
                </template>

                <template #nameSlot="{ row }">
                  <div class="material-name-cell">
                    <div class="material-name-row">
                      <el-tag size="small" :type="getMediaTypeTagType(getMediaType(row))">
                        {{ getMediaTypeLabel(getMediaType(row)) }}
                      </el-tag>
                      <span class="material-name-text" @click="openPreview(row)">{{ row.name }}</span>
                    </div>
                    <div v-if="row.description" class="material-desc">{{ row.description }}</div>
                    <div v-if="row.tags?.length" class="material-tags">
                      <el-tag v-for="tag in row.tags.slice(0, 5)" :key="tag" size="small" type="info" effect="plain">
                        {{ tag }}
                      </el-tag>
                    </div>
                  </div>
                </template>

                <template #categorySlot="{ row }">
                  <el-tag size="small" effect="plain">{{ getCategoryLabel(row.category) }}</el-tag>
                </template>

                <template #specSlot="{ row }">
                  <div class="spec-cell">
                    <span>{{ formatFileSize(row.fileSize) }}</span>
                    <span v-if="row.duration || (row.width && row.height)" class="spec-sub">
                      <template v-if="row.duration">{{ formatDuration(row.duration) }}</template>
                      <template v-if="row.duration && row.width && row.height"> · </template>
                      <template v-if="row.width && row.height">{{ row.width }}×{{ row.height }}</template>
                    </span>
                  </div>
                </template>

                <template #urlSlot="{ row }">
                  <span
                    class="mono-path"
                    :title="row.url || ''"
                    @click="copyText(row.url || '')"
                  >
                    {{ row.url || '-' }}
                  </span>
                </template>

                <template #operationSlot="{ row }">
                  <div class="flex items-center">
                    <el-dropdown
                      :persistent="false"
                      class="operation-dropdown"
                      placement="bottom-end"
                      @command="(command: string) => handleOperation(command, row)"
                    >
                      <el-button type="primary" link size="small">
                        操作
                        <el-icon class="el-icon--right"><ArrowDown /></el-icon>
                      </el-button>
                      <template #dropdown>
                        <el-dropdown-menu class="operation-menu-compact">
                          <el-dropdown-item command="preview">预览</el-dropdown-item>
                          <el-dropdown-item command="copy">复制链接</el-dropdown-item>
                          <el-dropdown-item command="edit">编辑</el-dropdown-item>
                          <el-dropdown-item command="delete" divided class="operation-menu-danger">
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
        </div>

        <div class="list-page-panel list-page-panel--flat list-page-table-panel__pagination list-page-table-panel__pagination--flat">
          <el-pagination
            background
            layout="total, prev, pager, next, sizes"
            :total="total"
            :current-page="query.currentPage"
            :page-size="query.pageSize"
            :page-sizes="[10, 20, 50, 100]"
            @current-change="(p: number) => { query.currentPage = p; loadList(); }"
            @size-change="(s: number) => { query.pageSize = s; handleSearch(); }"
          />
        </div>
      </template>
    </ListPageLayout>

    <!-- 上传素材弹窗（统一存云端 COS，支持视频 / 图片 / 音频语音 / 字体字幕等任意文件） -->
    <el-dialog v-model="uploadDialogVisible" title="上传视频制作素材" width="520px" destroy-on-close>
      <el-form :model="uploadForm" label-width="84px">
        <el-form-item label="素材文件" required>
          <el-upload
            drag
            :auto-upload="false"
            :limit="1"
            :on-change="handleFileSelect"
            :on-remove="handleFileRemove"
            style="width: 100%"
          >
            <div class="upload-tip">
              点击或拖拽任意素材文件到此处<br />
              <span class="upload-sub-tip">支持视频、图片、语音/配乐、字体、字幕、JSON 等任意格式，直接存云端</span>
            </div>
          </el-upload>
          <div v-if="uploadMetaHint" class="meta-probe-hint">{{ uploadMetaHint }}</div>
        </el-form-item>
        <el-form-item label="素材名称">
          <el-input v-model="uploadForm.name" placeholder="默认使用原文件名" />
        </el-form-item>
        <el-form-item label="用途分类">
          <el-select v-model="uploadForm.category" style="width: 100%">
            <el-option
              v-for="item in categoryOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="uploadForm.tags" placeholder="多个标签用逗号分隔，如：旁白,背景图,转场" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="uploadForm.description" type="textarea" :rows="2" placeholder="可选备注说明" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uploadDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitUpload">开始上传</el-button>
      </template>
    </el-dialog>

    <!-- 编辑元数据弹窗 -->
    <el-dialog v-model="editDialogVisible" title="编辑素材信息" width="480px" destroy-on-close>
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="素材名称" required>
          <el-input v-model="editForm.name" />
        </el-form-item>
        <el-form-item label="用途分类">
          <el-select v-model="editForm.category" style="width: 100%">
            <el-option
              v-for="item in categoryOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标签">
          <el-input v-model="editForm.tags" placeholder="多个标签用逗号分隔" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editForm.description" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 全类型素材预览弹窗 -->
    <el-dialog
      v-model="previewDialogVisible"
      :title="previewItem?.name || '素材预览'"
      width="760px"
      destroy-on-close
    >
      <div v-if="previewItem" class="preview-body">
        <video
          v-if="getMediaType(previewItem) === 'video'"
          :src="getStreamUrl(previewItem)"
          controls
          autoplay
          class="preview-player"
        />
        <div v-else-if="getMediaType(previewItem) === 'image'" class="preview-image-box">
          <img :src="getStreamUrl(previewItem)" :alt="previewItem.name" class="preview-image" />
        </div>
        <div v-else-if="getMediaType(previewItem) === 'audio'" class="preview-audio-box">
          <div class="preview-audio-title">{{ previewItem.name }}</div>
          <audio :src="getStreamUrl(previewItem)" controls autoplay class="preview-audio" />
        </div>
        <div v-else class="preview-other-box">
          <div class="preview-other-ext">{{ getFileExtLabel(previewItem) }}</div>
          <div class="preview-other-name">{{ previewItem.name }}</div>
          <a :href="getStreamUrl(previewItem)" target="_blank" rel="noopener">
            <el-button type="primary" size="small">打开 / 下载文件</el-button>
          </a>
        </div>

        <div class="preview-info">
          <div class="preview-meta-tags">
            <el-tag size="small" :type="getMediaTypeTagType(getMediaType(previewItem))">
              {{ getMediaTypeLabel(getMediaType(previewItem)) }}
            </el-tag>
            <el-tag size="small" effect="plain">
              {{ getCategoryLabel(previewItem.category) }}
            </el-tag>
            <span class="preview-meta-item">{{ formatFileSize(previewItem.fileSize) }}</span>
            <span v-if="previewItem.duration" class="preview-meta-item">
              {{ formatDuration(previewItem.duration) }}
            </span>
            <span v-if="previewItem.width && previewItem.height" class="preview-meta-item">
              {{ previewItem.width }}×{{ previewItem.height }}
            </span>
          </div>
          <div v-if="previewItem.url" class="preview-path-row">
            <span>文件链接：</span>
            <code>{{ previewItem.url }}</code>
            <el-button link type="primary" size="small" @click="copyText(previewItem.url)">
              复制
            </el-button>
          </div>
        </div>
      </div>
    </el-dialog>
  </ContentWrap>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
import { ElMessage, ElMessageBox, type UploadFile } from 'element-plus'
import { ArrowDown, Search, Upload } from '@element-plus/icons-vue'
import ContentWrap from '@/components/ContentWrap/src/ContentWrap.vue'
import ListPageLayout from '@/components/ListPageLayout/index.vue'
import {
  buildOperationColumn,
  buildTimeColumn,
  commonGridOptions,
  useTableMaxHeight
} from '@/common/table'
import {
  VIDEO_MATERIAL_CATEGORY_OPTIONS,
  VIDEO_MATERIAL_MEDIA_TYPE_OPTIONS,
  batchDeleteVideoMaterial,
  deleteVideoMaterial,
  detectVideoMaterialMediaType,
  getVideoMaterialPage,
  getVideoMaterialStreamUrl,
  updateVideoMaterial,
  uploadVideoMaterial,
  type VideoMaterialItem,
  type VideoMaterialMediaType
} from '@/api/video-material'

defineOptions({ name: 'VideoMaterial' })

const mediaTypeOptions = VIDEO_MATERIAL_MEDIA_TYPE_OPTIONS
const categoryOptions = VIDEO_MATERIAL_CATEGORY_OPTIONS
const categoryMap = new Map(categoryOptions.map((c) => [c.value, c.label]))

const gridRef = ref<any>(null)
const loading = ref(false)
const submitting = ref(false)
const list = shallowRef<VideoMaterialItem[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])
const tableMaxHeight = useTableMaxHeight(240, 360)

const query = reactive({
  currentPage: 1,
  pageSize: 20,
  keyword: '',
  mediaType: '' as '' | VideoMaterialMediaType,
  category: ''
})

const gridOptions = computed(() => ({
  ...commonGridOptions,
  rowConfig: { keyField: 'id' },
  checkboxConfig: { highlight: true },
  columns: [
    { type: 'checkbox', width: 44, align: 'center' },
    { title: '预览', field: 'preview', width: 108, align: 'center', slots: { default: 'previewSlot' } },
    { title: '素材名称', field: 'name', minWidth: 220, slots: { default: 'nameSlot' } },
    { title: '用途分类', field: 'category', width: 135, slots: { default: 'categorySlot' } },
    { title: '规格', field: 'fileSize', width: 150, slots: { default: 'specSlot' } },
    { title: '文件链接', field: 'url', minWidth: 220, showOverflow: true, slots: { default: 'urlSlot' } },
    buildTimeColumn('创建时间', 'createTime', 150),
    buildOperationColumn('operationSlot', 90)
  ]
}))

const uploadDialogVisible = ref(false)
const selectedFile = ref<File | null>(null)
const uploadMetaHint = ref('')
const uploadForm = reactive({
  name: '',
  category: 'video',
  tags: '',
  description: '',
  duration: undefined as number | undefined,
  width: undefined as number | undefined,
  height: undefined as number | undefined
})

const editDialogVisible = ref(false)
const editingId = ref('')
const editForm = reactive({
  name: '',
  category: 'video',
  tags: '',
  description: ''
})

const previewDialogVisible = ref(false)
const previewItem = ref<VideoMaterialItem | null>(null)

function getMediaType(item: VideoMaterialItem): VideoMaterialMediaType {
  return detectVideoMaterialMediaType(item)
}

function getMediaTypeLabel(type: VideoMaterialMediaType) {
  switch (type) {
    case 'video':
      return '视频'
    case 'image':
      return '图片'
    case 'audio':
      return '音频'
    default:
      return '文件'
  }
}

function getMediaTypeTagType(type: VideoMaterialMediaType) {
  switch (type) {
    case 'video':
      return 'primary'
    case 'image':
      return 'success'
    case 'audio':
      return 'warning'
    default:
      return 'info'
  }
}

function getFileExtLabel(item: VideoMaterialItem) {
  const refStr = String(item.url || item.localPath || item.name || '')
  const match = refStr.match(/\.([a-zA-Z0-9]{1,8})(?:\?|$)/)
  return match ? `.${match[1].toUpperCase()}` : 'FILE'
}

function getStreamUrl(item: VideoMaterialItem) {
  return getVideoMaterialStreamUrl(item)
}

function getCategoryLabel(category?: string) {
  return categoryMap.get((category || 'other') as any) || category || '其他'
}

function formatFileSize(bytes?: number | null) {
  if (!bytes || bytes <= 0) return '-'
  const units = ['B', 'KB', 'MB', 'GB']
  let size = Number(bytes)
  let idx = 0
  while (size >= 1024 && idx < units.length - 1) {
    size /= 1024
    idx++
  }
  return `${size.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}

function formatDuration(sec?: number | null) {
  if (!sec || sec <= 0) return ''
  const s = Math.round(sec)
  const mins = Math.floor(s / 60)
  const rem = s % 60
  return mins > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : `${rem}s`
}

async function copyText(text: string) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动复制')
  }
}

function handleThumbHover(e: MouseEvent, enter: boolean) {
  const video = e.target as HTMLVideoElement | null
  if (!video) return
  if (enter) {
    video.play().catch(() => {})
  } else {
    video.pause()
    video.currentTime = 0
  }
}

function syncSelected() {
  const records: VideoMaterialItem[] = gridRef.value?.getCheckboxRecords?.() || []
  selectedIds.value = records.map((r) => r.id)
}

async function loadList() {
  loading.value = true
  try {
    const res: any = await getVideoMaterialPage({
      currentPage: query.currentPage,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      mediaType: query.mediaType || undefined,
      category: query.category || undefined
    })
    const payload = res?.data ?? res
    list.value = Array.isArray(payload?.list) ? payload.list : []
    total.value = Number(payload?.total || 0)
    selectedIds.value = []
  } catch (err: any) {
    ElMessage.error(err?.message || '加载素材列表失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.currentPage = 1
  loadList()
}

function handleReset() {
  query.keyword = ''
  query.mediaType = ''
  query.category = ''
  query.currentPage = 1
  loadList()
}

function openUploadDialog() {
  selectedFile.value = null
  uploadMetaHint.value = ''
  uploadForm.name = ''
  uploadForm.category = 'video'
  uploadForm.tags = ''
  uploadForm.description = ''
  uploadForm.duration = undefined
  uploadForm.width = undefined
  uploadForm.height = undefined
  uploadDialogVisible.value = true
}

function probeSelectedFile(file: File) {
  uploadForm.duration = undefined
  uploadForm.width = undefined
  uploadForm.height = undefined
  const mime = (file.type || '').toLowerCase()
  const lowerName = file.name.toLowerCase()

  const isVideo = mime.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/.test(lowerName)
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/.test(lowerName)
  const isAudio = mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/.test(lowerName)

  if (isVideo) {
    uploadForm.category = 'video'
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.src = url
    video.onloadedmetadata = () => {
      uploadForm.duration = Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : undefined
      uploadForm.width = video.videoWidth || undefined
      uploadForm.height = video.videoHeight || undefined
      const parts = ['视频', formatFileSize(file.size)]
      if (uploadForm.duration) parts.push(formatDuration(uploadForm.duration))
      if (uploadForm.width && uploadForm.height) parts.push(`${uploadForm.width}×${uploadForm.height}`)
      uploadMetaHint.value = `已识别：${parts.join(' · ')}`
      URL.revokeObjectURL(url)
    }
    video.onerror = () => {
      uploadMetaHint.value = `视频 · ${formatFileSize(file.size)}`
      URL.revokeObjectURL(url)
    }
  } else if (isImage) {
    uploadForm.category = 'image'
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    img.onload = () => {
      uploadForm.width = img.naturalWidth || undefined
      uploadForm.height = img.naturalHeight || undefined
      const parts = ['图片', formatFileSize(file.size)]
      if (uploadForm.width && uploadForm.height) parts.push(`${uploadForm.width}×${uploadForm.height}`)
      uploadMetaHint.value = `已识别：${parts.join(' · ')}`
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      uploadMetaHint.value = `图片 · ${formatFileSize(file.size)}`
      URL.revokeObjectURL(url)
    }
  } else if (isAudio) {
    uploadForm.category = 'audio'
    const url = URL.createObjectURL(file)
    const audio = document.createElement('audio')
    audio.preload = 'metadata'
    audio.src = url
    audio.onloadedmetadata = () => {
      uploadForm.duration = Number.isFinite(audio.duration) ? Math.round(audio.duration * 10) / 10 : undefined
      const parts = ['音频', formatFileSize(file.size)]
      if (uploadForm.duration) parts.push(formatDuration(uploadForm.duration))
      uploadMetaHint.value = `已识别：${parts.join(' · ')}`
      URL.revokeObjectURL(url)
    }
    audio.onerror = () => {
      uploadMetaHint.value = `音频 · ${formatFileSize(file.size)}`
      URL.revokeObjectURL(url)
    }
  } else {
    uploadForm.category = /\.(ttf|otf|woff2?|srt|vtt|lrc|json)$/.test(lowerName)
      ? 'font_subtitle'
      : 'other'
    uploadMetaHint.value = `文件 · ${formatFileSize(file.size)}`
  }
}

function handleFileSelect(uploadFile: UploadFile) {
  const raw = uploadFile.raw
  if (!raw) return
  selectedFile.value = raw
  if (!uploadForm.name) {
    uploadForm.name = raw.name.replace(/\.[^.]+$/, '')
  }
  probeSelectedFile(raw)
}

function handleFileRemove() {
  selectedFile.value = null
  uploadMetaHint.value = ''
}

async function submitUpload() {
  if (!selectedFile.value) {
    ElMessage.warning('请先选择素材文件')
    return
  }
  submitting.value = true
  try {
    const fd = new FormData()
    fd.append('file', selectedFile.value)
    if (uploadForm.name.trim()) fd.append('name', uploadForm.name.trim())
    if (uploadForm.category) fd.append('category', uploadForm.category)
    fd.append('storageType', 'cloud')
    if (uploadForm.tags.trim()) fd.append('tags', uploadForm.tags.trim())
    if (uploadForm.description.trim()) fd.append('description', uploadForm.description.trim())
    if (uploadForm.duration) fd.append('duration', String(uploadForm.duration))
    if (uploadForm.width) fd.append('width', String(uploadForm.width))
    if (uploadForm.height) fd.append('height', String(uploadForm.height))

    await uploadVideoMaterial(fd)
    ElMessage.success('上传成功')
    uploadDialogVisible.value = false
    await loadList()
  } catch (err: any) {
    ElMessage.error(err?.message || '上传失败')
  } finally {
    submitting.value = false
  }
}

function openEditDialog(item: VideoMaterialItem) {
  editingId.value = item.id
  editForm.name = item.name
  editForm.category = item.category || 'other'
  editForm.tags = Array.isArray(item.tags) ? item.tags.join(', ') : ''
  editForm.description = item.description || ''
  editDialogVisible.value = true
}

async function submitEdit() {
  if (!editForm.name.trim()) {
    ElMessage.warning('素材名称不能为空')
    return
  }
  submitting.value = true
  try {
    await updateVideoMaterial(editingId.value, {
      name: editForm.name.trim(),
      category: editForm.category,
      tags: editForm.tags,
      description: editForm.description
    })
    ElMessage.success('已保存')
    editDialogVisible.value = false
    await loadList()
  } catch (err: any) {
    ElMessage.error(err?.message || '保存失败')
  } finally {
    submitting.value = false
  }
}

function openPreview(item: VideoMaterialItem) {
  previewItem.value = item
  previewDialogVisible.value = true
}

async function handleDelete(item: VideoMaterialItem) {
  try {
    await ElMessageBox.confirm(`确认删除素材「${item.name}」吗？删除后云端文件将一并清理。`, '删除确认', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    await deleteVideoMaterial(item.id)
    ElMessage.success('已删除')
    await loadList()
  } catch {
    // cancelled
  }
}

async function handleBatchDelete() {
  if (!selectedIds.value.length) return
  try {
    await ElMessageBox.confirm(
      `确认批量删除选中的 ${selectedIds.value.length} 条素材吗？删除后云端文件将一并清理。`,
      '批量删除',
      { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }
    )
    await batchDeleteVideoMaterial(selectedIds.value)
    ElMessage.success('批量删除完成')
    await loadList()
  } catch {
    // cancelled
  }
}

function handleOperation(command: string, row: VideoMaterialItem) {
  switch (command) {
    case 'preview':
      openPreview(row)
      break
    case 'copy':
      copyText(row.url || '')
      break
    case 'edit':
      openEditDialog(row)
      break
    case 'delete':
      handleDelete(row)
      break
  }
}

onMounted(() => {
  loadList()
})
</script>

<style scoped lang="scss">
:deep(.video-material-page) {
  gap: 10px;
  padding: 8px 0 0;
}

:deep(.video-material-page .list-page-layout__main) {
  gap: 10px;
}

:deep(.video-material-page .list-page-filter--flat) {
  gap: 10px;
  padding-bottom: 10px;
}

:deep(.video-material-page .list-page-table-panel__body) {
  padding: 0;
}

:deep(.video-material-page .list-page-table-panel__pagination--flat) {
  padding: 14px 0 0;
  justify-content: flex-end;
  border-top: 1px solid var(--list-page-panel-border, var(--el-border-color-lighter));
}

.material-thumb {
  width: 84px;
  height: 48px;
  border-radius: 6px;
  overflow: hidden;
  background: #111827;
  cursor: pointer;
  margin: 2px auto;
  display: flex;
  align-items: center;
  justify-content: center;

  &__media {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &__badge {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;

    &--audio {
      background: linear-gradient(135deg, #2b2113, #4a3418);
      color: #f3c877;
    }

    &--other {
      background: var(--el-fill-color);
      color: var(--el-text-color-secondary);
      font-family: var(--el-font-family-monospace, monospace);
      font-size: 11px;
    }
  }
}

.material-name-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.material-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.material-name-text {
  font-weight: 500;
  color: var(--el-text-color-primary);
  cursor: pointer;

  &:hover {
    color: var(--el-color-primary);
  }
}

.material-desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.material-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.spec-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

.spec-sub {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.mono-path {
  font-family: var(--el-font-family-monospace, monospace);
  font-size: 12px;
  color: var(--el-text-color-secondary);
  cursor: pointer;

  &:hover {
    color: var(--el-color-primary);
  }
}

.operation-dropdown {
  :deep(.el-button) {
    padding: 2px 0;
  }
}

.upload-tip {
  padding: 14px 8px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.7;
}

.upload-sub-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.meta-probe-hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-color-success);
}

.preview-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.preview-player {
  width: 100%;
  max-height: 460px;
  background: #000;
  border-radius: 8px;
}

.preview-image-box {
  width: 100%;
  max-height: 480px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--el-fill-color-light);
  border-radius: 8px;
  overflow: hidden;
}

.preview-image {
  max-width: 100%;
  max-height: 480px;
  object-fit: contain;
}

.preview-audio-box {
  padding: 28px 24px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.preview-audio-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.preview-audio {
  width: 100%;
}

.preview-other-box {
  padding: 36px 20px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.preview-other-ext {
  font-family: var(--el-font-family-monospace, monospace);
  font-size: 22px;
  font-weight: 700;
  color: var(--el-color-primary);
}

.preview-other-name {
  font-size: 14px;
  color: var(--el-text-color-primary);
}

.preview-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.preview-meta-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.preview-meta-item {
  color: var(--el-text-color-secondary);
}

.preview-path-row {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-secondary);
  word-break: break-all;

  code {
    font-family: var(--el-font-family-monospace, monospace);
    font-size: 12px;
    background: var(--el-fill-color-light);
    padding: 2px 6px;
    border-radius: 4px;
    color: var(--el-text-color-primary);
  }
}
</style>
