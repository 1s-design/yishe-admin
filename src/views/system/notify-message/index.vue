<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="notify-message-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat notify-filter-stack">
          <div class="notify-toolbar">
            <div class="notify-tabs">
              <button
                type="button"
                class="notify-tab"
                :class="{ 'is-active': activeTab === 'received' }"
                @click="switchTab('received')"
              >
                <span>我收到的</span>
                <span v-if="summaryTotalUnread > 0" class="notify-tab__count">
                  {{ summaryTotalUnread > 99 ? '99+' : summaryTotalUnread }}
                </span>
              </button>
              <button
                v-if="isAdmin"
                type="button"
                class="notify-tab"
                :class="{ 'is-active': activeTab === 'sent' }"
                @click="switchTab('sent')"
              >
                <span>我发出的</span>
              </button>
            </div>

            <div class="notify-actions">
              <template v-if="selectedIds.length > 0">
                <span class="notify-selected-meta">已选 {{ selectedIds.length }}</span>
                <el-button
                  v-if="activeTab === 'received'"
                  size="small"
                  :disabled="loading"
                  @click="handleBatchMarkRead"
                >
                  标为已读
                </el-button>
                <el-button
                  size="small"
                  :disabled="loading"
                  @click="handleBatchDelete"
                >
                  删除选中
                </el-button>
                <el-button size="small" link @click="clearSelection">
                  取消
                </el-button>
                <span class="notify-actions__divider"></span>
              </template>

              <el-button
                v-if="activeTab === 'received'"
                size="small"
                :disabled="loading || currentScopeUnreadCount === 0"
                @click="handleMarkAllRead"
              >
                {{ markAllReadLabel }}
              </el-button>

              <el-dropdown
                v-if="activeTab === 'received'"
                trigger="click"
                :disabled="loading || (summaryTotalCount === 0 && total === 0)"
                @command="handleClearCommand"
              >
                <el-button
                  size="small"
                  :disabled="loading || (summaryTotalCount === 0 && total === 0)"
                >
                  清空
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu class="operation-menu-compact">
                    <el-dropdown-item command="read" :disabled="readTotalCount === 0">
                      <span>清空已读消息{{ readTotalCount > 0 ? ` (${readTotalCount})` : '' }}</span>
                    </el-dropdown-item>
                    <el-dropdown-item
                      v-if="selectedBizMeta"
                      command="biz"
                      :disabled="selectedBizMeta.totalCount === 0"
                    >
                      <span>清空「{{ selectedBizMeta.label }}」({{ selectedBizMeta.totalCount }})</span>
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="all"
                      divided
                      class="operation-menu-item--danger"
                    >
                      <span>清空全部消息{{ summaryTotalCount > 0 ? ` (${summaryTotalCount})` : '' }}</span>
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>

              <el-button
                v-else
                size="small"
                :disabled="loading || total === 0"
                @click="handleClearSent"
              >
                清空发出
              </el-button>

              <el-button
                v-if="isAdmin"
                size="small"
                type="primary"
                @click="handleSendMessage"
              >
                发送消息
              </el-button>
            </div>
          </div>

          <div v-if="activeTab === 'received'" class="notify-filter-bar">
            <el-select
              v-model="selectedBizType"
              size="small"
              clearable
              placeholder="全部业务类型"
              class="notify-select-biz"
              @change="handleFilterChange"
            >
              <template #prefix>
                <span
                  v-if="selectedBizMeta"
                  class="notify-dot"
                  :style="{ backgroundColor: selectedBizMeta.color }"
                ></span>
              </template>
              <el-option
                v-for="item in summaryItems"
                :key="item.code"
                :label="item.label"
                :value="item.code"
              >
                <div class="notify-select-option">
                  <span class="notify-select-option__left">
                    <span
                      class="notify-dot"
                      :style="{ backgroundColor: item.color }"
                    ></span>
                    <span>{{ item.label }}</span>
                  </span>
                  <span v-if="item.unreadCount > 0" class="notify-select-option__unread">
                    {{ item.unreadCount > 99 ? '99+' : item.unreadCount }}
                  </span>
                  <span v-else-if="item.totalCount > 0" class="notify-select-option__total">
                    {{ item.totalCount }}
                  </span>
                </div>
              </el-option>
            </el-select>

            <el-select
              v-model="quickFilter"
              size="small"
              clearable
              placeholder="全部状态"
              class="notify-select-status"
              @change="handleFilterChange"
            >
              <el-option
                v-for="opt in quickFilterOptions"
                :key="opt.key"
                :label="opt.label"
                :value="opt.key"
              />
            </el-select>

            <el-input
              v-model="keyword"
              size="small"
              clearable
              placeholder="搜索标题或内容"
              class="notify-search-input"
              @keyup.enter="handleSearch"
              @clear="handleSearch"
            />

            <el-button size="small" @click="handleSearch">搜索</el-button>
            <el-button
              v-if="hasActiveFilter"
              size="small"
              link
              @click="handleResetFilters"
            >
              重置
            </el-button>

            <span class="notify-stats">
              <template v-if="summaryTotalUnread > 0">未读 {{ summaryTotalUnread }} · </template>共 {{ total }} 条
            </span>
          </div>
        </div>
      </template>

      <template #table>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat"
        >
          <div class="list-page-table-panel__body">
            <div class="common-table">
              <vxe-grid
                ref="gridRef"
                v-bind="gridOptions"
                :data="dataList"
                :loading="loading"
                @checkbox-change="handleCheckboxChange"
                @checkbox-all="handleCheckboxAllChange"
              >
                <template #bizType_default="{ row }">
                  <span class="notify-biz-cell">
                    <span
                      class="notify-dot"
                      :style="{ backgroundColor: getRowBizMeta(row).color }"
                    ></span>
                    <span class="notify-biz-cell__label">{{ getRowBizMeta(row).label }}</span>
                  </span>
                </template>

                <template #level_default="{ row }">
                  <span
                    class="notify-level-text"
                    :class="`is-${resolveRowLevel(row)}`"
                  >
                    {{ getLevelLabel(resolveRowLevel(row)) }}
                  </span>
                </template>

                <template #content_default="{ row }">
                  <div class="notify-content-cell" @click="handleOpenDetail(row)">
                    <div class="notify-content-cell__head">
                      <span
                        v-if="activeTab === 'received' && !row.readStatus"
                        class="notify-unread-dot"
                        title="未读"
                      ></span>
                      <span
                        class="notify-content-cell__title"
                        :class="{ 'is-read': activeTab === 'received' && row.readStatus }"
                      >
                        {{ getContentTitle(row) }}
                      </span>
                    </div>
                    <div class="notify-content-cell__text">
                      {{ getContentBody(row) }}
                    </div>
                  </div>
                </template>

                <template #readStatus_default="{ row }">
                  <span
                    class="notify-status-text"
                    :class="{ 'is-unread': !row.readStatus }"
                  >
                    {{ row.readStatus ? '已读' : '未读' }}
                  </span>
                </template>

                <template #operationDefaultSlot="{ row }">
                  <div class="notify-row-actions">
                    <el-button
                      type="primary"
                      link
                      size="small"
                      @click="handleOpenDetail(row)"
                    >
                      详情
                    </el-button>
                    <el-button
                      v-if="activeTab === 'received' && !row.readStatus"
                      type="primary"
                      link
                      size="small"
                      @click="handleMarkRead(row)"
                    >
                      已读
                    </el-button>
                    <el-button
                      type="danger"
                      link
                      size="small"
                      @click="handleDeleteSingle(row)"
                    >
                      删除
                    </el-button>
                  </div>
                </template>

                <template #empty>
                  <div class="notify-empty">
                    <span class="notify-empty__text">
                      {{ hasActiveFilter ? '当前筛选条件下暂无消息' : '暂无消息' }}
                    </span>
                    <el-button
                      v-if="hasActiveFilter"
                      size="small"
                      link
                      type="primary"
                      @click="handleResetFilters"
                    >
                      重置筛选
                    </el-button>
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
          <pagination
            :total="total"
            v-model:page="queryParams.currentPage"
            v-model:limit="queryParams.pageSize"
            @pagination="fetchList"
          />
        </div>
      </template>
    </ListPageLayout>

    <el-dialog
      v-model="detailVisible"
      :title="detailRow ? getContentTitle(detailRow) : '消息详情'"
      width="560px"
      destroy-on-close
    >
      <div v-if="detailRow" class="notify-detail">
        <div class="notify-detail__meta">
          <span class="notify-biz-cell">
            <span
              class="notify-dot"
              :style="{ backgroundColor: getRowBizMeta(detailRow).color }"
            ></span>
            <span>{{ getRowBizMeta(detailRow).label }}</span>
          </span>
          <span class="notify-detail__sep">·</span>
          <span class="notify-level-text" :class="`is-${resolveRowLevel(detailRow)}`">
            {{ getLevelLabel(resolveRowLevel(detailRow)) }}
          </span>
          <template v-if="activeTab === 'received'">
            <span class="notify-detail__sep">·</span>
            <span class="notify-status-text" :class="{ 'is-unread': !detailRow.readStatus }">
              {{ detailRow.readStatus ? '已读' : '未读' }}
            </span>
          </template>
          <span class="notify-detail__time">{{ formatDetailTime(detailRow.createTime) }}</span>
        </div>

        <div class="notify-detail__body">
          {{ detailRow.templateContent || '-' }}
        </div>

        <div v-if="detailParsedParams" class="notify-detail__params">
          <div class="notify-detail__params-title">附加参数</div>
          <pre class="notify-detail__params-pre">{{ detailParsedParams }}</pre>
        </div>

        <div v-if="detailRow.templateCode" class="notify-detail__code">
          事件编码：<code>{{ detailRow.templateCode }}</code>
        </div>
      </div>

      <template #footer>
        <div class="notify-detail__footer">
          <el-button
            v-if="detailRow"
            size="small"
            type="danger"
            link
            @click="handleDeleteFromDetail"
          >
            删除
          </el-button>
          <div class="notify-detail__footer-right">
            <el-button
              v-if="detailRow"
              size="small"
              @click="handleCopyDetailContent"
            >
              复制内容
            </el-button>
            <el-button size="small" @click="detailVisible = false">关闭</el-button>
          </div>
        </div>
      </template>
    </el-dialog>

    <SendMessageDialog ref="sendDialogRef" @success="handleSendSuccess" />
  </ContentWrap>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, reactive, ref, watchEffect } from 'vue'
