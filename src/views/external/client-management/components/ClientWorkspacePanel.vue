<template>
  <div class="ws-panel" v-loading="loading">
    <!-- 顶栏：路径 + 空间摘要 + 操作 -->
    <div class="ws-top">
      <div class="ws-top__left">
        <span class="ws-path" :title="displayWorkspaceDir">
          {{ displayWorkspaceDir || "未设置工作目录" }}
        </span>
        <span v-if="report" class="ws-summary">
          <span>总计 <b>{{ formatBytes(report.totalSizeBytes) }}</b></span>
          <span class="ws-sep">·</span>
          <span>可清理 <b>{{ formatBytes(report.cleanableSizeBytes) }}</b></span>
          <span class="ws-sep">·</span>
          <span>保护 {{ formatBytes(report.protectedSizeBytes) }}</span>
          <span class="ws-sep">·</span>
          <span>{{ report.totalFileCount.toLocaleString() }} 文件</span>
        </span>
      </div>

      <div class="ws-top__actions">
        <el-button
          text
          size="small"
          :disabled="!isOnline || openingPath"
          @click="handleOpenPath('')"
        >
          打开目录
        </el-button>
        <el-button
          size="small"
          :disabled="!isOnline || loading"
          :loading="loading"
          @click="handleInspect"
        >
          {{ report ? "重新扫描" : "扫描" }}
        </el-button>
      </div>
    </div>

    <div v-if="!isOnline" class="ws-notice">
      客户端当前离线，在线后可扫描并清理工作目录。
    </div>
    <div v-else-if="errorMessage" class="ws-notice ws-notice--err">
      {{ errorMessage }}
    </div>

    <!-- 极简工具条 -->
    <div v-if="report" class="ws-bar">
      <div class="ws-bar__left">
        <el-button text size="small" @click="selectRecommendedCache">
          勾选推荐缓存
        </el-button>
        <el-button
          text
          size="small"
          :disabled="selectedIds.length === 0"
          @click="selectedIds = []"
        >
          清空
        </el-button>
        <span class="ws-bar__stat">
          已选 {{ selectedIds.length }} 项
          <template v-if="selectedBytes > 0">
            · {{ formatBytes(selectedBytes) }}
          </template>
        </span>
      </div>

      <div class="ws-bar__right">
        <el-button
          v-if="emptyBucketCount > 0"
          text
          size="small"
          @click="showEmpty = !showEmpty"
        >
          {{ showEmpty ? "隐藏空目录" : `显示空目录 (${emptyBucketCount})` }}
        </el-button>
        <el-select
          v-model="olderThanDays"
          size="small"
          style="width: 118px"
        >
          <el-option :value="0" label="全部清理" />
          <el-option :value="3" label="3 天前" />
          <el-option :value="7" label="7 天前" />
          <el-option :value="15" label="15 天前" />
          <el-option :value="30" label="30 天前" />
        </el-select>
        <el-button
          type="danger"
          plain
          size="small"
          :disabled="!isOnline || cleaning || selectedIds.length === 0"
          :loading="cleaning"
          @click="handleCleanup"
        >
          清理选中
        </el-button>
      </div>
    </div>

    <!-- 分组极简列表 -->
    <div v-if="report" class="ws-sections">
      <section
        v-for="group in visibleGroups"
        :key="group.tier"
        class="ws-section"
      >
        <div class="ws-section__head">
          <span class="ws-section__title">{{ group.title }}</span>
          <span class="ws-section__size">{{ formatBytes(group.totalBytes) }}</span>
        </div>

        <div class="ws-rows">
          <div
            v-for="item in group.items"
            :key="item.id"
            class="ws-row"
            :class="{
              'is-muted': !item.exists || item.sizeBytes === 0,
              'is-protected': !item.cleanable,
            }"
            :title="item.description"
          >
            <div class="ws-row__check">
              <el-checkbox
                v-if="item.cleanable"
                size="small"
                :model-value="selectedIds.includes(item.id)"
                :disabled="!item.exists || item.sizeBytes === 0"
                @change="(val: any) => toggleBucket(item.id, Boolean(val))"
              />
              <span v-else class="ws-dot" title="受保护，禁止清理" />
            </div>

            <span class="ws-row__name">{{ item.name }}</span>
            <span class="ws-row__path">{{ item.relativePath }}</span>

            <span class="ws-row__files">
              {{ item.fileCount > 0 ? `${item.fileCount} 文件` : "空" }}
            </span>
            <span class="ws-row__size">{{ formatBytes(item.sizeBytes) }}</span>

            <el-button
              v-if="item.exists"
              class="ws-row__open"
              text
              size="small"
              :disabled="!isOnline"
              @click="handleOpenPath(item.relativePath)"
            >
              打开
            </el-button>
            <span v-else class="ws-row__open-placeholder" />
          </div>
        </div>
      </section>

      <!-- 其他未归类目录（只读） -->
      <section v-if="report.otherEntries.length > 0" class="ws-section">
        <div class="ws-section__head">
          <span class="ws-section__title">其他目录</span>
          <span class="ws-section__size">{{ formatBytes(otherTotalBytes) }}</span>
        </div>

        <div class="ws-rows">
          <div
            v-for="entry in report.otherEntries"
            :key="entry.relativePath"
            class="ws-row is-protected"
          >
            <div class="ws-row__check">
              <span class="ws-dot" />
            </div>
            <span class="ws-row__name">{{ entry.name }}</span>
            <span class="ws-row__path">{{ entry.relativePath }}</span>
            <span class="ws-row__files">{{ entry.fileCount }} 文件</span>
            <span class="ws-row__size">{{ formatBytes(entry.sizeBytes) }}</span>
            <el-button
              class="ws-row__open"
              text
              size="small"
              :disabled="!isOnline"
              @click="handleOpenPath(entry.relativePath)"
            >
              打开
            </el-button>
          </div>
        </div>
      </section>
    </div>

    <el-empty
      v-else-if="!loading && isOnline"
      description="点击「扫描」查看工作目录占用"
      :image-size="40"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  cleanupClientWorkspaceStorage,
  inspectClientWorkspaceStorage,
  openClientWorkspaceStorage,
  type WebsocketConnectionVO,
  type WorkspaceBucketStats,
  type WorkspaceBucketTier,
  type WorkspaceStorageInspectResult,
} from "@/api/system/websocket";

