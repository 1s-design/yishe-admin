<template>
  <Dialog
    v-model="dialogVisible"
    :title="dialogTitle"
    initial-fullscreen
    width="920px"
    max-height="78vh"
    scroll
    class="shop-dialog"
  >
    <el-form
      ref="formRef"
      :model="formData"
      :rules="formRules"
      label-position="top"
      class="shop-form"
      v-loading="formLoading"
    >
      <div class="shop-layout">
        <div class="shop-layout__col shop-layout__col--left">
          <!-- 基础信息 -->
          <section class="form-section">
            <div class="section-header">
              <span class="section-title">基础信息</span>
            </div>

            <el-row :gutter="16">
              <el-col :xs="24" :sm="16">
                <el-form-item :label="t('shop.name')" prop="name">
                  <el-input
                    v-model="formData.name"
                    :placeholder="t('shop.namePlaceholder')"
                    clearable
                  />
                </el-form-item>
              </el-col>
              <el-col :xs="24" :sm="8">
                <el-form-item label="所属平台" prop="platform">
                  <el-select
                    v-model="formData.platform"
                    style="width: 100%"
                    @change="onPlatformChange"
                  >
                    <el-option
                      v-for="opt in SHOP_PLATFORM_OPTIONS"
                      :key="opt.value"
                      :label="opt.label"
                      :value="opt.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>

            <el-form-item :label="t('shop.description')" prop="description" class="mb-0">
              <el-input
                v-model="formData.description"
                type="textarea"
                :rows="3"
                resize="none"
                :placeholder="t('shop.descriptionPlaceholder')"
              />
            </el-form-item>
          </section>

          <!-- 店铺视觉 -->
          <section class="form-section">
            <div class="section-header">
              <span class="section-title">店铺视觉</span>
            </div>

            <div class="media-grid">
              <el-form-item :label="t('shop.logo')" prop="logo" class="media-grid__logo mb-0">
                <UploadImg v-model="formData.logo" />
              </el-form-item>
              <el-form-item :label="t('shop.carousel')" prop="carousel" class="media-grid__carousel mb-0">
                <UploadImgs v-model="formData.carousel" />
              </el-form-item>
            </div>
          </section>
        </div>

        <div class="shop-layout__col shop-layout__col--right">
          <!-- 发布执行 -->
          <section class="form-section form-section--fill">
        <div class="section-header">
          <div class="section-header__left">
            <span class="section-title">发布执行</span>
            <span class="section-subtitle">按绑定顺序主备容灾，同一店铺串行发布不并发</span>
          </div>
          <el-button
            link
            type="primary"
            size="small"
            :loading="envLoading"
            @click="loadEnvironments"
          >
            <el-icon class="mr-1"><Refresh /></el-icon>
            刷新环境
          </el-button>
        </div>

        <el-form-item label="执行环境" class="env-form-item">
          <el-select
            v-model="selectedEnvKeys"
            multiple
            filterable
            clearable
            collapse-tags
            collapse-tags-tooltip
            :max-collapse-tags="2"
            :loading="envLoading"
            no-data-text="未检测到浏览器环境，请先启动客户端并创建环境"
            placeholder="选择允许执行该店铺任务的浏览器环境（可多选，首位为主环境）"
            style="width: 100%"
            popper-class="shop-env-select-popper"
          >
            <el-option-group
              v-for="group in groupedEnvironments"
              :key="group.key"
              :label="group.label"
            >
              <el-option
                v-for="item in group.items"
                :key="environmentKeyOf(item)"
                :label="formatEnvOptionLabel(item)"
                :value="environmentKeyOf(item)"
              >
                <div class="env-option">
                  <span class="env-option__left">
                    <i class="env-dot" :class="envDotClass(item)"></i>
                    <span class="env-option__name">{{ item.profileName }}</span>
                    <span v-if="item.profileName !== item.profileId" class="env-option__id">
                      {{ item.profileId }}
                    </span>
                  </span>
                  <span class="env-option__right">
                    <span v-if="item.clientOnline && item.instanceRunning && !item.busy" class="env-badge is-running">
                      浏览器已开
                    </span>
                    <span class="env-option__state" :class="envDotClass(item)">
                      {{ envStatusText(item) }}
                    </span>
                  </span>
                </div>
              </el-option>
            </el-option-group>
          </el-select>

          <div class="env-status-tip" :class="{ 'is-warning': isDoudianUnbound }">
            {{ envSummaryText }}
          </div>

          <div v-if="selectedEnvironments.length" class="env-priority-list">
            <div
              v-for="(env, idx) in selectedEnvironments"
              :key="environmentKeyOf(env)"
              class="env-priority-row"
            >
              <span class="env-priority-badge" :class="{ 'is-primary': idx === 0 }">
                {{ idx === 0 ? '主' : `备${idx}` }}
              </span>
              <i class="env-dot" :class="envDotClass(env)"></i>
              <div class="env-priority-info">
                <span class="env-priority-name" :title="env.profileName">
                  {{ env.profileName }}
                </span>
                <span class="env-priority-client" :title="env.clientLabel">
                  {{ env.clientLabel }}
                </span>
                <span v-if="env.profileName !== env.profileId" class="env-priority-id">
                  {{ env.profileId }}
                </span>
              </div>
              <span class="env-priority-state" :class="envDotClass(env)">
                {{ envDetailStatusText(env) }}
              </span>
              <div class="env-priority-actions">
                <el-tooltip v-if="idx > 0" content="设为主环境" placement="top">
                  <el-button
                    link
                    size="small"
                    class="env-action-btn"
                    @click="promoteEnvToPrimary(idx)"
                  >
                    设为主
                  </el-button>
                </el-tooltip>
                <el-tooltip v-if="idx > 0" content="上移" placement="top">
                  <el-button
                    link
                    size="small"
                    class="env-action-icon"
                    @click="moveEnv(idx, -1)"
                  >
                    <el-icon><Top /></el-icon>
                  </el-button>
                </el-tooltip>
                <el-tooltip v-if="idx < selectedEnvironments.length - 1" content="下移" placement="top">
                  <el-button
                    link
                    size="small"
                    class="env-action-icon"
                    @click="moveEnv(idx, 1)"
                  >
                    <el-icon><Bottom /></el-icon>
                  </el-button>
                </el-tooltip>
                <el-tooltip content="移除" placement="top">
                  <el-button
                    link
                    size="small"
                    class="env-action-icon is-danger"
                    @click="removeEnv(environmentKeyOf(env))"
                  >
                    <el-icon><Close /></el-icon>
                  </el-button>
                </el-tooltip>
              </div>
            </div>
          </div>
        </el-form-item>

        <el-form-item
          v-if="formData.platform === 'doudian'"
          label="每日自动发布上限"
          prop="dailyAutoPublishLimit"
          class="mb-0"
        >
          <div class="quota-row">
            <el-input-number
              v-model="formData.dailyAutoPublishLimit"
              :min="0"
              :max="100000"
              :step="1"
              :precision="0"
              controls-position="right"
              placeholder="留空不限制"
              class="quota-input"
            />
            <div class="quota-presets">
              <button
                v-for="preset in QUOTA_PRESETS"
                :key="String(preset.value)"
                type="button"
                class="quota-chip"
                :class="{ 'is-active': formData.dailyAutoPublishLimit === preset.value }"
                @click="formData.dailyAutoPublishLimit = preset.value"
              >
                {{ preset.label }}
              </button>
            </div>
          </div>
          <div class="field-hint">
            按店铺统计当日自动发布成功数与在途预占名额；留空不限额，0 暂停自动发布（手动执行不受影响），北京时间次日恢复。
          </div>
        </el-form-item>
          </section>
        </div>
      </div>
    </el-form>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" @click="submitForm" :loading="formLoading">
          {{ t('common.confirm') }}
        </el-button>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, reactive, unref, computed } from 'vue'