import type { VxeGridInstance, VxeGridProps } from 'vxe-table'
import { ElMessage, ElMessageBox } from 'element-plus'
import { buildOperationColumn, buildTimeColumn, commonGridOptions, useSharedWindowHeight } from '@/common/table'
import ContentWrap from '@/components/ContentWrap/src/ContentWrap.vue'
import ListPageLayout from '@/components/ListPageLayout/index.vue'
import Pagination from '@/components/Pagination/index.vue'
import { useUserStore } from '@/store/modules/user'
import {
  getMyNotifyMessagePage,
  getNotifyUnreadSummary,
  getSentNotifyMessagePage,
  updateAllNotifyMessageRead,
  updateNotifyMessageRead,
  deleteNotifyMessage,
  clearAllNotifyMessage,
  clearNotifyMessages,
  type NotifyBizTypeMeta,
  type NotifyMessageLevel,
  type NotifyMessageVO,
  type NotifyUnreadSummary,
  type NotifyUnreadSummaryItem
} from '@/api/system/notify/message'
import SendMessageDialog from './components/SendMessageDialog.vue'

defineOptions({ name: 'SystemNotifyMessage' })

type TabName = 'received' | 'sent'
type QuickFilterKey = '' | 'unread' | 'error' | 'warning' | 'success'
type ClearCommand = 'read' | 'biz' | 'all'