const props = defineProps<{
  client: WebsocketConnectionVO;
  active?: boolean;
}>();

const loading = ref(false);
const cleaning = ref(false);
const openingPath = ref(false);
const errorMessage = ref("");
const report = ref<WorkspaceStorageInspectResult | null>(null);
const selectedIds = ref<string[]>([]);
const olderThanDays = ref<number>(0);
const showEmpty = ref(false);

const isOnline = computed(() => props.client?.isOnline !== false);

const displayWorkspaceDir = computed(() => {
  return (
    report.value?.workspaceDir ||
    props.client?.clientInfo?.workspaceDirectory ||
    ""
  );
});

const bucketMap = computed(() => {
  const map = new Map<string, WorkspaceBucketStats>();
  for (const b of report.value?.buckets || []) {
    map.set(b.id, b);
  }
  return map;
});

const selectedBytes = computed(() => {
  let sum = 0;
  for (const id of selectedIds.value) {
    sum += bucketMap.value.get(id)?.sizeBytes || 0;
  }
  return sum;
});

const otherTotalBytes = computed(() =>
  (report.value?.otherEntries || []).reduce((acc, item) => acc + item.sizeBytes, 0),
);

const emptyBucketCount = computed(() =>
  (report.value?.buckets || []).filter((b) => !b.exists || b.sizeBytes === 0).length,
);

const visibleGroups = computed(() => {
  const buckets = report.value?.buckets || [];
  const defs: Array<{
    tier: WorkspaceBucketTier;
    title: string;
  }> = [
    { tier: "cache", title: "临时与缓存" },
    { tier: "legacy", title: "历史残留" },
    { tier: "retention", title: "业务缓存与产出" },
    { tier: "protected", title: "系统保护区" },
  ];

  return defs
    .map((def) => {
      const all = buckets.filter((b) => b.tier === def.tier);
      const totalBytes = all.reduce((acc, it) => acc + it.sizeBytes, 0);
      const items = (showEmpty.value ? all : all.filter((b) => b.exists && b.sizeBytes > 0))
        .slice()
        .sort((a, b) => b.sizeBytes - a.sizeBytes);
      return { ...def, items, totalBytes };
    })
    .filter((g) => g.items.length > 0);
});

function toggleBucket(id: string, checked: boolean) {
  if (checked) {
    if (!selectedIds.value.includes(id)) {
      selectedIds.value = [...selectedIds.value, id];
    }
  } else {
    selectedIds.value = selectedIds.value.filter((item) => item !== id);
  }
}

function selectRecommendedCache() {
  if (!report.value) return;
  selectedIds.value = report.value.buckets
    .filter((b) => b.cleanable && b.defaultSelected && b.exists && b.sizeBytes > 0)
    .map((b) => b.id);
}

async function handleInspect() {
  if (!props.client?.id || !isOnline.value) return;
  loading.value = true;
  errorMessage.value = "";
  try {
    const res = await inspectClientWorkspaceStorage(props.client.id);
    if (!res?.success || !res?.data) {
      errorMessage.value =
        res?.message || "扫描失败，请确认客户端已重启并保持在线";
      return;
    }
    report.value = res.data;
    selectRecommendedCache();
  } catch (err: any) {
    errorMessage.value = err?.message || "扫描工作目录失败";
  } finally {
    loading.value = false;
  }
}

