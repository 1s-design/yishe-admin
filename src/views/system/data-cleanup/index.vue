<template>
  <ContentWrap :plain="true">
    <div class="cleanup-page">
      <div class="cleanup-toolbar">
        <el-button size="small" :loading="loading" @click="loadPolicies">刷新</el-button>
      </div>

      <div v-loading="loading" class="cleanup-table-wrap">
        <table class="cleanup-table">
          <thead>
            <tr>
              <th class="col-name">数据类型</th>
              <th class="col-switch">自动清理</th>
              <th class="col-rule">已完成保留</th>
              <th class="col-rule">失败保留</th>
              <th class="col-last">最近执行</th>
              <th class="col-ops">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in policies"
              :key="item.resourceType"
              class="cleanup-row"
            >
              <td class="col-name">
                <div class="name-cell">
                  <span class="name-cell__title">{{ item.label }}</span>
                  <span class="name-cell__stats">
                    完成 {{ item.stats.completed.toLocaleString() }} · 失败
                    {{ item.stats.failed.toLocaleString() }} · 进行中
                    {{ item.stats.active.toLocaleString() }}
                  </span>
                </div>
              </td>

              <td class="col-switch">
                <el-switch
                  v-model="item.enabled"
                  size="small"
                  :loading="savingMap[item.resourceType]"
                  @change="() => handleSave(item, true)"
                />
              </td>

              <td class="col-rule">
                <div class="rule-cell">
                  <el-checkbox v-model="item.cleanCompleted" size="small" />
                  <el-input-number
                    v-model="item.completedRetentionDays"
                    :min="1"
                    :max="365"
                    :disabled="!item.cleanCompleted"
                    size="small"
                    controls-position="right"
                  />
                  <span class="rule-cell__unit" :class="{ 'is-disabled': !item.cleanCompleted }">
                    天
                  </span>
                </div>
              </td>

              <td class="col-rule">
                <div class="rule-cell">
                  <el-checkbox v-model="item.cleanFailed" size="small" />
                  <el-input-number
                    v-model="item.failedRetentionDays"
                    :min="1"
                    :max="365"
                    :disabled="!item.cleanFailed"
                    size="small"
                    controls-position="right"
                  />
                  <span class="rule-cell__unit" :class="{ 'is-disabled': !item.cleanFailed }">
                    天
                  </span>
                </div>
              </td>

              <td class="col-last">
                <span v-if="item.lastRunAt" class="last-cell">
                  {{ formatTime(item.lastRunAt) }} · 删
                  {{ item.lastDeletedCount.toLocaleString() }}
                  <template v-if="item.resourceType === 'psd_set' && item.lastCosDeletedCount > 0">
                    (COS {{ item.lastCosDeletedCount.toLocaleString() }})
                  </template>
                  <span v-if="item.lastError" class="last-cell__err"> · {{ item.lastError }}</span>
                </span>
                <span v-else class="last-cell last-cell--empty">-</span>
              </td>

              <td class="col-ops">
                <div class="ops-cell">
                  <el-button
                    link
                    size="small"
                    type="primary"
                    :disabled="!isDirty(item)"
                    :loading="savingMap[item.resourceType]"
                    @click="handleSave(item, false)"
                  >
                    保存
                  </el-button>
                  <el-button
                    link
                    size="small"
                    type="danger"
                    :loading="runningMap[item.resourceType]"
                    @click="handleRunNow(item)"
                  >
                    立即清理
                  </el-button>
                </div>
              </td>
            </tr>

            <tr v-if="!loading && !policies.length">
              <td colspan="6" class="empty-cell">暂无配置项</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </ContentWrap>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import ContentWrap from "@/components/ContentWrap/src/ContentWrap.vue";
import {
  getDataCleanupPolicies,
  previewDataCleanup,
  runDataCleanupNow,
  saveDataCleanupPolicy,
  type DataCleanupExecutionResult,
  type DataCleanupPolicyItem,
  type DataCleanupResourceType,
} from "@/api/system/data-cleanup";

defineOptions({ name: "SystemDataCleanupIndex" });

interface PolicySnapshot {
  cleanCompleted: boolean;
  completedRetentionDays: number;
  cleanFailed: boolean;
  failedRetentionDays: number;
}

const loading = ref(false);
const policies = ref<DataCleanupPolicyItem[]>([]);
const snapshots = reactive<Record<string, PolicySnapshot>>({});

const savingMap = reactive<Record<string, boolean>>({});
const runningMap = reactive<Record<string, boolean>>({});

const recordSnapshot = (item: DataCleanupPolicyItem) => {
  snapshots[item.resourceType] = {
    cleanCompleted: item.cleanCompleted,
    completedRetentionDays: item.completedRetentionDays,
    cleanFailed: item.cleanFailed,
    failedRetentionDays: item.failedRetentionDays,
  };
};

const isDirty = (item: DataCleanupPolicyItem) => {
  const snap = snapshots[item.resourceType];
  if (!snap) return false;
  return (
    snap.cleanCompleted !== item.cleanCompleted ||
    snap.completedRetentionDays !== item.completedRetentionDays ||
    snap.cleanFailed !== item.cleanFailed ||
    snap.failedRetentionDays !== item.failedRetentionDays
  );
};

const formatTime = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const buildRunPayload = (item: DataCleanupPolicyItem) => ({
  resourceType: item.resourceType,
  cleanCompleted: item.cleanCompleted,
  completedRetentionDays: item.completedRetentionDays,
  cleanFailed: item.cleanFailed,
  failedRetentionDays: item.failedRetentionDays,
});