import { ElMessage } from 'element-plus'
import { Close, Refresh, Top, Bottom } from '@element-plus/icons-vue'
import {
  createShop,
  updateShop,
  getShopDetail,
  getShopExecutionEnvironments,
  type ShopExecutionEnvironment,
  type ShopExecutionProfile,
} from '@/api/shop'
import UploadImg from '@/components/UploadFile/src/UploadImg.vue'
import UploadImgs from '@/components/UploadFile/src/UploadImgs.vue'
import { useI18n } from 'vue-i18n'

const SHOP_PLATFORM_OPTIONS = [
  { label: '抖店', value: 'doudian' },
  { label: '拼多多', value: 'pdd' },
  { label: 'Temu', value: 'temu' },
]

const QUOTA_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: '不限额', value: null },
  { label: '暂停 (0)', value: 0 },
  { label: '10 件/日', value: 10 },
  { label: '20 件/日', value: 20 },
  { label: '50 件/日', value: 50 },
]

const { t } = useI18n()

const emit = defineEmits(['success'])

const dialogVisible = ref(false)
const dialogTitle = ref('')
const formLoading = ref(false)
const formRef = ref()
const formData = reactive({
  id: undefined as number | undefined,
  name: '',
  description: '',
  logo: '',
  carousel: [] as string[],
  platform: 'doudian',
  dailyAutoPublishLimit: null as number | null,
})

