<template>
  <div class="dd-assoc">
    <!-- 唯一主控：单开关自动关联 + 多环境并行切换 -->
    <DoudianAutoRunBar
      :client-id="props.clientId"
      :profile-id="props.profileId"
      :profile-name-map="props.profileNameMap"
      @status-change="(s) => emit('runner-status-change', s)"
      @runner-data="(d) => (runnerData = d)"
      @select-profile="(pid) => emit('select-profile', pid)"
    />

    <!-- 极简运行实况（只读展示，无需手动操作） -->
    <div v-if="runnerData" class="dd-board">
      <!-- 左侧：实时动态 -->
      <section class="dd-card dd-card--logs">
        <div class="dd-card__head">
          <span class="dd-card__title">实时动态</span>
          <span class="dd-card__sub">自动优先最新上架 · 高搜索/高增速商机</span>
        </div>
        <div v-if="recentLogs.length" class="dd-logs">
          <div v-for="(log, idx) in recentLogs" :key="`${log.at}-${idx}`" class="dd-log-item">
            <span class="dd-log-item__time">{{ formatShortTime(log.at) }}</span>
            <span class="dd-log-item__msg" :class="`is-${log.level || 'info'}`">{{ log.message }}</span>
          </div>
        </div>
        <div v-else class="dd-empty">打开右上角「自动关联」开关后将自动运行</div>
      </section>

      <!-- 右侧：已关联商机过审概览 -->
      <section class="dd-card dd-card--clues">
        <div class="dd-card__head">
          <span class="dd-card__title">热门商机表现</span>
          <span v-if="auditPassRate" class="dd-card__sub">累计过审 {{ auditPassRate }}</span>
        </div>
        <div v-if="topClues.length" class="dd-clues">
          <div v-for="c in topClues" :key="c.clueId" class="dd-clue-row">
            <span class="dd-clue-row__name" :title="c.clueName">{{ c.clueName }}</span>
            <span class="dd-clue-row__meta">
              提交 {{ c.submitted }} · <b class="dd-clue-row__rate">{{ shortRate(c.passRate) }}</b>
            </span>
          </div>
        </div>
        <div v-else class="dd-empty">暂无商机审核数据，运行后将自动汇总</div>
      </section>
    </div>

    <div v-else class="dd-placeholder">
      打开上方「自动关联」开关即可后台全自动运行，无需任何手动配置。
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import DoudianAutoRunBar, { type DoudianRunnerSummary } from "./AutoRunBar.vue";

const props = defineProps<{
  clientId: string;
  profileId?: string;
  profileNameMap?: Record<string, string>;
}>();

const emit = defineEmits<{
  (e: "runner-status-change", summary: DoudianRunnerSummary): void;
  (e: "select-profile", profileId: string): void;
}>();

const runnerData = ref<any>(null);

const recentLogs = computed<Array<{ at?: string; level?: string; message?: string }>>(() =>
  Array.isArray(runnerData.value?.recentLogs) ? runnerData.value.recentLogs.slice(0, 20) : [],
);

const auditPassRate = computed(() => String(runnerData.value?.auditSummary?.passRate || ""));

const topClues = computed<
  Array<{ clueId: number; clueName: string; submitted: number; passRate?: string }>
>(() => {
  const list = runnerData.value?.auditSummary?.byClue;
  return Array.isArray(list) ? list.slice(0, 12) : [];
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

function shortRate(raw?: string): string {
  if (!raw) return "待审";
  const m = String(raw).match(/^(\d+%)/);
  return m ? m[1] : String(raw);
}
</script>

<style scoped lang="scss">
.dd-assoc {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.dd-board {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(260px, 1fr);
  gap: 12px;
  align-items: start;
}

@media (max-width: 960px) {
  .dd-board {
    grid-template-columns: 1fr;
  }
}

.dd-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  overflow: hidden;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 12px;
    border-bottom: 1px solid var(--el-border-color-extra-light);
  }

  &__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__sub {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }
}

.dd-logs {
  max-height: 420px;
  overflow-y: auto;
  padding: 6px 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dd-log-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
  line-height: 1.5;

  &__time {
    flex-shrink: 0;
    color: var(--el-text-color-placeholder);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  &__msg {
    color: var(--el-text-color-regular);
    word-break: break-word;

    &.is-warn {
      color: var(--el-color-warning-dark-2);
    }

    &.is-error {
      color: var(--el-color-danger);
    }
  }
}

.dd-clues {
  max-height: 420px;
  overflow-y: auto;
  padding: 4px 12px 8px;
  display: flex;
  flex-direction: column;
}

.dd-clue-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 0;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-extra-light);

  &:last-child {
    border-bottom: none;
  }

  &__name {
    color: var(--el-text-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    flex-shrink: 0;
    color: var(--el-text-color-secondary);
    font-variant-numeric: tabular-nums;
  }

  &__rate {
    font-weight: 600;
    color: var(--el-color-success-dark-2);
  }
}

.dd-empty,
.dd-placeholder {
  padding: 28px 16px;
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dd-placeholder {
  border: 1px dashed var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
}
</style>
