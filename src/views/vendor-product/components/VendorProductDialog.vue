<template>
  <el-dialog
    v-model="dialogVisible"
    :title="formData.id ? '编辑供应商商品' : '新增供应商商品'"
    fullscreen
    :destroy-on-close="false"
    class="vendor-product-fullscreen-dialog"
  >
    <div class="vendor-product-dialog-layout" v-loading="formLoading">
      <el-form
        ref="formRef"
        :model="formData"
        :rules="formRules"
        label-position="top"
        class="vendor-product-form"
      >
        <!-- 基础与归属 -->
        <section class="dialog-section">
          <div class="dialog-section-header">
            <div>
              <div class="dialog-section-title">基础与归属</div>
              <div class="dialog-section-desc">
                用于供应商归属、商品识别与供货状态。商品名称建议写供应商内部通用叫法。
              </div>
            </div>
          </div>
          <div class="field-grid">
            <el-form-item label="所属供应商" prop="vendorId">
              <el-select
                v-model="formData.vendorId"
                filterable
                placeholder="请选择供应商"
                style="width: 100%"
                :disabled="lockVendor"
              >
                <el-option
                  v-for="vendor in vendors"
                  :key="vendor.id"
                  :label="vendor.name"
                  :value="vendor.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="供货状态" prop="status">
              <el-select v-model="formData.status" style="width: 100%">
                <el-option label="正常供货" value="normal" />
                <el-option label="库存紧张" value="low_stock" />
                <el-option label="暂时缺货" value="out_of_stock" />
                <el-option label="已停产" value="discontinued" />
                <el-option label="打样开发中" value="sampling" />
              </el-select>
            </el-form-item>
            <el-form-item label="商品名称" prop="name" class="field-span-2">
              <el-input v-model="formData.name" placeholder="例如：超大电竞鼠标垫" />
            </el-form-item>
            <el-form-item label="型号" prop="model">
              <el-input v-model="formData.model" placeholder="例如：精细锁边厚垫" />
            </el-form-item>
            <el-form-item label="单位" prop="unit">
              <el-input v-model="formData.unit" placeholder="例如：个、套、张" />
            </el-form-item>
            <el-form-item v-if="formData.code" label="唯一编码" prop="code">
              <el-input v-model="formData.code" disabled />
            </el-form-item>
          </div>
        </section>

        <!-- 规格与价格条款 -->
        <section class="dialog-section">
          <div class="dialog-section-header">
            <div>
              <div class="dialog-section-title">规格、价格与交付</div>
              <div class="dialog-section-desc">
                尺寸、价格和起订量尽量写清单位，方便比价与后续发布配置复用。
              </div>
            </div>
          </div>
          <div class="field-grid">
            <el-form-item label="规格/尺寸" prop="size">
              <el-input v-model="formData.size" placeholder="例如：900x400x4mm" />
            </el-form-item>
            <el-form-item label="产品尺寸" prop="productSize">
              <el-input v-model="formData.productSize" placeholder="例如：900x400mm" />
            </el-form-item>
            <el-form-item label="包装尺寸" prop="packageSize">
              <el-input v-model="formData.packageSize" placeholder="例如：420x80x80mm" />
            </el-form-item>
            <el-form-item label="参考价格 (¥)" prop="price">
              <el-input-number
                v-model="formData.price"
                :min="0"
                :precision="2"
                :step="0.1"
                style="width: 100%"
              />
            </el-form-item>
            <el-form-item label="最小起订 (MOQ)" prop="moq">
              <el-input-number
                v-model="formData.moq"
                :min="1"
                :step="10"
                placeholder="件数"
                style="width: 100%"
              />
            </el-form-item>
          </div>
        </section>

        <!-- 产品图片 -->
        <section class="dialog-section">
          <div class="dialog-section-header">
            <div>
              <div class="dialog-section-title">产品图集</div>
              <div class="dialog-section-desc">
                建议上传正面、细节、包装和打样图，最多 20 张。支持 JPG / PNG / GIF / WEBP，单张不超过 5MB。
              </div>
            </div>
            <div class="section-counter">已选 {{ imageFileList.length }} / 20</div>
          </div>
          <el-form-item label="产品图片" prop="images" class="asset-form-item">
            <el-upload
              v-model:file-list="imageFileList"
              action="#"
              list-type="picture-card"
              :auto-upload="false"
              :multiple="true"
              :limit="20"
              :before-upload="beforeImageUpload"
              :on-change="handleImageChange"
              :on-remove="handleImageRemove"
              :on-preview="handleImagePreview"
              class="vendor-product-image-upload"
            >
              <el-icon><Plus /></el-icon>
            </el-upload>
          </el-form-item>
        </section>

        <!-- 通用自定义属性 -->
        <section class="dialog-section">
          <div class="dialog-section-header">
            <div>
              <div class="dialog-section-title">通用自定义属性</div>
              <div class="dialog-section-desc">
                非标属性可自由扩展，如工艺、材质、质保期、认证资质等，无需改数据库。
              </div>
            </div>
            <el-button size="small" type="primary" :icon="Plus" @click="addCustomAttr">
              添加属性
            </el-button>
          </div>
          <div v-if="formData.customAttributes?.length" class="custom-attr-list">
            <div
              v-for="(attr, idx) in formData.customAttributes"
              :key="idx"
              class="custom-attr-row"
            >
              <el-input
                v-model="attr.name"
                placeholder="属性名，如：材质 / 克重 / 接口类型"
              />
              <el-input
                v-model="attr.value"
                placeholder="属性值，如：纯棉240g / Type-C / 环保认证"
              />
              <el-button link type="danger" :icon="Delete" @click="removeCustomAttr(idx)" />
            </div>
          </div>
          <div v-else class="dialog-empty-hint">
            暂无自定义属性。需要记录特殊工艺、认证或材质信息时，点击右上角「添加属性」。
          </div>
        </section>

        <!-- 备注说明 -->
        <section class="dialog-section dialog-section-remark">
          <div class="dialog-section-header">
            <div>
              <div class="dialog-section-title">备注说明</div>
              <div class="dialog-section-desc">
                记录标准字段装不下的沟通信息：打样注意事项、工艺要求、包装交期、报价说明等。
              </div>
            </div>
          </div>
          <el-form-item label="补充备注" prop="remark" class="remark-form-item">
            <el-input
              v-model="formData.remark"
              type="textarea"
              :rows="8"
              class="remark-input"
              placeholder="例如：打样先发 1 张确认；表面哑膜；边缘锁边不掉线；大货交期 7 天。"
            />
            <div class="vendor-product-form__hint">
              支持多行，换行会保留。建议写清「谁、做什么、做到什么标准、什么时候交」。
            </div>
          </el-form-item>
        </section>
      </el-form>
    </div>
    <template #footer>
      <el-button @click="dialogVisible = false">取消</el-button>
      <el-button type="primary" :loading="formLoading" @click="submitForm">确定</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive, ref, unref } from 'vue'
