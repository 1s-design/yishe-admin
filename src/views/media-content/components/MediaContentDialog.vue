<template>
  <el-dialog
    v-model="visible"
    :title="editingId ? '编辑内容工单' : '新建内容工单'"
    width="620px"
    destroy-on-close
    class="media-content-dialog"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="86px"
      size="small"
      class="media-content-form"
    >
      <div class="form-row-2">
        <el-form-item label="目标平台" prop="platform">
          <el-select
            v-model="form.platform"
            placeholder="选择平台"
            style="width: 100%"
            :disabled="Boolean(editingId)"
            @change="handlePlatformChange"
          >
            <el-option
              v-for="item in MEDIA_PLATFORM_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="发布变体" prop="variant">
          <el-select v-model="form.variant" style="width: 100%">
            <el-option label="视频（video）" value="video" />
            <el-option label="图文（image-text）" value="image-text" />
          </el-select>
        </el-form-item>
      </div>

      <el-form-item label="目标账号" prop="mediaAccountId">
        <el-select
          v-model="form.mediaAccountId"
          clearable
          placeholder="可选：绑定具体媒体账号（将应用账号红线与去重规则）"
          style="width: 100%"
        >
          <el-option
            v-for="acc in filteredAccounts"
            :key="acc.id"
            :label="`${acc.name} (${acc.platformLabel || acc.platform})`"
            :value="acc.id"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="主标题" prop="title">
        <el-input
          v-model="form.title"
          maxlength="120"
          show-word-limit
          placeholder="输入内容主标题（也用于自动封面主文案）"
        />
      </el-form-item>

      <el-form-item label="副标题">
        <el-input
          v-model="form.subtitle"
          maxlength="120"
          placeholder="可选：封面卖点副标题"
        />
      </el-form-item>

      <el-form-item label="正文/脚本" prop="body">
        <el-input
          v-model="form.body"
          type="textarea"
          :rows="4"
          placeholder="正文文案 / 口播脚本"
        />
      </el-form-item>

      <el-form-item label="话题标签">
        <el-input
          v-model="tagsText"
          placeholder="用逗号分隔，例如：AI工具, 效率神器, 自媒体"
        />
      </el-form-item>

      <el-form-item label="已有封面URL">
        <el-input
          v-model="form.coverUrl"
          placeholder="留空则在运行流水线时自动生成平台适配封面"
        />
      </el-form-item>

      <el-form-item v-if="!editingId" label="执行选项">
        <div class="run-toggles">
          <el-switch v-model="runAfterCreate" active-text="保存后立即运行流水线" />
          <el-switch
            v-if="runAfterCreate"
            v-model="submitPublishAfterRun"
            active-text="完成后入队发布"
          />
          <el-switch
            v-if="runAfterCreate && submitPublishAfterRun"
            v-model="autoApproveAfterRun"
            active-text="质检达标自动放行"
          />
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button size="small" @click="visible = false">取消</el-button>
      <el-button size="small" type="primary" :loading="submitting" @click="handleSubmit">
        {{ editingId ? '保存修改' : runAfterCreate ? '创建并运行' : '创建草稿' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage, type FormInstance } from 'element-plus'
import {
  MEDIA_PLATFORM_OPTIONS,
  getMediaAccountList,
  type MediaAccountItem,
} from '@/api/media-account'
import {
  createMediaContent,
  getMediaContentDetail,
  runMediaContentPipeline,
  updateMediaContent,
} from '@/api/media-content'

const emit = defineEmits<{ (e: 'success'): void }>()

const visible = ref(false)
const submitting = ref(false)
const editingId = ref<string | null>(null)
const formRef = ref<FormInstance>()
const accounts = ref<MediaAccountItem[]>([])

const runAfterCreate = ref(false)
const submitPublishAfterRun = ref(false)
const autoApproveAfterRun = ref(false)
const tagsText = ref('')

const form = reactive({
  platform: 'douyin',
  variant: 'video',
  mediaAccountId: undefined as number | undefined,
  title: '',
  subtitle: '',
  body: '',
  coverUrl: '',
})

const rules = {
  platform: [{ required: true, message: '请选择目标平台', trigger: 'change' }],
  title: [{ required: true, message: '请输入主标题', trigger: 'blur' }],
  body: [{ required: true, message: '请输入正文或口播脚本', trigger: 'blur' }],
}

const filteredAccounts = computed(() =>
  accounts.value.filter(
    (item) => !form.platform || item.platform === form.platform,
  ),
)

const handlePlatformChange = () => {
  if (
    form.mediaAccountId &&
    !filteredAccounts.value.some((a) => a.id === form.mediaAccountId)
  ) {
    form.mediaAccountId = undefined
  }
}

const loadAccounts = async () => {
  try {
    const data: any = await getMediaAccountList({ enabledOnly: true })
    accounts.value = Array.isArray(data) ? data : []
  } catch {
    accounts.value = []
  }
}

const open = async (id?: string) => {
  editingId.value = id || null
  runAfterCreate.value = false
  submitPublishAfterRun.value = false
  autoApproveAfterRun.value = false
  form.platform = 'douyin'
  form.variant = 'video'
  form.mediaAccountId = undefined
  form.title = ''
  form.subtitle = ''
  form.body = ''
  form.coverUrl = ''
  tagsText.value = ''
  visible.value = true

  await loadAccounts()

  if (id) {
    const detail: any = await getMediaContentDetail(id)
    if (detail) {
      form.platform = detail.platform || 'douyin'
      form.variant = detail.variant || 'video'
      form.mediaAccountId = detail.mediaAccountId || undefined
      form.title = detail.title || ''
      form.subtitle = detail.subtitle || ''
      form.body = detail.body || ''
      form.coverUrl = detail.coverUrl || ''
      tagsText.value = Array.isArray(detail.tags) ? detail.tags.join(', ') : ''
    }
  }
}

const parseTags = () =>
  tagsText.value
    .split(/[,，\s]+/)
    .map((s) => s.replace(/^#+/, '').trim())
    .filter(Boolean)

const handleSubmit = async () => {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    const payload = {
      platform: form.platform,
      variant: form.variant,
      mediaAccountId: form.mediaAccountId || null,
      title: form.title.trim(),
      subtitle: form.subtitle.trim() || undefined,
      body: form.body.trim(),
      tags: parseTags(),
      coverUrl: form.coverUrl.trim() || undefined,
    }

    if (editingId.value) {
      await updateMediaContent(editingId.value, payload)
      ElMessage.success('工单已更新')
    } else {
      const created: any = await createMediaContent(payload)
      if (runAfterCreate.value && created?.id) {
        await runMediaContentPipeline(created.id, {
          submitPublish: submitPublishAfterRun.value,
          autoApprove: autoApproveAfterRun.value,
        })
        ElMessage.success('工单已创建并触发流水线')
      } else {
        ElMessage.success('工单草稿已创建')
      }
    }

    visible.value = false
    emit('success')
  } finally {
    submitting.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.media-content-form {
  padding-top: 4px;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.run-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: center;
}
</style>