const quickFilterOptions: Array<{ key: Exclude<QuickFilterKey, ''>; label: string }> = [
  { key: 'unread', label: '仅未读' },
  { key: 'error', label: '仅异常' },
  { key: 'warning', label: '仅警告' },
  { key: 'success', label: '仅成功' }
]

const FALLBACK_BIZ_META: NotifyBizTypeMeta = {
  code: 'system',
  label: '系统通知',
  color: '#64748B',
  bgColor: '#F8FAFC',
  icon: 'ep:bell',
  sfSymbol: 'bell.fill',
  category: 'system',
  order: 99
}

const userStore = useUserStore()
const isAdmin = computed(() => !!userStore.user?.isAdmin)

const gridRef = ref<VxeGridInstance<NotifyMessageVO>>()
const activeTab = ref<TabName>('received')
const selectedBizType = ref<string>('')
const quickFilter = ref<QuickFilterKey>('')
const keyword = ref<string>('')

const loading = ref(false)
const dataList = ref<NotifyMessageVO[]>([])
const total = ref(0)
const selectedIds = ref<number[]>([])
const summaryItems = ref<NotifyUnreadSummaryItem[]>([])
const summaryTotalUnread = ref(0)

const detailVisible = ref(false)
const detailRow = ref<NotifyMessageVO | null>(null)
const sendDialogRef = ref<InstanceType<typeof SendMessageDialog>>()

