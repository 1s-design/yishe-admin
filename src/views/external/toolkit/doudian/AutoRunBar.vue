<template>
  <div
    class="dd-auto"
    :class="{
      'is-running': isRunning && !isStale,
      'is-stale': isStale,
    }"
  >
    <div class="dd-auto__bar">
      <!-- 左侧：极简状态胶囊 + 核心指标（点击可静默展开/收起日志） -->
      <div
        class="dd-auto__left"
        :class="{ 'is-clickable': recentLogs.length > 0 }"
        :title="recentLogs.length ? (logsExpanded ? '点击收起日志' : '点击查看运行日志') : undefined"
        @click="recentLogs.length && (logsExpanded = !logsExpanded)"
      >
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

      <!-- 右侧：仅保留唯一一个全自动开关 -->
      <div class="dd-auto__right">
        <span class="dd-switch-label">自动关联</span>
        <el-switch
          :model-value="enabled"
          :loading="toggling"
          :disabled="!props.clientId || toggling"
          style="--el-switch-on-color: var(--el-color-success)"
          @change="(val) => handleToggle(Boolean(val))"
        />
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

    <!-- 多环境并行总览条：同客户端存在多个运行/挂起环境时自动展示，点击可一键切换查看 -->
    <div v-if="showParallelBar" class="dd-parallel">
      <span class="dd-parallel__label">
        {{ runningRunnerCount > 1 ? `并行运行 ${runningRunnerCount} 个环境` : `运行中 ${runningRunnerCount}/${activeRunners.length} 个环境` }}
      </span>
      <div class="dd-parallel__list">
        <button
          v-for="item in activeRunners"
          :key="item.profileId"
          type="button"
          class="dd-parallel__chip"
          :class="{
            'is-running': item.running,
            'is-current': isCurrentProfile(item.profileId),
          }"
          :title="`点击切换查看环境：${getProfileLabel(item.profileId)}（${item.profileId}）`"
          @click="emit('select-profile', item.profileId)"
        >
          <span class="dd-parallel__dot" />
          <span class="dd-parallel__name">{{ getProfileLabel(item.profileId) }}</span>
          <span class="dd-parallel__meta">
            第{{ item.currentPage }}页 · 提交{{ item.totalSubmitted }}
            <template v-if="shortPassRate(item.passRate)"> · 过审{{ shortPassRate(item.passRate) }}</template>
          </span>
        </button>
      </div>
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
import { ElMessage, ElSwitch } from "element-plus";
import {
  getDoudianRunnerStatus,
  startDoudianRunner,
  stopDoudianRunner,
} from "@/api/external/toolkit";

export interface DoudianActiveRunnerItem {
  profileId: string;
  running: boolean;
  desiredRunning: boolean;
  mode: string;
  currentPage: number;
  totalProducts: number;
  totalSubmitted: number;
  processedInCurrentRun: number;
  passRate?: string;
}

export interface DoudianRunnerSummary {
  running: boolean;
  stale: boolean;
  currentPage: number;
  totalPages: number;
  totalSubmitted: number;
  pauseReason: string;
  activeRunnerCount?: number;
}

const props = defineProps<{
  clientId: string;
  profileId?: string;
  profileNameMap?: Record<string, string>;
}>();

const emit = defineEmits<{
  (e: "status-change", summary: DoudianRunnerSummary): void;
  (e: "runner-data", data: any): void;
  (e: "select-profile", profileId: string): void;
}>();

const enabled = ref(false);
const toggling = ref(false);
const runner = ref<any>(null);
const desiredRunning = ref(false);
const statusError = ref("");
const logsExpanded = ref(false);
const nowTs = ref(Date.now());

const isRunning = computed(() => !!runner.value?.running);
const activeRunners = computed<DoudianActiveRunnerItem[]>(() =>
  Array.isArray(runner.value?.activeRunners) ? runner.value.activeRunners : [],
);
const runningRunnerCount = computed(() => activeRunners.value.filter((r) => r.running).length);
const showParallelBar = computed(
  () =>
    activeRunners.value.length > 1 ||
    (activeRunners.value.length === 1 && !isCurrentProfile(activeRunners.value[0].profileId)),
);
function isCurrentProfile(pid: string): boolean {
  const cur = String(props.profileId || runner.value?.config?.profileId || "").trim();
  return !!cur && cur === String(pid || "").trim();
}
function getProfileLabel(pid: string): string {
  const key = String(pid || "").trim();
  return props.profileNameMap?.[key] || key;
}
function shortPassRate(raw?: string): string {
  if (!raw) return "";
  const m = String(raw).match(/^(\d+%)/);
  return m ? m[1] : "";
}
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

const isStopping = computed(() => isRunning.value && !!runner.value?.stopRequested);

const pillClass = computed(() => {
  if (isStopping.value) return "is-idle";
  if (isStale.value) return "is-stale";
  if (isRunning.value) return "is-running";
  if (statusError.value) return "is-error";
  return "is-idle";
});

