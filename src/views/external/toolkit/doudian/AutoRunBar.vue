<template>
  <div
    class="dd-auto"
    :class="{
      'is-running': isRunning && !isStale,
      'is-stale': isStale,
    }"
  >
    <div class="dd-auto__bar">
      <!-- 左侧：醒目状态胶囊 + 核心三项指标 -->
      <div class="dd-auto__left">
        <span class="dd-pill" :class="pillClass">
          <span class="dd-pill__dot" />
          <span>{{ stateText }}</span>
        </span>

        <template v-if="runner">
          <span class="dd-metric">
            <template v-if="isProductScanMode">
              第 <b>{{ currentPage }}</b><template v-if="totalPages > 0">/{{ totalPages }}</template> 页
            </template>
            <template v-else>商机 <b>{{ clueProgress }}</b></template>
          </span>
          <span class="dd-sep">·</span>
          <span class="dd-metric">已提交 <b>{{ (stats.totalSubmitted ?? 0).toLocaleString() }}</b></span>
          <template v-if="overallPassPercent">
            <span class="dd-sep">·</span>
            <span class="dd-metric">过审 <b>{{ overallPassPercent }}</b></span>
          </template>
          <template v-if="isRunning && runner?.stopRequested">
            <span class="dd-sep">·</span>
            <span class="dd-note">收尾停止中</span>
          </template>
          <template v-else-if="!isRunning && runner?.pauseReason">
            <span class="dd-sep">·</span>
            <span class="dd-note">{{ runner.pauseReason }}</span>
          </template>
        </template>
        <span v-else-if="statusError" class="dd-err">{{ statusError }}</span>
      </div>

      <!-- 右侧：启停主操作 + 极简辅助操作 -->
      <div class="dd-auto__right">
        <el-button
          v-if="recentLogs.length"
          size="small"
          text
          class="dd-text-btn"
          @click="logsExpanded = !logsExpanded"
        >
          {{ logsExpanded ? "收起日志" : "日志" }}
        </el-button>

        <el-button
          size="small"
          text
          class="dd-text-btn"
          :loading="auditing"
          :disabled="!props.clientId"
          @click="handleAudit"
        >
          巡检
        </el-button>

        <el-popover placement="bottom-end" :width="296" trigger="click">
          <template #reference>
            <el-button size="small" text class="dd-text-btn" :disabled="!props.clientId">
              参数
            </el-button>
          </template>
          <div class="dd-auto__form">
            <div class="dd-auto__form-row">
              <span>运行模式</span>
              <el-select v-model="form.mode" size="small" style="width: 148px">
                <el-option label="逐品全店（推荐）" value="product-scan" />
                <el-option label="按商机批量" value="clue-batch" />
              </el-select>
            </div>
            <template v-if="form.mode === 'clue-batch'">
              <div class="dd-auto__form-row">
                <span>卖点词</span>
                <el-input v-model="form.keywordText" size="small" placeholder="留空自动提炼" style="width: 148px" />
              </div>
              <div class="dd-auto__form-row">
                <span>每词取商机数</span>
                <el-input-number v-model="form.maxCluesPerCategory" size="small" :min="2" :max="50" />
              </div>
              <div class="dd-auto__form-row">
                <span>每次多选件数</span>
                <el-input-number v-model="form.batchSize" size="small" :min="1" :max="20" />
              </div>
              <div class="dd-auto__form-row">
                <span>每商机配额</span>
                <el-input-number v-model="form.maxItemsPerClue" size="small" :min="0" :max="2000" :step="20" />
              </div>
            </template>
            <template v-else>
              <div class="dd-auto__form-row">
                <span>商品筛选词</span>
                <el-input v-model="form.productKeyword" size="small" placeholder="留空扫全店" style="width: 148px" />
              </div>
            </template>
            <div class="dd-auto__form-row">
              <span>单品最多挂商机</span>
              <el-input-number v-model="form.maxCluesPerProduct" size="small" :min="1" :max="10" />
            </div>
            <div class="dd-auto__form-row">
              <span>间隔（毫秒）</span>
              <el-input-number v-model="form.delayMs" size="small" :min="1000" :max="30000" :step="500" />
            </div>
            <div class="dd-auto__form-row">
              <span>单轮上限（0不限）</span>
              <el-input-number v-model="form.maxItemsPerRun" size="small" :min="0" :max="5000" />
            </div>
          </div>
        </el-popover>

        <el-button
          size="small"
          class="dd-main-btn"
          :type="enabled ? 'danger' : 'primary'"
          :plain="enabled"
          :loading="toggling"
          :disabled="!props.clientId || toggling"
          @click="handleToggle(!enabled)"
        >
          {{ enabled ? "停止" : "启动自动关联" }}
        </el-button>
      </div>
    </div>

    <!-- 2px 极细进度条 -->
    <div v-if="isProductScanMode && totalPages > 0" class="dd-progress-track">
      <div
        class="dd-progress-bar"
        :class="{ 'is-running': isRunning && !isStale, 'is-stale': isStale }"
        :style="{ width: `${progressPercent}%` }"
      />
    </div>

    <!-- 默认折叠的紧凑日志 -->
    <div v-if="logsExpanded && recentLogs.length" class="dd-log-panel">
      <div v-for="(log, idx) in recentLogs" :key="`${log.at}-${idx}`" class="dd-log-row">
        <span class="dd-log-row__time">{{ formatShortTime(log.at) }}</span>
        <span class="dd-log-row__msg" :class="`is-${log.level || 'info'}`">{{ log.message }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElButton, ElInput, ElInputNumber, ElMessage, ElOption, ElPopover, ElSelect } from "element-plus";
