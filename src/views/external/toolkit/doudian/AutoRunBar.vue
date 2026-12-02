<template>
  <div class="dd-auto">
    <el-switch
      v-model="enabled"
      :loading="toggling"
      :disabled="!props.clientId || toggling"
      inline-prompt
      active-text="自动"
      inactive-text="关闭"
      @change="handleToggle"
    />

    <div class="dd-auto__info">
      <span class="dd-dot" :class="dotClass" />
      <span class="dd-auto__state">{{ stateText }}</span>

      <template v-if="runner?.running">
        <span class="dd-auto__sep">·</span>
        <span v-if="isProductScanMode">{{ productScanProgress }}</span>
        <span v-else>商机 {{ clueProgress }}</span>
        <span class="dd-auto__sep">·</span>
        <span>本轮 {{ runner?.cursor?.processedInCurrentRun ?? 0 }} 件</span>
        <span class="dd-auto__sep">·</span>
        <span>AI {{ stats.aiCallsUsed ?? 0 }}（省 {{ stats.aiCallsSaved ?? 0 }}）</span>
        <template v-if="audit?.runDecided">
          <span class="dd-auto__sep">·</span>
          <span>本轮过审 {{ audit.runPassRate }}</span>
        </template>
        <template v-if="audit?.passRate">
          <span class="dd-auto__sep">·</span>
          <span>累计 {{ audit.passRate }}</span>
        </template>
        <span v-if="runner?.stopRequested" class="dd-auto__note">收尾中</span>
      </template>
      <span v-else-if="runner?.pauseReason" class="dd-auto__note">{{ runner.pauseReason }}</span>
      <span v-if="audit?.brakeTriggered" class="dd-auto__note">
        通过率偏低（{{ audit.runPassRate }}），继续跑
      </span>
    </div>

    <div class="dd-auto__actions">
      <el-popover placement="bottom-end" :width="300" trigger="click">
        <template #reference>
          <el-button size="small" text :disabled="!props.clientId">参数</el-button>
        </template>
        <div class="dd-auto__form">
          <div class="dd-auto__form-row">
            <span>运行模式</span>
            <el-select v-model="form.mode" size="small" style="width: 150px">
              <el-option label="从商品出发（推荐）" value="product-scan" />
              <el-option label="按商机批量" value="clue-batch" />
            </el-select>
          </div>
          <template v-if="form.mode === 'clue-batch'">
            <div class="dd-auto__form-row">
              <span>卖点词（留空=自动提炼）</span>
              <el-input
                v-model="form.keywordText"
                size="small"
                placeholder="中国龙, 国风, 水墨"
                style="width: 150px"
              />
            </div>
            <div class="dd-auto__form-row">
              <span>每卖点词取商机数</span>
              <el-input-number v-model="form.maxCluesPerCategory" size="small" :min="2" :max="50" />
            </div>
            <div class="dd-auto__form-row">
              <span>每次多选件数</span>
              <el-input-number v-model="form.batchSize" size="small" :min="1" :max="20" />
            </div>
            <div class="dd-auto__form-row">
              <span>每商机配额（0=不限）</span>
              <el-input-number v-model="form.maxItemsPerClue" size="small" :min="0" :max="2000" :step="20" />
            </div>
          </template>
          <template v-else>
            <div class="dd-auto__form-row">
              <span>商品筛选词（留空=全店）</span>
              <el-input
                v-model="form.productKeyword"
                size="small"
                placeholder="留空扫全店"
                style="width: 150px"
              />
            </div>
          </template>
          <div class="dd-auto__form-row">
            <span>单商品最多挂商机</span>
            <el-input-number v-model="form.maxCluesPerProduct" size="small" :min="1" :max="10" />
          </div>
          <div class="dd-auto__form-row">
            <span>间隔（毫秒）</span>
            <el-input-number v-model="form.delayMs" size="small" :min="1000" :max="30000" :step="500" />
          </div>
          <div class="dd-auto__form-row">
            <span>单轮上限（0=不限）</span>
            <el-input-number v-model="form.maxItemsPerRun" size="small" :min="0" :max="5000" />
          </div>
          <div class="dd-auto__form-tip">
            从商品出发模式按全店在售商品逐页推进，提取印花主题词精准匹配同品类商机，原标题核心词前置、商机词后置，默认每品只挂 1 个商机保护标题。参数在下次开启时生效，关闭保留断点。
          </div>
        </div>
      </el-popover>

      <el-button size="small" text :loading="auditing" :disabled="!props.clientId" @click="handleAudit">
        立即巡检
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import {
  auditDoudianRunner,
  getDoudianRunnerStatus,
  startDoudianRunner,
  stopDoudianRunner,
} from "@/api/external/toolkit";