const stateText = computed(() => {
  if (!props.clientId) return "未选客户端";
  if (isStopping.value) return "正在停止";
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
  const activeCount = runningRunnerCount.value || (isRunning.value ? 1 : 0);
  emit("status-change", {
    running: isRunning.value,
    stale: isStale.value,
    currentPage: currentPage.value,
    totalPages: totalPages.value,
    totalSubmitted: Number(stats.value?.totalSubmitted ?? 0),
    pauseReason: String(runner.value?.pauseReason || ""),
    activeRunnerCount: activeCount,
  });
  emit("runner-data", runner.value);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("yishe:doudian-runtime", {
        detail: { runningCount: activeCount },
      }),
    );
  }
}

let timer: number | null = null;
let isFetching = false;

function scheduleNextPoll() {
  if (timer) window.clearTimeout(timer);
  timer = null;
  // 页面切后台时完全停止轮询（0 服务端请求 / 0 流量），切回时由 visibilitychange 立刻刷新
  if (typeof document !== "undefined" && document.hidden) return;
  const active = isRunning.value || runningRunnerCount.value > 0;
  // 正在收尾停止时 2.5s 快速确认落定；正常运行时 15s；停止/空闲时 60s
  const delay = isStopping.value ? 2_500 : active ? 15_000 : 60_000;
  timer = window.setTimeout(() => {
    refreshStatus(true);
  }, delay);
}

async function refreshStatus(silent = true) {
  if (!props.clientId || isFetching) return;
  isFetching = true;
  nowTs.value = Date.now();
  try {
    const res: any = await getDoudianRunnerStatus(props.clientId, {
      profileId: props.profileId,
    });
    const payload = res?.data || res;
    runner.value = payload?.client || null;
    desiredRunning.value = !!payload?.desired?.running;
    statusError.value = payload?.clientError || "";
    // stopRequested 期间客户端正在收尾，开关必须保持关闭态，绝不回弹变绿
    if (!toggling.value) {
      enabled.value = runner.value
        ? !!runner.value.running && !runner.value.stopRequested
        : desiredRunning.value;
    }
    emitSummary();
  } catch (err: any) {
    statusError.value = err?.message || "状态获取失败";
    if (!silent) ElMessage.error(statusError.value);
    emitSummary();
  } finally {
    isFetching = false;
    scheduleNextPoll();
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    if (timer) window.clearTimeout(timer);
    timer = null;
  } else {
    refreshStatus(true);
  }
}

async function handleToggle(value: boolean) {
  if (!props.clientId) {
    enabled.value = false;
    return;
  }
  // 乐观更新：点击瞬间立刻切换开关视觉态，不等网络往返
  const prevEnabled = enabled.value;
  enabled.value = value;
  toggling.value = true;
  if (!value && runner.value) {
    runner.value = { ...runner.value, stopRequested: true, desiredRunning: false };
    emitSummary();
  }
  try {
    if (value) {
      await startDoudianRunner(props.clientId, {
        profileId: props.profileId,
        mode: "product-scan",
        keyword: "",
        pageSize: 20,
        maxCluesPerProduct: 5,
        delayMs: 1200,
        maxItemsPerRun: 0,
        auditEveryN: 15,
        maxConsecutiveFailures: 10,
        idleWaitMs: 60000,
        aiMode: "smart",
        relaxed: true,
        dryRun: false,
      });
      ElMessage.success("已开启自动关联");
    } else {
      await stopDoudianRunner(props.clientId, { profileId: props.profileId });
      ElMessage.success("已关闭自动关联");
    }
  } catch (err: any) {
    ElMessage.error(err?.message || "操作失败");
    enabled.value = prevEnabled;
  } finally {
    toggling.value = false;
    await refreshStatus();
  }
}

watch(
  [() => props.clientId, () => props.profileId],
  () => {
    runner.value = null;
    refreshStatus();
  },
);

onMounted(() => {
  refreshStatus();
  document.addEventListener("visibilitychange", handleVisibilityChange);
});

onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  if (timer) window.clearTimeout(timer);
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

  &.is-clickable {
    cursor: pointer;
  }
}

.dd-auto__right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.dd-switch-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-regular);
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

.dd-parallel {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 12px 8px;
  border-top: 1px solid var(--el-border-color-extra-light);
  background: transparent;

  &__label {
    font-size: 11px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }

  &__list {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 9px;
    border-radius: 99px;
    border: 1px solid transparent;
    background: transparent;
    font-size: 11px;
    color: var(--el-text-color-secondary);
    opacity: 0.78;
    cursor: pointer;
    transition: all 0.15s ease;

    &:hover {
      opacity: 1;
      background: var(--el-fill-color-light);
      color: var(--el-text-color-primary);
    }

    &.is-current {
      opacity: 1;
      background: var(--el-bg-color);
      border-color: var(--el-border-color);
      color: var(--el-text-color-primary);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }

    &.is-current.is-running {
      border-color: var(--el-color-success-light-3);
    }

    &.is-running .dd-parallel__dot {
      background: var(--el-color-success);
      animation: dd-dot-pulse 1.8s ease-in-out infinite;
    }
  }

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--el-border-color-darker);
    flex-shrink: 0;
  }

  &__name {
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__meta {
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }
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