import {
  auditDoudianRunner,
  getDoudianRunnerStatus,
  startDoudianRunner,
  stopDoudianRunner,
} from "@/api/external/toolkit";

export interface DoudianRunnerSummary {
  running: boolean;
  stale: boolean;
  currentPage: number;
  totalPages: number;
  totalSubmitted: number;
  pauseReason: string;
}

const props = defineProps<{
  clientId: string;
  profileId?: string;
}>();

const emit = defineEmits<{
  (e: "status-change", summary: DoudianRunnerSummary): void;
}>();

const enabled = ref(false);
const toggling = ref(false);
const auditing = ref(false);
const runner = ref<any>(null);
const desiredRunning = ref(false);
const statusError = ref("");
const formSyncedFromClient = ref(false);
const logsExpanded = ref(false);
const nowTs = ref(Date.now());

const form = ref({
  mode: "product-scan" as "product-scan" | "clue-batch",
  productKeyword: "",
  keywordText: "电竞, 国风, 水墨, 新中式, 二次元, 动漫",
  maxCluesPerCategory: 20,
  batchSize: 10,
  maxItemsPerClue: 200,
  maxCluesPerProduct: 5,
  delayMs: 1200,
  maxItemsPerRun: 0,
});

const isRunning = computed(() => !!runner.value?.running);
const stats = computed(() => runner.value?.stats || {});
const audit = computed(() => runner.value?.auditSummary || null);
const recentLogs = computed<Array<{ at?: string; level?: string; message?: string }>>(() =>
  Array.isArray(runner.value?.recentLogs) ? runner.value.recentLogs.slice(0, 25) : [],
);
const isProductScanMode = computed(() => runner.value?.config?.mode !== "clue-batch");

const currentPage = computed(() => Number(runner.value?.cursor?.currentPage ?? 1));
const pageSize = computed(() => Math.max(1, Number(runner.value?.config?.pageSize ?? 20)));
const totalProducts = computed(() => Number(runner.value?.cursor?.totalProducts ?? 0));
const totalPages = computed(() =>
  totalProducts.value > 0 ? Math.ceil(totalProducts.value / pageSize.value) : 0,
);
const progressPercent = computed(() => {
  if (totalPages.value <= 0) return 0;
  return Math.min(100, Math.max(1, Math.round((currentPage.value / totalPages.value) * 100)));
});

const overallPassPercent = computed(() => {
  if (!audit.value?.passRate) return "";
  const m = String(audit.value.passRate).match(/^(\d+%)/);
  return m ? m[1] : String(audit.value.passRate);
});

const staleMinutes = computed(() => {
  if (!isRunning.value) return 0;
  const lastAt = recentLogs.value[0]?.at || runner.value?.startedAt;
  if (!lastAt) return 0;
  const diffMs = nowTs.value - new Date(lastAt).getTime();
  return diffMs > 0 ? Math.floor(diffMs / 60_000) : 0;
});