const queryParams = reactive({
  currentPage: 1,
  pageSize: 20
})

const summaryTotalCount = computed(() =>
  summaryItems.value.reduce((acc, item) => acc + Number(item.totalCount || 0), 0)
)

const readTotalCount = computed(() =>
  Math.max(summaryTotalCount.value - summaryTotalUnread.value, 0)
)

const selectedBizMeta = computed(
  () => summaryItems.value.find((item) => item.code === selectedBizType.value) || null
)

const hasActiveFilter = computed(
  () => Boolean(selectedBizType.value || quickFilter.value || keyword.value.trim())
)

const currentScopeUnreadCount = computed(() => {
  if (!selectedBizType.value) return summaryTotalUnread.value
  return selectedBizMeta.value?.unreadCount ?? 0
})

const markAllReadLabel = computed(() => {
  if (selectedBizMeta.value) {
    return `已读「${selectedBizMeta.value.label}」`
  }
  return '全部已读'
})

const detailParsedParams = computed(() => {
  const raw = detailRow.value?.templateParams
  if (!raw || !raw.trim()) return ''
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && Object.keys(parsed).length === 0) {
      return ''
    }
    return JSON.stringify(parsed, null, 2)
  } catch {
    return raw
  }
})

const height = useSharedWindowHeight()

const gridOptions = ref<VxeGridProps<NotifyMessageVO>>({
  ...commonGridOptions,
  maxHeight: Math.max(height.value - 295, 340),
  rowConfig: {
    keyField: 'id'
  },
  checkboxConfig: {
    reserve: true
  },
  columns: [
    { type: 'checkbox', width: 42, reserve: true },
    {
      title: '业务类型',
      field: 'bizType',
      width: 112,
      slots: { default: 'bizType_default' }
    },
    {
      title: '级别',
      field: 'level',
      width: 72,
      slots: { default: 'level_default' }
    },
    {
      title: '消息内容',
      field: 'content',
      minWidth: 340,
      slots: { default: 'content_default' }
    },
    {
      title: '状态',
      field: 'readStatus',
      width: 72,
      visible: activeTab.value === 'received',
      slots: { default: 'readStatus_default' }
    },
    buildTimeColumn('时间', 'createTime'),
    buildOperationColumn('operationDefaultSlot', 136)
  ]
})

watchEffect(() => {
  gridOptions.value.maxHeight = Math.max(
    height.value - (activeTab.value === 'received' ? 295 : 255),
    340
  )
})

const syncNavbarUnreadCount = (count: number) => {
  window.dispatchEvent(
    new CustomEvent('notify-message-unread-change', {
      detail: { count: Math.max(0, Number(count || 0)) }
    })
  )
}

const getRowBizMeta = (row: NotifyMessageVO): NotifyBizTypeMeta => {
  if (row.bizTypeMeta) return row.bizTypeMeta
  if (row.bizType) {
    const matched = summaryItems.value.find((item) => item.code === row.bizType)
    if (matched) return matched
  }
  return FALLBACK_BIZ_META
}