const props = defineProps<{
  clientId: string;
  profileId?: string;
}>();

const enabled = ref(false);
const toggling = ref(false);
const auditing = ref(false);
const runner = ref<any>(null);
const desiredRunning = ref(false);
const statusError = ref("");
const formSyncedFromClient = ref(false);
const nowTs = ref(Date.now());

const form = ref({
  mode: "product-scan" as "product-scan" | "clue-batch",
  productKeyword: "",
  keywordText: "电竞, 国风, 水墨, 新中式, 二次元, 动漫",
  maxCluesPerCategory: 20,
  batchSize: 10,
  maxItemsPerClue: 200,
  maxCluesPerProduct: 5,
  delayMs: 1000,
  maxItemsPerRun: 0,
});

const stats = computed(() => runner.value?.stats || {});
const audit = computed(() => runner.value?.auditSummary || null);
const isProductScanMode = computed(() => runner.value?.config?.mode === "product-scan");

const productScanProgress = computed(() => {
  const cursor = runner.value?.cursor;
  const page = cursor?.currentPage ?? 1;
  const total = cursor?.totalProducts || 0;
  const scanned = stats.value?.totalScanned ?? 0;
  return total > 0 ? `第 ${page} 页（累计扫 ${scanned}/${total}）` : `第 ${page} 页`;
});

const staleMinutes = computed(() => {
  if (!runner.value?.running) return 0;
  const lastAt = runner.value?.recentLogs?.[0]?.at || runner.value?.startedAt;
  if (!lastAt) return 0;
  const diffMs = nowTs.value - new Date(lastAt).getTime();
  return diffMs > 0 ? Math.floor(diffMs / 60_000) : 0;
});

const isStale = computed(() => !!runner.value?.running && staleMinutes.value >= 3);

const clueProgress = computed(() => {
  const cursor = runner.value?.cursor;
  const queue = runner.value?.config?.clueQueue;
  const total =
    runner.value?.clueQueueTotal ??
    (Array.isArray(queue) && queue.length ? queue.length : "-");
  return `${(cursor?.clueIndex ?? 0) + 1}/${total}`;
});

const dotClass = computed(() => {
  if (isStale.value) return "is-stopping";
  if (runner.value?.running) return "is-running";
  if (runner.value?.stopRequested) return "is-stopping";
  if (statusError.value) return "is-error";
  return "is-idle";
});

const stateText = computed(() => {
  if (!props.clientId) return "请先选择客户端";
  if (isStale.value) return `疑似卡顿（${staleMinutes.value} 分钟无响应）`;
  if (runner.value?.running) return "运行中";
  if (statusError.value) return "状态获取失败";
  return "已停止";
});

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
    // 客户端可达时以客户端真实运行态为准，避免异常停机后开关仍显示开启
    enabled.value = runner.value ? !!runner.value.running : desiredRunning.value;
    // 首次拉到客户端配置时回显到表单，避免界面重开覆盖当前正在跑的稳态参数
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
  } catch (err: any) {
    statusError.value = err?.message || "状态获取失败";
    if (!silent) ElMessage.error(statusError.value);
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
          ? {
              keyword: form.value.productKeyword.trim(),
              pageSize: 20,
            }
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
        auditEveryN: 20,
        maxConsecutiveFailures: 12,
        idleWaitMs: 60000,
        aiMode: "smart",
        relaxed: true,
        dryRun: false,
      });
      ElMessage.success("已开启自动关联，客户端开始持续运行");
    } else {
      await stopDoudianRunner(props.clientId, { profileId: props.profileId });
      ElMessage.success("已请求停止，客户端会在当前批次收尾后停下并保留断点");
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
    ElMessage.success("已重新巡检审核进度");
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
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 0 0 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.dd-auto__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dd-auto__state {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.dd-auto__sep {
  color: var(--el-text-color-placeholder);
}

.dd-auto__note {
  color: var(--el-color-warning);
}

.dd-auto__actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.dd-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--el-border-color-darker);

  &.is-running {
    background: var(--el-color-success);
  }
  &.is-stopping {
    background: var(--el-color-warning);
  }
  &.is-error {
    background: var(--el-color-danger);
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

.dd-auto__form-tip {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}
</style>