/**
 * 勾选的执行环境，存「设备 + 环境」复合键，数组顺序即主备优先级（首位为主环境）。
 */
const selectedEnvKeys = ref<string[]>([])
const environments = ref<ShopExecutionEnvironment[]>([])
const envLoading = ref(false)
/** 保存店铺原有的绑定快照，设备超过 7 天离线未上报时仍可保留原名称与设备标识 */
const storedProfileMap = ref<Record<string, ShopExecutionProfile>>({})
let envLoadSeq = 0

/** 复合唯一键：clientId::profileId，无 clientId 时退化 legacy::profileId */
const environmentKeyOf = (item: {
  clientId?: string | null
  profileId?: string | null
  environmentKey?: string | null
}) => {
  const profileId = String(item?.profileId || '').trim()
  if (!profileId) return ''
  const clientId = String(item?.clientId || '').trim()
  return clientId ? `${clientId}::${profileId}` : `legacy::${profileId}`
}

/** 从复合键里取回 profileId */
const profileIdOfKey = (key: string) => {
  const parts = String(key || '').split('::')
  return (parts.length > 1 ? parts[1] : parts[0] || '').trim()
}

/**
 * 把店铺已绑定的环境映射成候选列表里的键。
 * 老数据可能没存 clientId、或存的设备已被清理，这时退到同 profileId 里
 * 最优先的那台（在线优先），避免保存时把绑定写回已经不存在的设备。
 */
const resolveStoredKey = (item: any) => {
  const profileId = String(
    typeof item === 'string' ? item : item?.profileId || ''
  ).trim()
  if (!profileId) return ''
  const storedClientId = typeof item === 'string' ? '' : String(item?.clientId || '').trim()
  const rawKey = storedClientId ? `${storedClientId}::${profileId}` : `legacy::${profileId}`
  const live = environments.value
  if (live.some((env) => environmentKeyOf(env) === rawKey)) return rawKey
  const sameProfile = live.filter((env) => env.profileId === profileId)
  if (!sameProfile.length) return rawKey
  const best = sameProfile.find((env) => env.clientOnline) || sameProfile[0]
  return environmentKeyOf(best)
}

/**
 * 候选环境：全部列出，已勾选但当前不在清单里的（设备长期离线/被删）也保留，
 * 并用 storedProfileMap 还原历史名称与设备标识，避免保存时把快照覆写成 ID。
 */
const availableEnvironments = computed(() => {
  const list = environments.value.filter((item) => item.profileExists !== false)
  const seen = new Set(list.map((item) => environmentKeyOf(item)))
  for (const key of selectedEnvKeys.value) {
    if (!key || seen.has(key)) continue
    seen.add(key)
    const profileId = profileIdOfKey(key)
    const snapshot = storedProfileMap.value[profileId]
    const rawClientId = key.includes('::') ? key.split('::')[0] : ''
    const fallbackClientId = rawClientId && rawClientId !== 'legacy' ? rawClientId : snapshot?.clientId || null
    list.push({
      clientId: fallbackClientId,
      machineCode: snapshot?.machineCode || null,
      clientLabel: '历史绑定（设备未上报）',
      clientOnline: false,
      environmentKey: key,
      profileId,
      profileName: snapshot?.profileName || profileId,
      profileExists: true,
      isActiveProfile: false,
      instanceRunning: false,
      busy: false,
      currentTaskId: null,
    })
  }
  return list
})