async function handleCleanup() {
  if (!props.client?.id || selectedIds.value.length === 0) return;

  const selectedNames = selectedIds.value
    .map((id) => bucketMap.value.get(id)?.name || id)
    .join("、");
  const hasRetentionSelected = selectedIds.value.some(
    (id) => bucketMap.value.get(id)?.tier === "retention",
  );
  const policyText =
    olderThanDays.value > 0
      ? `仅清理 ${olderThanDays.value} 天前的文件`
      : "清理所选目录下的全部文件";
  const extraWarn =
    hasRetentionSelected && olderThanDays.value === 0
      ? "\n提示：已勾选业务缓存/产出且策略为全部清理，建议按天数清理以避免影响待发布任务。"
      : "";

  try {
    await ElMessageBox.confirm(
      `清理项：${selectedNames}\n策略：${policyText}\n预计涉及：${formatBytes(selectedBytes.value)}${extraWarn}`,
      "确认清理",
      {
        type: "warning",
        confirmButtonText: "确认清理",
        cancelButtonText: "取消",
      },
    );
  } catch {
    return;
  }

  cleaning.value = true;
  try {
    const res = await cleanupClientWorkspaceStorage({
      clientId: props.client.id,
      categoryIds: [...selectedIds.value],
      olderThanDays: olderThanDays.value,
    });
    if (!res?.success || !res?.data) {
      ElMessage.error(res?.message || "清理失败");
      return;
    }
    const data = res.data;
    if (data.summaryAfter) {
      report.value = data.summaryAfter;
      selectedIds.value = selectedIds.value.filter((id) => {
        const b = data.summaryAfter.buckets.find((x) => x.id === id);
        return Boolean(b && b.exists && b.sizeBytes > 0);
      });
    }
    ElMessage.success(
      `已清理 ${data.deletedFiles} 个文件，释放 ${formatBytes(data.freedBytes)}`,
    );
  } catch (err: any) {
    ElMessage.error(err?.message || "清理异常");
  } finally {
    cleaning.value = false;
  }
}

async function handleOpenPath(relativePath: string) {
  if (!props.client?.id || !isOnline.value) return;
  openingPath.value = true;
  try {
    const res = await openClientWorkspaceStorage({
      clientId: props.client.id,
      relativePath,
    });
    if (res?.success) {
      ElMessage.success("已在客户端打开目录");
    } else {
      ElMessage.warning(res?.message || "打开目录失败");
    }
  } catch (err: any) {
    ElMessage.error(err?.message || "打开目录失败");
  } finally {
    openingPath.value = false;
  }
}

function formatBytes(bytes: number): string {
  const num = Number(bytes || 0);
  if (num <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let val = num;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

watch(
  () => [props.client?.id, props.active] as const,
  ([clientId, active], prev) => {
    const prevId = prev?.[0];
    if (clientId !== prevId) {
      report.value = null;
      selectedIds.value = [];
      errorMessage.value = "";
    }
    if (active && clientId && isOnline.value && !report.value && !loading.value) {
      void handleInspect();
    }
  },
  { immediate: true },
);
</script>

<style scoped lang="scss">
.ws-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ws-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.ws-top__left {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ws-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  user-select: text;
}

.ws-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;

  b {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.ws-sep {
  color: var(--el-text-color-placeholder);
}

.ws-top__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ws-notice {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  padding: 6px 0;

  &--err {
    color: var(--el-color-danger);
  }
}

.ws-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.ws-bar__left,
.ws-bar__right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ws-bar__stat {
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  margin-left: 4px;
}

.ws-sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ws-section {
  display: flex;
  flex-direction: column;
}

.ws-section__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-bottom: 5px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.ws-section__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.ws-section__size {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.ws-rows {
  display: flex;
  flex-direction: column;
}

.ws-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 4px;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  transition: background-color 0.12s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: var(--el-fill-color-lighter);
  }

  &.is-muted {
    opacity: 0.45;
  }

  &.is-protected {
    .ws-row__name {
      color: var(--el-text-color-secondary);
    }
  }
}

.ws-row__check {
  width: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ws-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--el-text-color-placeholder);
}

.ws-row__name {
  font-weight: 500;
  color: var(--el-text-color-primary);
  flex-shrink: 0;
  user-select: text;
}

.ws-row__path {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
  user-select: text;
}

.ws-row__files {
  width: 68px;
  text-align: right;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.ws-row__size {
  width: 72px;
  text-align: right;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.ws-row__open {
  flex-shrink: 0;
  padding: 0 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);

  &:hover {
    color: var(--el-text-color-primary);
  }
}

.ws-row__open-placeholder {
  width: 32px;
  flex-shrink: 0;
}
</style>