import {
  ElMessage,
  ElNotification,
  type FormInstance,
  type FormRules,
  type UploadProps,
  type UploadUserFile,
} from 'element-plus'
import { Delete, Plus } from '@element-plus/icons-vue'
import {
  createVendorProduct,
  getVendorSelectOptions,
  updateVendorProduct,
  type VendorProductItem,
  type VendorSelectOption,
} from '@/api/vendor'
import { createImageViewer } from '@/components/ImageViewer'
import { uploadToCOS } from '@/api/cos'

const emit = defineEmits(['success'])

const formLoading = ref(false)
const dialogVisible = ref(false)
const formRef = ref<FormInstance>()
const lockVendor = ref(false)
/** 当前弹窗是否为编辑态；不依赖 formData.id，避免残留 id 把新增误判成更新 */
const editingId = ref<number | undefined>(undefined)
const vendors = ref<VendorSelectOption[]>([])
const imageFileList = ref<UploadUserFile[]>([])
const existingImages = ref<string[]>([])

const createEmptyForm = (): VendorProductItem => ({
  code: '',
  vendorId: undefined,
  name: '',
  model: '',
  size: '',
  productSize: '',
  packageSize: '',
  price: null,
  status: 'normal',
  moq: null,
  customAttributes: [],
  images: [],
  unit: '',
  remark: '',
})