/** 按设备分组（在线设备排前），便于多机多环境快速辨认 */
const groupedEnvironments = computed(() => {
  const groups = new Map<
    string,
    {
      key: string
      clientLabel: string
      online: boolean
      items: ShopExecutionEnvironment[]
    }
  >()
  for (const item of availableEnvironments.value) {
    const groupKey = item.clientId || item.clientLabel || 'unknown'
    let group = groups.get(groupKey)
    if (!group) {
      group = {
        key: groupKey,
        clientLabel: item.clientLabel || '未命名设备',
        online: item.clientOnline === true,
        items: [],
      }
      groups.set(groupKey, group)
    }
    if (item.clientOnline) group.online = true
    group.items.push(item)
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1
      return a.clientLabel.localeCompare(b.clientLabel, 'zh-Hans-CN')
    })
    .map((group) => ({
      key: group.key,
      label: `${group.clientLabel} · ${group.online ? '在线' : '离线'}`,
      items: [...group.items].sort((a, b) => {
        if (a.instanceRunning !== b.instanceRunning) return a.instanceRunning ? -1 : 1
        return a.profileName.localeCompare(b.profileName, 'zh-Hans-CN')
      }),
    }))
})

/** 已选环境，严格按勾选/调整后的主备顺序展示 */
const selectedEnvironments = computed(() =>
  selectedEnvKeys.value
    .map((key) => availableEnvironments.value.find((item) => environmentKeyOf(item) === key))
    .filter(Boolean) as ShopExecutionEnvironment[]
)

const onlineEnvCount = computed(
  () => selectedEnvironments.value.filter((item) => item.clientOnline).length
)

const isDoudianUnbound = computed(
  () => formData.platform === 'doudian' && !selectedEnvironments.value.length
)

const envSummaryText = computed(() => {
  if (!selectedEnvironments.value.length) {
    return formData.platform === 'doudian'
      ? '抖店店铺必须绑定执行环境，未绑定时自动与手动发布任务均会被跳过'
      : '未绑定执行环境时不限制执行位置，任意在线环境均可领取'
  }
  const standbyTip =
    selectedEnvironments.value.length > 1 ? ' · 首位为主环境，离线时按顺序顺延' : ''
  return `已选 ${selectedEnvironments.value.length} 个环境，${onlineEnvCount.value} 个在线${standbyTip}`
})

const envStatusText = (item: ShopExecutionEnvironment) => {
  if (!item.clientOnline) return '离线'
  return item.busy ? '执行中' : '在线'
}

const envDetailStatusText = (item: ShopExecutionEnvironment) => {
  if (!item.clientOnline) return '设备离线'
  if (item.busy) return '执行中'
  return item.instanceRunning ? '浏览器已开' : '在线待机'
}

const envDotClass = (item: ShopExecutionEnvironment) => {
  if (!item.clientOnline) return 'is-offline'
  return item.busy ? 'is-busy' : 'is-online'
}

const formatEnvOptionLabel = (item: ShopExecutionEnvironment) => {
  return `${item.clientLabel} · ${item.profileName}`
}

const removeEnv = (envKey: string) => {
  selectedEnvKeys.value = selectedEnvKeys.value.filter((key) => key !== envKey)
}

const moveEnv = (index: number, delta: -1 | 1) => {
  const target = index + delta
  if (target < 0 || target >= selectedEnvKeys.value.length) return
  const next = [...selectedEnvKeys.value]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved)
  selectedEnvKeys.value = next
}

const promoteEnvToPrimary = (index: number) => {
  if (index <= 0 || index >= selectedEnvKeys.value.length) return
  const next = [...selectedEnvKeys.value]
  const [moved] = next.splice(index, 1)
  next.unshift(moved)
  selectedEnvKeys.value = next
}

const loadEnvironments = async () => {
  const seq = ++envLoadSeq
  envLoading.value = true
  try {
    const res: any = await getShopExecutionEnvironments(formData.platform || 'doudian')
    if (seq !== envLoadSeq) return
    environments.value = Array.isArray(res?.environments) ? res.environments : []
  } catch (error) {
    if (seq !== envLoadSeq) return
    console.warn('[shop] 加载执行环境失败', error)
    environments.value = []
  } finally {
    if (seq === envLoadSeq) {
      envLoading.value = false
    }
  }
}