const isStale = computed(() => isRunning.value && staleMinutes.value >= 5);

const clueProgress = computed(() => {
  const cursor = runner.value?.cursor;
  const queue = runner.value?.config?.clueQueue;
  const total =
    runner.value?.clueQueueTotal ??
    (Array.isArray(queue) && queue.length ? queue.length : "-");
  return `${(cursor?.clueIndex ?? 0) + 1}/${total}`;
});

const pillClass = computed(() => {
  if (isStale.value) return "is-stale";
  if (isRunning.value) return "is-running";
  if (statusError.value) return "is-error";
  return "is-idle";
});

const stateText = computed(() => {
  if (!props.clientId) return "未选客户端";
  if (isStale.value) return `疑似卡顿 ${staleMinutes.value}m`;
  if (isRunning.value) return "运行中";
  if (statusError.value) return "连接异常";
  return "已停止";
});

function formatShortTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function emitSummary() {
  emit("status-change", {
    running: isRunning.value,
    stale: isStale.value,
    currentPage: currentPage.value,
    totalPages: totalPages.value,
    totalSubmitted: Number(stats.value?.totalSubmitted ?? 0),
    pauseReason: String(runner.value?.pauseReason || ""),
  });
}

let timer: number | null = null;

async function refreshStatus(silent = true) {
  if (!props.clientId) return;
  nowTs.value = Date.now();
  try {
    const res: any = await getDoudianRunnerStatus(props.clientId, {
      profileId: props.profileId,
    });
    const payload = res?.data || res;
    runner.value = payload?.client || null;
    desiredRunning.value = !!payload?.desired?.running;
    statusError.value = payload?.clientError || "";
    enabled.value = runner.value ? !!runner.value.running : desiredRunning.value;

    const cfg = runner.value?.config;
    if (!formSyncedFromClient.value && cfg) {
      formSyncedFromClient.value = true;
      if (cfg.mode === "product-scan" || cfg.mode === "clue-batch") form.value.mode = cfg.mode;
      if (typeof cfg.keyword === "string") form.value.productKeyword = cfg.keyword;
      if (Array.isArray(cfg.categoryKeywords) && cfg.categoryKeywords.length) {
        form.value.keywordText = cfg.categoryKeywords.join(", ");
      }
      if (typeof cfg.maxCluesPerCategory === "number") form.value.maxCluesPerCategory = cfg.maxCluesPerCategory;
      if (typeof cfg.batchSize === "number") form.value.batchSize = cfg.batchSize;
      if (typeof cfg.maxItemsPerClue === "number") form.value.maxItemsPerClue = cfg.maxItemsPerClue;
      if (typeof cfg.maxCluesPerProduct === "number" && cfg.maxCluesPerProduct >= 1) {
        form.value.maxCluesPerProduct = cfg.maxCluesPerProduct;
      }
      if (typeof cfg.delayMs === "number" && cfg.delayMs >= 1000) form.value.delayMs = cfg.delayMs;
      if (typeof cfg.maxItemsPerRun === "number") form.value.maxItemsPerRun = cfg.maxItemsPerRun;
    }
    emitSummary();
  } catch (err: any) {
    statusError.value = err?.message || "状态获取失败";
    if (!silent) ElMessage.error(statusError.value);
    emitSummary();
  }
}

