<template>
  <el-popover
    placement="right"
    trigger="hover"
    :width="420"
    :show-after="260"
    :hide-after="140"
    :persistent="false"
    popper-class="material-relation-popper"
    :popper-style="{ padding: '12px 14px', borderRadius: '8px' }"
    @before-enter="load"
  >
    <template #reference>
      <button
        type="button"
        class="relation-trigger relation-trigger--link"
        :class="{ 'relation-trigger--linked': hasRelated }"
        title="查看/管理关联图"
        @click.stop="emit('open-manage', row)"
      >
        <el-icon :size="12"><Link /></el-icon>
      </button>
    </template>

    <div v-loading="loading" class="relation-card">
      <section class="relation-card__section">
        <header class="relation-card__header">
          <span class="relation-card__title">关联图</span>
          <span v-if="related.length" class="relation-card__count">{{ related.length }}</span>
          <span v-else-if="!loading" class="relation-card__hint">未关联</span>
          <button type="button" class="relation-card__action" @click.stop="emit('open-manage', row)">管理</button>
        </header>

        <ul v-if="related.length" class="relation-card__items">
          <li v-for="(item, idx) in related" :key="item.id" class="relation-card__row">
            <div class="relation-card__thumb-box">
              <el-image
                :src="thumbUrl(item)"
                :preview-src-list="previewSrcList"
                :initial-index="previewIndex(item, idx)"
                :preview-teleported="true"
                :hide-on-click-modal="true"
                lazy
                fit="contain"
                class="relation-card__thumb"
              >
                <template #error>
                  <div class="relation-card__thumb-empty">无图</div>
                </template>
              </el-image>
            </div>

            <div class="relation-card__info">
              <div class="relation-card__name" :title="item.name || '未命名素材'">
                {{ item.name || '未命名素材' }}
              </div>

              <div class="relation-card__id-line">
                <span class="relation-card__id-label">ID</span>
                <span class="relation-card__id-val" :title="String(item.id)">{{ item.id }}</span>
                <button
                  type="button"
                  class="relation-card__copy-btn"
                  title="复制 ID"
                  @click.stop="copyId(item.id)"
                >
                  <el-icon :size="12"><CopyDocument /></el-icon>
                </button>
              </div>

              <div v-if="item.width && item.height" class="relation-card__meta">
                <span>{{ item.width }} × {{ item.height }}</span>
                <span v-if="item.code" class="relation-card__meta-code">{{ item.code }}</span>
              </div>
              <div v-else-if="item.code" class="relation-card__meta">
                <span class="relation-card__meta-code">{{ item.code }}</span>
              </div>
            </div>
          </li>
        </ul>

        <div v-else-if="!loading" class="relation-card__empty-tip">
          暂无关联印花，点击「管理」可快速添加
        </div>
      </section>

      <p v-for="message in errors" :key="message" class="relation-card__error">{{ message }}</p>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { CopyDocument, Link } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { getFastPreviewImageUrl } from '@/utils/image'
import {
  loadMaterialRelations,
  type MaterialRelations
} from './useMaterialRelations'

const props = defineProps<{ row: any }>()

const emit = defineEmits<{
  (e: 'open-manage', row: any): void
}>()

const loading = ref(false)
const relations = ref<MaterialRelations>({ related: [], bindings: [], errors: [] })

const related = computed(() => relations.value.related)
const errors = computed(() => relations.value.errors)

const previewSrcList = computed(() =>
  related.value.map((item) => item?.url || item?.originUrl).filter(Boolean)
)

function previewIndex(item: any, fallbackIdx: number) {
  const target = item?.url || item?.originUrl
  if (!target) return 0
  const found = previewSrcList.value.indexOf(target)
  return found >= 0 ? found : fallbackIdx
}

/** 列表接口已返回 relatedImageIds，这里免费取数量做高亮，不额外发查询 */
const hasRelated = computed(() => {
  const ids = props.row?.relatedImageIds
  return Array.isArray(ids) && ids.length > 0
})

async function load() {
  const id = String(props.row?.id || '')
  if (!id) return
  if (!relations.value.related?.length) {
    loading.value = true
  }
  try {
    relations.value = await loadMaterialRelations(id)
  } finally {
    loading.value = false
  }
}

