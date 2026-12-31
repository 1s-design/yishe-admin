<template>
  <div class="tpl-assets">
    <div class="tpl-assets__bar">
      <div class="tpl-assets__seg" role="tablist">
        <button
          type="button"
          class="tpl-assets__seg-btn"
          :class="{ 'is-active': activeKind === 'background' }"
          @click="activeKind = 'background'"
        >
          背景图
          <span class="tpl-assets__count">{{ normalizedAssets.backgrounds.length }}</span>
        </button>
        <button
          type="button"
          class="tpl-assets__seg-btn"
          :class="{ 'is-active': activeKind === 'overlay' }"
          @click="activeKind = 'overlay'"
        >
          装饰图
          <span class="tpl-assets__count">{{ normalizedAssets.overlays.length }}</span>
        </button>
      </div>

      <div class="tpl-assets__actions">
        <el-input
          v-if="currentList.length > 6"
          v-model="searchQuery"
          size="small"
          clearable
          placeholder="筛选名称"
          class="tpl-assets__search"
        />
        <el-button
          size="small"
          type="primary"
          :loading="uploading"
          @click="triggerFileInput"
        >
          + 上传{{ activeKind === 'overlay' ? '装饰图' : '背景图' }}
        </el-button>
        <input
          ref="fileInputRef"
          type="file"
          accept="image/*"
          multiple
          style="display: none"
          @change="handleFileSelect"
        />
      </div>
    </div>

    <div class="tpl-assets__body">
      <div v-if="!filteredList.length" class="tpl-assets__empty">
        <span class="tpl-assets__empty-text">
          {{
            currentList.length
              ? '没有匹配的素材'
              : activeKind === 'overlay'
                ? '暂无模板专属装饰图'
                : '暂无模板专属背景图'
          }}
        </span>
        <el-button
          v-if="!currentList.length"
          size="small"
          type="primary"
          plain
          :loading="uploading"
          @click="triggerFileInput"
        >
          + 上传{{ activeKind === 'overlay' ? '装饰图' : '背景图' }}
        </el-button>
      </div>

      <div v-else class="tpl-assets__grid">
        <div
          v-for="item in filteredList"
          :key="item.id"
          class="tpl-asset-card"
        >
          <div
            class="tpl-asset-card__stage"
            :class="{ 'is-checker': activeKind === 'overlay' }"
          >
            <el-image
              :src="
                getPreviewImageUrl(item.url, {
                  width: 360,
                  height: 360,
                  quality: 88,
                  format: activeKind === 'overlay' ? undefined : 'webp',
                })
              "
              :preview-src-list="previewUrlList"
              :initial-index="previewUrlList.indexOf(item.url)"
              preview-teleported
              hide-on-click-modal
              :fit="activeKind === 'overlay' ? 'contain' : 'cover'"
              lazy
              class="tpl-asset-card__img"
            />
            <span
              class="tpl-asset-card__ref"
              :class="{ 'is-used': getRefCount(item.url) > 0 }"
            >
              {{ getRefCount(item.url) > 0 ? `引用 ${getRefCount(item.url)}` : '未引用' }}
            </span>
          </div>

          <div class="tpl-asset-card__foot">
            <div v-if="editingId === item.id" class="tpl-asset-card__rename">
              <el-input
                v-model="editingName"
                size="small"
                maxlength="60"
                @keyup.enter="commitRename(item)"
                @blur="commitRename(item)"
              />
            </div>
            <div
              v-else
              class="tpl-asset-card__name"
              :title="item.name"
              @dblclick="startRename(item)"
            >
              {{ item.name }}
            </div>

            <div class="tpl-asset-card__ops">
              <el-button size="small" text @click="startRename(item)">改名</el-button>
              <el-button size="small" text type="primary" @click="copyUrl(item.url)">
                复制链接
              </el-button>
              <el-button size="small" text type="danger" @click="removeAsset(item)">
                移除
              </el-button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useClipboard } from "@vueuse/core";
import { psdTemplateApi } from "@/api/psdTemplate";
import { uploadToCOS } from "@/api/cos";
import { useUserStore } from "@/store/modules/user";
import { getPreviewImageUrl } from "@/utils/image";

export type PsdTemplateAssetKind = "background" | "overlay";

export interface PsdTemplateAssetItem {
  id: string;
  name: string;
  url: string;
  kind: PsdTemplateAssetKind;
  tags?: string[];
  width?: number;
  height?: number;
  size?: number;
  createdAt?: string;
}

export interface PsdTemplateAssets {
  backgrounds: PsdTemplateAssetItem[];
  overlays: PsdTemplateAssetItem[];
}