const loadPolicies = async () => {
  loading.value = true;
  try {
    const res = await getDataCleanupPolicies();
    const data = (res as any)?.data ?? res;
    const list = Array.isArray(data?.list) ? data.list : [];
    policies.value = list;
    list.forEach(recordSnapshot);
  } catch (err: any) {
    ElMessage.error(err?.message || "加载数据清理配置失败");
  } finally {
    loading.value = false;
  }
};

const replacePolicy = (updated: DataCleanupPolicyItem) => {
  const idx = policies.value.findIndex((p) => p.resourceType === updated.resourceType);
  if (idx >= 0) {
    policies.value[idx] = updated;
  }
  recordSnapshot(updated);
};

const handleSave = async (item: DataCleanupPolicyItem, silentSwitch: boolean) => {
  const key = item.resourceType;
  savingMap[key] = true;
  try {
    const res = await saveDataCleanupPolicy({
      resourceType: item.resourceType,
      enabled: item.enabled,
      cleanCompleted: item.cleanCompleted,
      completedRetentionDays: item.completedRetentionDays,
      cleanFailed: item.cleanFailed,
      failedRetentionDays: item.failedRetentionDays,
    });
    const updated = ((res as any)?.data ?? res) as DataCleanupPolicyItem;
    if (updated?.resourceType) {
      replacePolicy(updated);
    }
    ElMessage.success(
      silentSwitch
        ? `${item.label}自动清理已${item.enabled ? "开启" : "关闭"}`
        : `${item.label}配置已保存`,
    );
  } catch (err: any) {
    ElMessage.error(err?.message || "保存配置失败");
    await loadPolicies();
  } finally {
    savingMap[key] = false;
  }
};

const handleRunNow = async (item: DataCleanupPolicyItem) => {
  const key: DataCleanupResourceType = item.resourceType;
  if (!item.cleanCompleted && !item.cleanFailed) {
    ElMessage.warning("请至少勾选「已完成」或「失败」中的一项");
    return;
  }

  runningMap[key] = true;
  try {
    const previewRes = await previewDataCleanup(buildRunPayload(item));
    const preview = ((previewRes as any)?.data ?? previewRes) as DataCleanupExecutionResult;

    if (!preview?.willDeleteTotal) {
      ElMessage.info(`当前账号下没有超期的${item.label}可清理`);
      return;
    }

    await ElMessageBox.confirm(
      `确认清理当前账号下 ${preview.willDeleteTotal.toLocaleString()} 条${item.label}（完成 ${preview.willDeleteCompleted.toLocaleString()}、失败 ${preview.willDeleteFailed.toLocaleString()}）？删除后不可恢复。`,
      `确认清理${item.label}`,
      {
        type: "warning",
        confirmButtonText: "确认清理",
        cancelButtonText: "取消",
      },
    );

    const runRes = await runDataCleanupNow(buildRunPayload(item));
    const result = ((runRes as any)?.data ?? runRes) as DataCleanupExecutionResult;
    ElMessage.success(result?.message || "清理完成");
    await loadPolicies();
  } catch (err: any) {
    if (err !== "cancel" && err !== "close") {
      ElMessage.error(err?.message || "执行清理失败");
    }
  } finally {
    runningMap[key] = false;
  }
};

onMounted(() => {
  void loadPolicies();
});
</script>

<style scoped lang="scss">
.cleanup-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.cleanup-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.cleanup-table-wrap {
  width: 100%;
  overflow-x: auto;
  background: var(--ui-surface-panel, var(--app-content-surface-color));
  border: 1px solid var(--ui-border-default, var(--app-content-border-color));
  border-radius: var(--ui-radius-md, 12px);
}

.cleanup-table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  table-layout: auto;

  thead th {
    padding: 10px 14px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    text-align: left;
    white-space: nowrap;
    background: var(--ui-surface-muted, var(--app-content-surface-muted-color));
    border-bottom: 1px solid var(--ui-border-default, var(--app-content-border-color));
  }

  tbody td {
    padding: 12px 14px;
    font-size: 12.5px;
    color: var(--el-text-color-primary);
    vertical-align: middle;
    border-bottom: 1px solid var(--ui-border-subtle, var(--app-content-border-color));
  }

  tbody tr:last-child td {
    border-bottom: none;
  }
}

.cleanup-row {
  transition: background-color var(--ui-motion-fast, 0.14s ease);

  &:hover {
    background: var(--ui-surface-hover, var(--app-content-surface-muted-color));
  }
}

.col-switch {
  width: 84px;
}

.col-rule {
  width: 156px;
}

.col-ops {
  width: 124px;
}

.name-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.name-cell__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.name-cell__stats {
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.rule-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;

  :deep(.el-checkbox) {
    height: auto;
    margin-right: 0;
  }

  :deep(.el-input-number) {
    width: 74px;
  }
}

.rule-cell__unit {
  font-size: 12px;
  color: var(--el-text-color-regular);

  &.is-disabled {
    opacity: 0.4;
  }
}

.last-cell {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.last-cell--empty {
  color: var(--el-text-color-placeholder);
}

.last-cell__err {
  color: var(--el-color-danger);
}

.ops-cell {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  white-space: nowrap;

  :deep(.el-button) {
    margin: 0;
    padding: 0;
    font-size: 12.5px;
    font-weight: 500;
  }
}

.empty-cell {
  padding: 28px 14px !important;
  text-align: center;
  color: var(--el-text-color-placeholder);
}
</style>