function thumbUrl(item: any) {
  const url = item?.url || item?.originUrl || ''
  return url ? getFastPreviewImageUrl(url, { width: 160, height: 160 }) : ''
}

async function copyId(id: string | number) {
  const text = String(id || '').trim()
  if (!text) return
  try {
    if (navigator?.clipboard?.writeText) {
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
    ElMessage.success('已复制素材 ID')
  } catch {
    ElMessage.error('复制失败，请手动选中复制')
  }
}
</script>

<style scoped>
/* 缩略图触发胶囊：圆形高级暗色磨砂小胶囊 */
.relation-trigger {
  position: relative;
  display: inline-flex;
  width: 20px;
  height: 20px;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  line-height: 1;
  color: #ffffff;
  background: rgba(18, 20, 24, 0.68);
  backdrop-filter: blur(6px) saturate(140%);
  -webkit-backdrop-filter: blur(6px) saturate(140%);
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  outline: none;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.relation-trigger:hover {
  color: #ffffff;
  background: #0284c7;
  border-color: #38bdf8;
  z-index: 2;
}

.relation-trigger:focus-visible {
  outline: 2px solid #0284c7;
  outline-offset: 1px;
}

/* 已有关联图高亮状态：带清爽蓝色微光环 */
.relation-trigger--linked {
  border-color: rgba(56, 189, 248, 0.8);
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.35),
    0 0 0 1.5px rgba(56, 189, 248, 0.35);
}

/* 弹层扁平化边框 */
:global(.material-relation-popper.el-popover) {
  border: 1px solid var(--el-border-color-light) !important;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08) !important;
}

:global(html.dark .material-relation-popper.el-popover),
:global(html[class*="dark"] .material-relation-popper.el-popover) {
  border-color: rgba(255, 255, 255, 0.12) !important;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45) !important;
}

.relation-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 36px;
}

.relation-card__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.relation-card__header {
  display: flex;
  gap: 6px;
  align-items: center;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.relation-card__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.relation-card__count {
  padding: 0 6px;
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color);
  border-radius: 999px;
}

.relation-card__header .relation-card__action {
  margin-left: auto;
}

.relation-card__items {
  display: flex;
  flex-direction: column;
  max-height: 380px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.relation-card__row {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 8px 4px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}

.relation-card__row:first-child {
  padding-top: 2px;
}

.relation-card__row:last-child {
  padding-bottom: 2px;
  border-bottom: none;
}

.relation-card__thumb-box {
  flex: none;
  width: 76px;
  height: 76px;
  overflow: hidden;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.relation-card__thumb {
  display: block;
  width: 100%;
  height: 100%;
  cursor: zoom-in;
}

.relation-card__thumb-empty {
  display: flex;
  width: 100%;
  height: 100%;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  align-items: center;
  justify-content: center;
}

.relation-card__info {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
  padding-top: 1px;
}

.relation-card__name {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.38;
  color: var(--el-text-color-primary);
  word-break: break-word;
  user-select: text;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.relation-card__id-line {
  display: flex;
  gap: 5px;
  align-items: center;
  min-width: 0;
}

.relation-card__id-label {
  flex: none;
  padding: 0 4px;
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color);
  border-radius: 3px;
}

.relation-card__id-val {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.35;
  color: var(--el-text-color-secondary);
  word-break: break-all;
  user-select: all;
}

.relation-card__copy-btn {
  flex: none;
  display: inline-flex;
  width: 22px;
  height: 22px;
  padding: 0;
  margin: 0;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  align-items: center;
  justify-content: center;
  transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
}

.relation-card__copy-btn:hover {
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  border-color: color-mix(in srgb, var(--el-color-primary) 22%, transparent);
}

.relation-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-placeholder);
}

.relation-card__meta-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.relation-card__hint {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.relation-card__empty-tip {
  padding: 8px 4px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.relation-card__error {
  margin: 0;
  font-size: 12px;
  color: var(--el-color-danger);
}

.relation-card__action {
  display: inline-flex;
  gap: 2px;
  align-items: center;
  padding: 2px 8px;
  margin: 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.relation-card__action:hover {
  color: var(--el-color-primary-light-3);
  background: color-mix(in srgb, var(--el-color-primary) 9%, transparent);
  border-color: color-mix(in srgb, var(--el-color-primary) 20%, transparent);
}

.relation-card__action:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}
</style>