/** 切换平台后重新加载环境清单，并仅保留在新清单中仍有效的选择 */
const onPlatformChange = async () => {
  if (formData.platform !== 'doudian') formData.dailyAutoPublishLimit = null
  const prevKeys = [...selectedEnvKeys.value]
  await loadEnvironments()
  const validKeySet = new Set(environments.value.map((item) => environmentKeyOf(item)))
  selectedEnvKeys.value = prevKeys.filter((key) => validKeySet.has(key))
}

const formRules = {
  name: [{ required: true, message: t('shop.nameRequired'), trigger: 'blur' }],
}

const open = async (id?: number) => {
  dialogVisible.value = true
  dialogTitle.value = id ? t('shop.editShop') : t('shop.addShop')
  resetForm()
  let storedProfiles: any[] = []
  if (id) {
    formLoading.value = true
    try {
      const res: any = await getShopDetail(id)
      formData.id = res?.id
      formData.name = res?.name || ''
      formData.description = res?.description || ''
      formData.logo = res?.logo || ''
      formData.carousel = Array.isArray(res?.carousel) ? res.carousel : []
      formData.platform = res?.platform || 'doudian'
      formData.dailyAutoPublishLimit =
        typeof res?.dailyAutoPublishLimit === 'number' ? res.dailyAutoPublishLimit : null
      storedProfiles = Array.isArray(res?.executionProfiles) ? res.executionProfiles : []
    } finally {
      formLoading.value = false
    }
  }

  const snapshotMap: Record<string, ShopExecutionProfile> = {}
  for (const item of storedProfiles) {
    const pid = String(typeof item === 'string' ? item : item?.profileId || '').trim()
    if (!pid) continue
    snapshotMap[pid] =
      typeof item === 'string'
        ? { profileId: pid }
        : {
            profileId: pid,
            profileName: String(item?.profileName || '').trim() || undefined,
            clientId: String(item?.clientId || '').trim() || null,
            machineCode: String(item?.machineCode || '').trim() || null,
          }
  }
  storedProfileMap.value = snapshotMap

  // 先拿到实时环境清单，再把已绑定环境还原成「设备 + 环境」键，并去重保序
  await loadEnvironments()
  selectedEnvKeys.value = Array.from(
    new Set(storedProfiles.map((item) => resolveStoredKey(item)).filter(Boolean))
  )
}

const resetForm = () => {
  formData.id = undefined
  formData.name = ''
  formData.description = ''
  formData.logo = ''
  formData.carousel = []
  formData.platform = 'doudian'
  formData.dailyAutoPublishLimit = null
  selectedEnvKeys.value = []
  storedProfileMap.value = {}
}

const submitForm = async () => {
  const form = unref(formRef)
  if (!form) return
  await form.validate(async (valid) => {
    if (valid) {
      formLoading.value = true
      try {
        const executionProfiles = selectedEnvKeys.value.map((envKey) => {
          const matched = availableEnvironments.value.find(
            (item) => environmentKeyOf(item) === envKey
          )
          const profileId = matched?.profileId || profileIdOfKey(envKey)
          const snapshot = storedProfileMap.value[profileId]
          return {
            profileId,
            profileName: matched?.profileName || snapshot?.profileName || undefined,
            clientId: matched?.clientId || snapshot?.clientId || undefined,
            machineCode: matched?.machineCode || snapshot?.machineCode || undefined,
          }
        })
        const data: any = {
          id: formData.id,
          name: formData.name,
          description: formData.description,
          logo: formData.logo,
          carousel: formData.carousel,
          platform: formData.platform,
          dailyAutoPublishLimit:
            formData.platform === 'doudian' ? formData.dailyAutoPublishLimit : null,
          executionProfiles,
        }
        if (data.id) {
          await updateShop(data.id, data)
          ElMessage.success(t('common.updateSuccess'))
        } else {
          await createShop(data)
          ElMessage.success(t('common.addSuccess'))
        }
        dialogVisible.value = false
        emit('success')
      } finally {
        formLoading.value = false
      }
    }
  })
}

defineExpose({ open })
</script>