const props = withDefaults(
  defineProps<{
    modelValue?: PsdTemplateAssets | null;
    templateId?: string;
    configVariants?: any[];
    psdTemplateConfig?: any;
  }>(),
  {
    modelValue: () => ({ backgrounds: [], overlays: [] }),
    templateId: "",
    configVariants: () => [],
    psdTemplateConfig: null,
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: PsdTemplateAssets): void;
}>();

const userStore = useUserStore();
const { copy } = useClipboard();

const activeKind = ref<PsdTemplateAssetKind>("background");
const searchQuery = ref("");
const uploading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);
const editingId = ref("");
const editingName = ref("");

const normalizedAssets = computed<PsdTemplateAssets>(() => ({
  backgrounds: Array.isArray(props.modelValue?.backgrounds)
    ? props.modelValue!.backgrounds
    : [],
  overlays: Array.isArray(props.modelValue?.overlays)
    ? props.modelValue!.overlays
    : [],
}));

const currentList = computed(() =>
  activeKind.value === "overlay"
    ? normalizedAssets.value.overlays
    : normalizedAssets.value.backgrounds,
);

const filteredList = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase();
  if (!kw) return currentList.value;
  return currentList.value.filter(
    (item) =>
      item.name.toLowerCase().includes(kw) || item.url.toLowerCase().includes(kw),
  );
});

const previewUrlList = computed(() => filteredList.value.map((item) => item.url));

function normalizeUrlKey(url: string): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    return decodeURIComponent(new URL(raw).pathname).replace(/^\/+/, "").toLowerCase();
  } catch {
    return raw.split("?")[0].replace(/^\/+/, "").toLowerCase();
  }
}

const refCountMap = computed(() => {
  const counts = new Map<string, number>();
  const bump = (u: unknown) => {
    const key = normalizeUrlKey(String(u || ""));
    if (!key) return;
    counts.set(key, (counts.get(key) || 0) + 1);
  };
  const scanConfig = (cfg: any) => {
    if (!cfg || typeof cfg !== "object") return;
    if (cfg.defaults?.background_image_path) bump(cfg.defaults.background_image_path);
    if (Array.isArray(cfg.smart_objects)) {
      for (const so of cfg.smart_objects) {
        if (so?.fixed_image_url) bump(so.fixed_image_url);
        if (so?.fixed_image_path) bump(so.fixed_image_path);
        if (so?.background_image_path) bump(so.background_image_path);
      }
    }
    if (Array.isArray(cfg.overlays)) {
      for (const ov of cfg.overlays) {
        if (Array.isArray(ov?.images)) {
          for (const img of ov.images) {
            if (img?.image_path) bump(img.image_path);
            else if (img?.image_url) bump(img.image_url);
          }
        } else if (ov?.image_path) {
          bump(ov.image_path);
        }
      }
    }
  };
  scanConfig(props.psdTemplateConfig);
  for (const v of props.configVariants || []) {
    scanConfig(v?.config);
  }
  return counts;
});

function getRefCount(url: string): number {
  return refCountMap.value.get(normalizeUrlKey(url)) || 0;
}

function emitNext(next: PsdTemplateAssets) {
  emit("update:modelValue", {
    backgrounds: [...next.backgrounds],
    overlays: [...next.overlays],
  });
}

function triggerFileInput() {
  fileInputRef.value?.click();
}