const resolveRowLevel = (row: NotifyMessageVO): NotifyMessageLevel => {
  const raw = String(row.level || '').toLowerCase()
  if (raw === 'info' || raw === 'success' || raw === 'warning' || raw === 'error') {
    return raw
  }
  const code = String(row.templateCode || '').toLowerCase()
  if (code.endsWith('.failed') || code.includes('error') || code.includes('fail')) return 'error'
  if (code.endsWith('.completed') || code.endsWith('.success')) return 'success'
  if (code.includes('warn') || code.includes('timeout')) return 'warning'
  return 'info'
}

const getLevelLabel = (level: NotifyMessageLevel): string => {
  switch (level) {
    case 'success':
      return '成功'
    case 'warning':
      return '警告'
    case 'error':
      return '异常'
    default:
      return '通知'
  }
}

const getContentTitle = (row: NotifyMessageVO): string => {
  if (row.messageType === 1) {
    return row.templateNickname || '人工消息'
  }
  return row.templateNickname || getRowBizMeta(row).label || '系统通知'
}

const getContentBody = (row: NotifyMessageVO): string => {
  return row.templateContent || '-'
}

const formatDetailTime = (value?: string | Date | null): string => {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('zh-CN', { hour12: false })
}

const clearSelection = () => {
  selectedIds.value = []
  gridRef.value?.clearCheckboxRow()
  gridRef.value?.clearCheckboxReserve()
}

const handleCheckboxChange = () => {
  const records = [
    ...(gridRef.value?.getCheckboxReserveRecords() || []),
    ...(gridRef.value?.getCheckboxRecords() || [])
  ]
  selectedIds.value = Array.from(new Set(records.map((item) => item.id)))
}

const handleCheckboxAllChange = () => {
  handleCheckboxChange()
}

const fetchSummary = async () => {
  try {
    const res = await getNotifyUnreadSummary()
    const payload: NotifyUnreadSummary = ((res as any)?.data ?? res) || { total: 0, items: [] }
    summaryTotalUnread.value = Number(payload.total || 0)
    summaryItems.value = Array.isArray(payload.items) ? payload.items : []
    syncNavbarUnreadCount(summaryTotalUnread.value)
  } catch {
    // 汇总接口失败时不阻断列表展示
  }
}

const fetchList = async (options?: { silent?: boolean; keepSelection?: boolean }) => {
  const silent = Boolean(options?.silent)
  if (!silent) {
    loading.value = true
  }
  if (!options?.keepSelection) {
    clearSelection()
  }
  try {
    if (activeTab.value === 'received') {
      const params: Record<string, any> = {
        currentPage: queryParams.currentPage,
        pageSize: queryParams.pageSize
      }
      if (selectedBizType.value) {
        params.bizType = selectedBizType.value
      }
      if (quickFilter.value === 'unread') {
        params.readStatus = false
      } else if (
        quickFilter.value === 'error' ||
        quickFilter.value === 'warning' ||
        quickFilter.value === 'success'
      ) {
        params.level = quickFilter.value
      }
      if (keyword.value.trim()) {
        params.keyword = keyword.value.trim()
      }

      const [res] = await Promise.all([getMyNotifyMessagePage(params), fetchSummary()])
      const pageData = (res as any)?.data ?? res
      const list = pageData?.list || []
      const count = Number(pageData?.total || 0)

      if (list.length === 0 && count > 0 && queryParams.currentPage > 1) {
        queryParams.currentPage = 1
        await fetchList({ silent })
        return
      }

      dataList.value = list
      total.value = count
    } else {
      const res = await getSentNotifyMessagePage({
        currentPage: queryParams.currentPage,
        pageSize: queryParams.pageSize
      })
      const pageData = (res as any)?.data ?? res
      const list = pageData?.list || []
      const count = Number(pageData?.total || 0)

      if (list.length === 0 && count > 0 && queryParams.currentPage > 1) {
        queryParams.currentPage = 1
        await fetchList({ silent })
        return
      }

      dataList.value = list
      total.value = count
    }
  } catch (error: any) {
    if (!silent) {
      ElMessage.error(error?.message ?? '获取消息列表失败')
      dataList.value = []
      total.value = 0
    }
  } finally {
    if (!silent) {
      loading.value = false
    }
  }
}