<style>
.shop-dialog .el-dialog__body {
  padding: 0 !important;
}

.shop-dialog .el-scrollbar__view {
  min-height: 100%;
}

.shop-env-select-popper .el-select-group__title {
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.shop-env-select-popper .el-select-dropdown__item {
  height: auto;
  min-height: 34px;
  padding-top: 4px;
  padding-bottom: 4px;
  line-height: 24px;
}
</style>

<style scoped>
.shop-form {
  width: 100%;
  min-height: 100%;
  padding: 0;
  margin: 0;
  box-sizing: border-box;
}

.shop-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  width: 100%;
  min-height: 100%;
}

.shop-layout__col {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.shop-layout__col--left {
  border-right: 1px solid var(--el-border-color-lighter);
}

.form-section {
  padding: 18px 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.shop-layout__col > .form-section:last-child {
  border-bottom: none;
}

.form-section--fill {
  flex: 1 1 auto;
}

@media (max-width: 960px) {
  .shop-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .shop-layout__col--left {
    border-right: none;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.section-header__left {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.section-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.section-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.shop-form :deep(.el-form-item) {
  margin-bottom: 14px;
}

.shop-form :deep(.el-form-item.mb-0) {
  margin-bottom: 0;
}

.shop-form :deep(.el-form-item__label) {
  padding-bottom: 4px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--el-text-color-regular);
}

.media-grid {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  flex-wrap: wrap;
}

.media-grid__logo {
  flex: 0 0 auto;
}

.media-grid__carousel {
  flex: 1 1 320px;
  min-width: 0;
}

.env-form-item :deep(.el-form-item__content) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.env-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.env-option__left {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  overflow: hidden;
}

.env-option__name {
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.env-option__id {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--el-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.env-option__right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.env-badge {
  padding: 0 5px;
  border-radius: 3px;
  font-size: 11px;
  line-height: 18px;
}

.env-badge.is-running {
  color: var(--el-color-success);
  background: color-mix(in srgb, var(--el-color-success) 12%, transparent);
}

.env-option__state {
  font-size: 12px;
}

.env-option__state.is-online {
  color: var(--el-color-success);
}

.env-option__state.is-busy {
  color: var(--el-color-warning);
}

.env-option__state.is-offline {
  color: var(--el-text-color-placeholder);
}

.env-status-tip {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.env-status-tip.is-warning {
  color: var(--el-color-warning);
}

.env-priority-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.env-priority-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
  transition: border-color 0.15s ease;
}

.env-priority-row:hover {
  border-color: var(--el-border-color);
}

.env-priority-badge {
  flex: none;
  min-width: 28px;
  padding: 1px 6px;
  border-radius: 4px;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
}

.env-priority-badge.is-primary {
  background: color-mix(in srgb, var(--el-color-primary) 14%, transparent);
  color: var(--el-color-primary);
}

.env-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.env-dot.is-online {
  background: var(--el-color-success);
}

.env-dot.is-busy {
  background: var(--el-color-warning);
}

.env-dot.is-offline {
  background: var(--el-color-info);
}

.env-priority-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}

.env-priority-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.env-priority-client {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.env-priority-id {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--el-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.env-priority-state {
  flex: none;
  font-size: 12px;
}

.env-priority-state.is-online {
  color: var(--el-color-success);
}

.env-priority-state.is-busy {
  color: var(--el-color-warning);
}

.env-priority-state.is-offline {
  color: var(--el-text-color-placeholder);
}

.env-priority-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.env-action-btn {
  padding: 0 4px;
  font-size: 12px;
}

.env-action-icon {
  padding: 2px 4px;
  color: var(--el-text-color-secondary);
}

.env-action-icon:hover {
  color: var(--el-color-primary);
}

.env-action-icon.is-danger:hover {
  color: var(--el-color-danger);
}

.quota-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.quota-input {
  width: 150px;
}

.quota-presets {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.quota-chip {
  padding: 4px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: transparent;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: all 0.15s ease;
}

.quota-chip:hover {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}

.quota-chip.is-active {
  border-color: color-mix(in srgb, var(--el-color-primary) 40%, transparent);
  background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  color: var(--el-color-primary);
  font-weight: 500;
}

.field-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