const formData = reactive<VendorProductItem>(createEmptyForm())

const formRules: FormRules = {
  vendorId: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  name: [{ required: true, message: '请输入商品名称', trigger: 'blur' }],
}

const addCustomAttr = () => {
  if (!formData.customAttributes) formData.customAttributes = []
  formData.customAttributes.push({ name: '', value: '' })
}

const removeCustomAttr = (idx: number) => {
  formData.customAttributes?.splice(idx, 1)
}

const resetForm = () => {
  revokeLocalPreviewUrls()
  // 关键：必须先把 formData 上次的键全部删掉再写入空表单。
  // 用 Object.assign 直接覆盖时，createEmptyForm 里没有的键（尤其 id）不会被清除，
  // 编辑过一条商品后再点「新增」会残留旧 id，导致 submitForm 走更新分支把旧商品覆盖掉。
  Object.keys(formData).forEach((key) => {
    delete (formData as Record<string, any>)[key]
  })
  Object.assign(formData, createEmptyForm())
  existingImages.value = []
  imageFileList.value = []
  lockVendor.value = false
  editingId.value = undefined
  formRef.value?.clearValidate()
}

const revokeLocalPreviewUrls = () => {
  imageFileList.value.forEach((file) => {
    if (file.raw && typeof file.url === 'string' && file.url.startsWith('blob:')) {
      URL.revokeObjectURL(file.url)
    }
  })
}

const buildExistingFileList = (images: string[]) =>
  images.map((url) => ({
    name: url.substring(url.lastIndexOf('/') + 1),
    url,
  }))

const loadVendors = async (force = false) => {
  if (vendors.value.length > 0 && !force) return
  try {
    vendors.value = await getVendorSelectOptions()
  } catch {}
}

const open = (row?: VendorProductItem, defaultVendorId?: number) => {
  resetForm()
  dialogVisible.value = true

  // 异步预载/刷新供应商下拉列表，不阻塞弹窗的秒开显示
  loadVendors()

  if (row?.id) {
    const images = Array.isArray(row.images) ? row.images : []
    const customAttributes = Array.isArray(row.customAttributes) ? row.customAttributes : []

    editingId.value = row.id
    Object.assign(formData, {
      ...row,
      price: row.price === undefined ? null : row.price,
      status: row.status || 'normal',
      customAttributes: customAttributes.map((a) => ({ ...a })),
      images,
    })
    existingImages.value = [...images]
    imageFileList.value = buildExistingFileList(images)
    if (defaultVendorId) {
      lockVendor.value = true
    }
  } else {
    if (defaultVendorId) {
      formData.vendorId = defaultVendorId
      lockVendor.value = true
    }
  }
}

const beforeImageUpload: UploadProps['beforeUpload'] = (rawFile) => {
  const supportedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  const isImage = supportedTypes.includes(rawFile.type)
  const isLt5M = rawFile.size / 1024 / 1024 < 5

  if (!isImage) {
    ElNotification({
      title: '温馨提示',
      message: '仅支持 JPG、PNG、GIF、WEBP 图片格式',
      type: 'warning',
    })
  }

  if (!isLt5M) {
    ElNotification({
      title: '温馨提示',
      message: '单张图片大小不能超过 5MB',
      type: 'warning',
    })
  }

  return isImage && isLt5M
}

const handleImageChange: UploadProps['onChange'] = (uploadFile, uploadFiles) => {
  if (uploadFile.raw && (!uploadFile.url || !uploadFile.url.startsWith('blob:'))) {
    uploadFile.url = URL.createObjectURL(uploadFile.raw)
  }
  imageFileList.value = uploadFiles as UploadUserFile[]
}