async function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  if (!files.length) return;

  const imageFiles = files.filter((f) => f.type.startsWith("image/"));
  if (!imageFiles.length) {
    ElMessage.warning("请选择图片文件");
    return;
  }

  uploading.value = true;
  let successCount = 0;
  let latestAssets: PsdTemplateAssets = {
    backgrounds: [...normalizedAssets.value.backgrounds],
    overlays: [...normalizedAssets.value.overlays],
  };

  try {
    for (const file of imageFiles) {
      if (props.templateId) {
        const res: any = await psdTemplateApi.uploadTemplateAsset(
          props.templateId,
          file,
          activeKind.value,
        );
        if (res?.templateAssets) {
          latestAssets = res.templateAssets;
        }
        successCount += 1;
      } else {
        const cos = await uploadToCOS({
          file,
          category: "psd-template",
          account:
            (userStore.user as any)?.account ||
            userStore.user?.shortName ||
            userStore.user?.name ||
            "anonymous",
          userId: (userStore.user as any)?.id || (userStore as any).userInfo?.id,
          isThumbnail: false,
        });
        const newItem: PsdTemplateAssetItem = {
          id: `${activeKind.value === "overlay" ? "ov" : "bg"}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name.replace(/\.[^.]+$/, "").trim() || file.name,
          url: cos.url,
          kind: activeKind.value,
          size: file.size,
          createdAt: new Date().toISOString(),
        };
        if (activeKind.value === "overlay") {
          latestAssets.overlays.unshift(newItem);
        } else {
          latestAssets.backgrounds.unshift(newItem);
        }
        successCount += 1;
      }
    }
    emitNext(latestAssets);
    ElMessage.success(
      props.templateId
        ? `已上传 ${successCount} 张${activeKind.value === "overlay" ? "装饰图" : "背景图"}`
        : `已上传 ${successCount} 张素材，保存模板后生效`,
    );
  } catch (err: any) {
    ElMessage.error(err?.message || "上传素材失败");
  } finally {
    uploading.value = false;
  }
}

function startRename(item: PsdTemplateAssetItem) {
  editingId.value = item.id;
  editingName.value = item.name;
}

function commitRename(item: PsdTemplateAssetItem) {
  if (editingId.value !== item.id) return;
  const trimmed = editingName.value.trim();
  editingId.value = "";
  if (!trimmed || trimmed === item.name) return;

  const listKey = activeKind.value === "overlay" ? "overlays" : "backgrounds";
  const next: PsdTemplateAssets = {
    backgrounds: [...normalizedAssets.value.backgrounds],
    overlays: [...normalizedAssets.value.overlays],
  };
  next[listKey] = next[listKey].map((entry) =>
    entry.id === item.id ? { ...entry, name: trimmed } : entry,
  );
  emitNext(next);
}

async function copyUrl(url: string) {
  try {
    await copy(url);
    ElMessage.success("已复制素材链接");
  } catch {
    ElMessage.error("复制失败");
  }
}

async function removeAsset(item: PsdTemplateAssetItem) {
  const refCount = getRefCount(item.url);
  if (refCount > 0) {
    try {
      await ElMessageBox.confirm(
        `「${item.name}」当前被配置方案引用 ${refCount} 次。仅从素材库列表中移除，不会删除 COS 原图，是否继续？`,
        "移除确认",
        {
          confirmButtonText: "确认移除",
          cancelButtonText: "取消",
          type: "warning",
        },
      );
    } catch {
      return;
    }
  }
  const listKey = activeKind.value === "overlay" ? "overlays" : "backgrounds";
  const next: PsdTemplateAssets = {
    backgrounds: [...normalizedAssets.value.backgrounds],
    overlays: [...normalizedAssets.value.overlays],
  };
  next[listKey] = next[listKey].filter((entry) => entry.id !== item.id);
  emitNext(next);
}
</script>

<style lang="less" scoped>
.tpl-assets {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--el-fill-color-extra-light);
}

.tpl-assets__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  flex-shrink: 0;
}

.tpl-assets__seg {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border-radius: 7px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  gap: 2px;
}

.tpl-assets__seg-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 10px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  cursor: pointer;

  &:hover:not(.is-active) {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    font-weight: 500;
  }
}

.tpl-assets__count {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
}

.tpl-assets__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.tpl-assets__search {
  width: 150px !important;
}

.tpl-assets__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 20px;
}

.tpl-assets__empty {
  height: 100%;
  min-height: 200px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  background: var(--el-bg-color);

  &-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.tpl-assets__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));
  gap: 12px;
}

.tpl-asset-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);

  &__stage {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    background: #1a1f28;
    border-bottom: 1px solid var(--el-border-color-extra-light);
    overflow: hidden;

    &.is-checker {
      background-color: #252b36;
      background-image:
        linear-gradient(45deg, rgba(255, 255, 255, 0.08) 25%, transparent 25%),
        linear-gradient(-45deg, rgba(255, 255, 255, 0.08) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, rgba(255, 255, 255, 0.08) 75%),
        linear-gradient(-45deg, transparent 75%, rgba(255, 255, 255, 0.08) 75%);
      background-size: 14px 14px;
      background-position: 0 0, 0 7px, 7px -7px, -7px 0;
    }
  }

  &__img {
    width: 100%;
    height: 100%;
    display: block;
    cursor: zoom-in;
  }

  &__ref {
    position: absolute;
    left: 6px;
    bottom: 6px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(15, 23, 42, 0.72);
    color: rgba(255, 255, 255, 0.75);
    font-size: 10px;
    line-height: 15px;
    pointer-events: none;

    &.is-used {
      background: rgba(16, 185, 129, 0.85);
      color: #fff;
      font-weight: 500;
    }
  }

  &__foot {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 9px 6px;
    min-width: 0;
  }

  &__name {
    font-size: 12px;
    font-weight: 500;
    line-height: 1.35;
    color: var(--el-text-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: text;
  }

  &__ops {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    margin-right: -4px;

    :deep(.el-button) {
      padding: 2px 4px;
      height: 22px;
      font-size: 11px;
    }
  }
}
</style>