const switchTab = (tab: TabName) => {
  if (activeTab.value === tab) return
  activeTab.value = tab
  queryParams.currentPage = 1
  const statusCol = gridOptions.value.columns?.find((c: any) => c.field === 'readStatus')
  if (statusCol) {
    ;(statusCol as any).visible = activeTab.value === 'received'
  }
  void fetchList()
}

const handleFilterChange = () => {
  queryParams.currentPage = 1
  void fetchList()
}

const handleSearch = () => {
  queryParams.currentPage = 1
  void fetchList()
}

const handleResetFilters = () => {
  selectedBizType.value = ''
  quickFilter.value = ''
  keyword.value = ''
  queryParams.currentPage = 1
  void fetchList()
}

const handleOpenDetail = async (row: NotifyMessageVO) => {
  detailRow.value = row
  detailVisible.value = true
  if (activeTab.value === 'received' && !row.readStatus) {
    try {
      await updateNotifyMessageRead([row.id])
      row.readStatus = true
      await fetchSummary()
    } catch {
      // 忽略静默标记失败
    }
  }
}

const handleCopyDetailContent = async () => {
  if (!detailRow.value) return
  const text = detailRow.value.templateContent || ''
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
    ElMessage.success('已复制消息内容')
  } catch {
    ElMessage.error('复制失败')
  }
}

const handleDeleteFromDetail = async () => {
  if (!detailRow.value) return
  const target = detailRow.value
  try {
    await ElMessageBox.confirm('确认删除这条消息？', '提示', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    await deleteNotifyMessage([target.id])
    detailVisible.value = false
    detailRow.value = null
    ElMessage.success('删除成功')
    await fetchList()
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error(error?.message ?? '删除失败')
    }
  }
}

const handleMarkRead = async (row: NotifyMessageVO) => {
  try {
    await updateNotifyMessageRead([row.id])
    ElMessage.success('已标记为已读')
    await fetchList()
  } catch (error: any) {
    ElMessage.error(error?.message ?? '操作失败')
  }
}

const handleBatchMarkRead = async () => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请选择要标记的消息')
    return
  }
  const count = selectedIds.value.length
  try {
    await updateNotifyMessageRead(selectedIds.value)
    ElMessage.success(`已将 ${count} 条消息标为已读`)
    await fetchList()
  } catch (error: any) {
    ElMessage.error(error?.message ?? '批量标记失败')
  }
}