const handleImageRemove: UploadProps['onRemove'] = (uploadFile, uploadFiles) => {
  if (uploadFile.raw && typeof uploadFile.url === 'string' && uploadFile.url.startsWith('blob:')) {
    URL.revokeObjectURL(uploadFile.url)
  }
  if (!uploadFile.raw && uploadFile.url) {
    existingImages.value = existingImages.value.filter((url) => url !== uploadFile.url)
  }
  imageFileList.value = uploadFiles as UploadUserFile[]
}

const handleImagePreview: UploadProps['onPreview'] = (uploadFile) => {
  const url = uploadFile.url || (uploadFile.raw ? URL.createObjectURL(uploadFile.raw) : '')
  if (!url) return
  createImageViewer({
    zIndex: 9999999,
    urlList: [url],
  })
}

const uploadPendingImages = async () => {
  const uploadedUrls = new Map<UploadUserFile, string>()

  for (const file of imageFileList.value) {
    if (!file.raw) continue

    // 统一走 buildCOSKey：users/{userId}_{account}/vendor-product/{YYYYMMDD}/{ts}_{filename}
    const result = await uploadToCOS({
      file: file.raw as File,
      category: 'vendor-product',
    })
    uploadedUrls.set(file, (result as any)?.url || result)
  }

  return imageFileList.value
    .map((file) => {
      if (file.raw) {
        return uploadedUrls.get(file) || ''
      }
      return file.url || ''
    })
    .filter(Boolean)
}

const submitForm = async () => {
  const form = unref(formRef)
  if (!form) return
  await form.validate(async (valid) => {
    if (!valid) return
    formLoading.value = true
    try {
      const images = await uploadPendingImages()
      const payload: VendorProductItem = {
        ...formData,
        vendorId: Number(formData.vendorId),
        price: formData.price === undefined ? null : formData.price,
        moq: formData.moq !== undefined && formData.moq !== null ? Number(formData.moq) : null,
        customAttributes: (formData.customAttributes || []).filter(
          (a) => a.name && String(a.name).trim(),
        ),
        images,
      }
      if (editingId.value) {
        await updateVendorProduct(editingId.value, payload)
        ElMessage.success('修改成功')
      } else {
        await createVendorProduct(payload)
        ElMessage.success('新增成功')
      }
      dialogVisible.value = false
      emit('success', payload)
    } catch (err: any) {
      ElMessage.error(err?.message || '保存失败')
    } finally {
      formLoading.value = false
    }
  })
}

defineExpose({
  open,
})
</script>

<style scoped lang="scss">
.vendor-product-fullscreen-dialog :deep(.el-dialog__body) {
  padding: 20px 28px;
}

.vendor-product-form {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.dialog-section {
  padding: 0;
}

.dialog-section-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.dialog-section-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.dialog-section-desc {
  margin-top: 5px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.section-counter {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 顶部标签 + 自适应网格：大屏多列一屏铺开，窄屏自动换行 */
.field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 4px 18px;
}

.field-grid :deep(.el-form-item) {
  margin-bottom: 4px;
}

.field-grid :deep(.el-form-item__label) {
  padding-bottom: 2px;
  font-weight: 500;
}

.field-span-2 {
  grid-column: span 2;
}

.dialog-empty-hint {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.custom-attr-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.custom-attr-row {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) minmax(260px, 2fr) 32px;
  gap: 12px;
  align-items: center;
}

.vendor-product-form__hint {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.remark-form-item :deep(.el-form-item__content) {
  display: block;
}

.remark-input :deep(.el-textarea__inner) {
  min-height: 200px;
  padding: 12px 14px;
  font-size: 14px;
  line-height: 1.8;
  resize: vertical;
}

.vendor-product-image-upload :deep(.el-upload--picture-card),
.vendor-product-image-upload :deep(.el-upload-list__item) {
  width: 120px;
  height: 120px;
  border-radius: 10px;
}

@media (max-width: 900px) {
  .field-span-2 {
    grid-column: span 1;
  }

  .custom-attr-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 32px;
  }
}
</style>