async function handleToggle(value: boolean) {
  if (!props.clientId) {
    enabled.value = false;
    return;
  }
  toggling.value = true;
  try {
    if (value) {
      const isProductScan = form.value.mode === "product-scan";
      const keywords = form.value.keywordText
        .split(/[,，\s]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      await startDoudianRunner(props.clientId, {
        profileId: props.profileId,
        mode: form.value.mode,
        ...(isProductScan
          ? { keyword: form.value.productKeyword.trim(), pageSize: 20 }
          : {
              categoryKeywords: keywords,
              autoFromStore: keywords.length === 0,
              maxCluesPerCategory: form.value.maxCluesPerCategory,
              batchSize: form.value.batchSize,
              maxItemsPerClue: form.value.maxItemsPerClue,
            }),
        maxCluesPerProduct: form.value.maxCluesPerProduct,
        delayMs: form.value.delayMs,
        maxItemsPerRun: form.value.maxItemsPerRun,
        auditEveryN: 15,
        maxConsecutiveFailures: 10,
        idleWaitMs: 60000,
        aiMode: "smart",
        relaxed: true,
        dryRun: false,
      });
      ElMessage.success("已启动自动关联");
    } else {
      await stopDoudianRunner(props.clientId, { profileId: props.profileId });
      ElMessage.success("已请求停止，将保留当前页码断点");
    }
  } catch (err: any) {
    ElMessage.error(err?.message || "操作失败");
    enabled.value = !value;
  } finally {
    toggling.value = false;
    await refreshStatus();
  }
}

async function handleAudit() {
  if (!props.clientId) return;
  auditing.value = true;
  try {
    await auditDoudianRunner(props.clientId, { profileId: props.profileId, limit: 50 });
    ElMessage.success("已刷新审核进度");
    await refreshStatus();
  } catch (err: any) {
    ElMessage.error(err?.message || "巡检失败");
  } finally {
    auditing.value = false;
  }
}

watch(
  () => props.clientId,
  () => {
    runner.value = null;
    formSyncedFromClient.value = false;
    refreshStatus();
  },
);

onMounted(() => {
  refreshStatus();
  timer = window.setInterval(() => refreshStatus(), 5000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
  timer = null;
});
</script>

<style scoped lang="scss">
.dd-auto {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  overflow: hidden;

  &.is-running {
    border-color: var(--el-color-success-light-5);
    background: var(--el-color-success-light-9);
  }

  &.is-stale {
    border-color: var(--el-color-warning-light-5);
    background: var(--el-color-warning-light-9);
  }
}

.dd-auto__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 12px;
}

.dd-auto__left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 0;
}

.dd-auto__right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.dd-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 8px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 600;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--el-border-color-darker);
  }

  &.is-running {
    background: var(--el-bg-color);
    color: var(--el-color-success-dark-2);
    border: 1px solid var(--el-color-success-light-5);

    .dd-pill__dot {
      background: var(--el-color-success);
      animation: dd-dot-pulse 1.8s ease-in-out infinite;
    }
  }

  &.is-stale {
    background: var(--el-bg-color);
    color: var(--el-color-warning-dark-2);
    border: 1px solid var(--el-color-warning-light-5);

    .dd-pill__dot {
      background: var(--el-color-warning);
    }
  }

  &.is-error {
    color: var(--el-color-danger);

    .dd-pill__dot {
      background: var(--el-color-danger);
    }
  }
}

@keyframes dd-dot-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

.dd-metric {
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;

  b {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}

.dd-sep {
  color: var(--el-text-color-placeholder);
}

.dd-note {
  color: var(--el-color-warning-dark-2);
}

.dd-err {
  color: var(--el-color-danger);
}

.dd-text-btn {
  height: 26px;
  padding: 0 7px;
  font-size: 12px;
  margin-left: 0 !important;
}

.dd-main-btn {
  height: 26px;
  border-radius: 6px;
  font-size: 12px;
  margin-left: 4px !important;
}

.dd-progress-track {
  height: 2px;
  width: 100%;
  background: var(--el-border-color-extra-light);
}

.dd-progress-bar {
  height: 100%;
  background: var(--el-border-color-darker);
  transition: width 0.3s ease;

  &.is-running {
    background: var(--el-color-success);
  }

  &.is-stale {
    background: var(--el-color-warning);
  }
}

.dd-log-panel {
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  max-height: 200px;
  overflow-y: auto;
  padding: 6px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dd-log-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11px;
  line-height: 1.45;
  user-select: text;
}

.dd-log-row__time {
  color: var(--el-text-color-placeholder);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  flex-shrink: 0;
}

.dd-log-row__msg {
  flex: 1;
  min-width: 0;
  color: var(--el-text-color-regular);
  word-break: break-all;

  &.is-warn {
    color: var(--el-color-warning-dark-2);
  }
  &.is-error {
    color: var(--el-color-danger);
  }
}

.dd-auto__form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dd-auto__form-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--el-text-color-regular);

  :deep(.el-input-number) {
    width: 110px;
  }
}
</style>