const handleMarkAllRead = async () => {
  const scopeLabel = selectedBizMeta.value ? `「${selectedBizMeta.value.label}」` : '全部'
  try {
    await ElMessageBox.confirm(`确认将${scopeLabel}未读消息标记为已读？`, '提示', {
      type: 'warning',
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
    await updateAllNotifyMessageRead(selectedBizType.value || undefined)
    ElMessage.success(`已将${scopeLabel}消息标为已读`)
    await fetchList()
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error(error?.message ?? '操作失败')
    }
  }
}

const handleSendMessage = () => {
  sendDialogRef.value?.open()
}

const handleSendSuccess = () => {
  if (activeTab.value === 'sent') {
    void fetchList()
  }
}

const handleDeleteSingle = async (row: NotifyMessageVO) => {
  try {
    await ElMessageBox.confirm('确认删除这条消息？', '提示', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    await deleteNotifyMessage([row.id])
    ElMessage.success('删除成功')
    await fetchList()
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error(error?.message ?? '删除失败')
    }
  }
}

const handleBatchDelete = async () => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请选择要删除的消息')
    return
  }
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${selectedIds.value.length} 条消息？`, '提示', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    await deleteNotifyMessage(selectedIds.value)
    ElMessage.success('删除成功')
    clearSelection()
    await fetchList()
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') {
      ElMessage.error(error?.message ?? '删除失败')
    }
  }
}

const extractDeletedCount = (res: any): number | null => {
  const payload = res?.data ?? res
  if (payload && typeof payload.deleted === 'number') {
    return payload.deleted
  }
  return null
}

const isNotFoundError = (error: any): boolean => {
  const status = error?.response?.status ?? error?.status
  const msg = String(error?.message || '')
  return status === 404 || msg.includes('404') || msg.includes('Cannot POST')
}

const handleClearCommand = async (command: ClearCommand) => {
  if (command === 'all') {
    try {
      await ElMessageBox.confirm(
        `确认清空全部收到的消息（共 ${summaryTotalCount.value || total.value} 条）？此操作不可恢复。`,
        '清空全部消息',
        {
          type: 'warning',
          confirmButtonText: '确认清空',
          cancelButtonText: '取消'
        }
      )
      const res = await clearAllNotifyMessage()
      const deleted = extractDeletedCount(res)
      ElMessage.success(deleted !== null ? `已清空 ${deleted} 条消息` : '已清空全部消息')
      queryParams.currentPage = 1
      clearSelection()
      await fetchList()
    } catch (error: any) {
      if (error !== 'cancel' && error !== 'close') {
        ElMessage.error(error?.message ?? '清空失败')
      }
    }
    return
  }

  if (command === 'read') {
    try {
      await ElMessageBox.confirm(
        `确认清空所有已读消息（共 ${readTotalCount.value} 条）？未读消息将会保留。`,
        '清空已读消息',
        {
          type: 'warning',
          confirmButtonText: '确认清空',
          cancelButtonText: '取消'
        }
      )
      const res = await clearNotifyMessages({ scope: 'received', onlyRead: true })
      const deleted = extractDeletedCount(res)
      ElMessage.success(deleted !== null ? `已清空 ${deleted} 条已读消息` : '已清空已读消息')
      queryParams.currentPage = 1
      clearSelection()
      await fetchList()
    } catch (error: any) {
      if (error !== 'cancel' && error !== 'close') {
        if (isNotFoundError(error)) {
          ElMessage.warning('按条件清空需重启后端后生效，可先使用「清空全部消息」')
        } else {
          ElMessage.error(error?.message ?? '清空失败')
        }
      }
    }
    return
  }

  if (command === 'biz' && selectedBizMeta.value) {
    const meta = selectedBizMeta.value
    try {
      await ElMessageBox.confirm(
        `确认清空「${meta.label}」分类下的全部消息（共 ${meta.totalCount} 条）？此操作不可恢复。`,
        `清空「${meta.label}」`,
        {
          type: 'warning',
          confirmButtonText: '确认清空',
          cancelButtonText: '取消'
        }
      )
      const res = await clearNotifyMessages({ scope: 'received', bizType: meta.code })
      const deleted = extractDeletedCount(res)
      ElMessage.success(
        deleted !== null ? `已清空「${meta.label}」${deleted} 条消息` : `已清空「${meta.label}」消息`
      )
      queryParams.currentPage = 1
      clearSelection()
      await fetchList()
    } catch (error: any) {
      if (error !== 'cancel' && error !== 'close') {
        if (isNotFoundError(error)) {
          ElMessage.warning('按条件清空需重启后端后生效，可先使用「清空全部消息」')
        } else {
          ElMessage.error(error?.message ?? '清空失败')
        }
      }
    }
  }
}

const handleClearSent = async () => {
  try {
    await ElMessageBox.confirm(
      `确认清空发出的全部消息（共 ${total.value} 条）？此操作不可恢复。`,
      '清空发出消息',
      {
        type: 'warning',
        confirmButtonText: '确认清空',
        cancelButtonText: '取消'
      }
    )
    const res = await clearNotifyMessages({ scope: 'sent' })
    const deleted = extractDeletedCount(res)
    ElMessage.success(deleted !== null ? `已清空 ${deleted} 条发出消息` : '已清空发出消息')
    queryParams.currentPage = 1
    clearSelection()
    await fetchList()
  } catch (error: any) {
    if (error !== 'cancel' && error !== 'close') {
      if (isNotFoundError(error)) {
        ElMessage.warning('清空发出消息需重启后端后生效')
      } else {
        ElMessage.error(error?.message ?? '清空失败')
      }
    }
  }
}

let pollTimer: ReturnType<typeof setInterval> | null = null

const startPolling = () => {
  stopPolling()
  pollTimer = setInterval(() => {
    if (
      activeTab.value === 'received' &&
      !detailVisible.value &&
      selectedIds.value.length === 0 &&
      !document.hidden
    ) {
      void fetchList({ silent: true, keepSelection: true })
    }
  }, 15_000)
}

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

onMounted(() => {
  void fetchList()
  startPolling()
})

onActivated(() => {
  startPolling()
})

onDeactivated(() => {
  stopPolling()
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style scoped>
:deep(.notify-message-page) {
  gap: 8px;
  padding: 6px 0 0;
}

:deep(.notify-message-page .list-page-layout__main) {
  gap: 8px;
}

.notify-filter-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* 第一行：极简下划线 Tab + 右侧操作区 */
.notify-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
}

.notify-tabs {
  display: inline-flex;
  align-items: center;
  gap: 16px;
}

.notify-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 2px;
  font-size: 13px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: 0;
  cursor: pointer;
  transition: color var(--ui-motion-fast, 0.14s ease);
}

.notify-tab:hover {
  color: var(--el-text-color-primary);
}

.notify-tab.is-active {
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.notify-tab.is-active::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--el-color-primary);
}

.notify-tab__count {
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--el-color-primary);
}

.notify-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.notify-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.notify-selected-meta {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.notify-actions__divider {
  width: 1px;
  height: 14px;
  background: var(--ui-border-default);
}

/* 第二行：单行平铺筛选栏 */
.notify-filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.notify-select-biz {
  width: 156px;
}

.notify-select-status {
  width: 112px;
}

.notify-search-input {
  width: 220px;
}

.notify-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.notify-select-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.notify-select-option__left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.notify-select-option__unread {
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--el-color-primary);
}

.notify-select-option__total {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-placeholder);
}

.notify-stats {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

/* 表格单元格：去标签化，克制点缀 */
.notify-biz-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.notify-level-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notify-level-text.is-success {
  color: var(--el-color-success);
}

.notify-level-text.is-warning {
  color: var(--el-color-warning);
}

.notify-level-text.is-error {
  color: var(--el-color-danger);
}

.notify-status-text {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.notify-status-text.is-unread {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.notify-content-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 2px 0;
  cursor: pointer;
  user-select: text;
}

.notify-content-cell__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.notify-unread-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
  flex-shrink: 0;
}

.notify-content-cell__title {
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.45;
  color: var(--el-text-color-primary);
}

.notify-content-cell__title.is-read {
  font-weight: 400;
  color: var(--el-text-color-regular);
}

.notify-content-cell:hover .notify-content-cell__title {
  color: var(--el-color-primary);
}

.notify-content-cell__text {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.notify-row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.notify-row-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.notify-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 0;
}

.notify-empty__text {
  font-size: 12.5px;
  color: var(--el-text-color-placeholder);
}

/* 详情弹窗 */
.notify-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.notify-detail__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
}

.notify-detail__sep {
  color: var(--el-text-color-placeholder);
}

.notify-detail__time {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.notify-detail__body {
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-primary);
  background: var(--ui-surface-muted);
  border: 1px solid var(--ui-border-default);
  border-radius: var(--ui-radius-sm, 9px);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.notify-detail__params {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.notify-detail__params-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.notify-detail__params-pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 180px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
  background: var(--ui-surface-muted);
  border: 1px solid var(--ui-border-default);
  border-radius: var(--ui-radius-sm, 9px);
}

.notify-detail__code {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notify-detail__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.notify-detail__footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

@media (width <= 768px) {
  .notify-toolbar {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .notify-actions {
    flex-wrap: wrap;
  }

  .notify-select-biz,
  .notify-select-status,
  .notify-search-input {
    width: 100%;
  }

  .notify-stats {
    margin-left: 0;
  }
}
</style>
