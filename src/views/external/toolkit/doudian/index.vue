<template>
  <ContentWrap :plain="true" class="doudian-page">
    <div class="dd-shell">
      <!-- 左侧极简菜单（支持任意任务扩展的统一运行态 Loading 指示） -->
      <aside class="dd-sidebar" aria-label="抖店运营导航">
        <div class="dd-sidebar__head">抖店运营</div>
        <nav class="dd-nav" role="tablist" aria-orientation="vertical">
          <button
            v-for="item in navItems"
            :key="item.key"
            type="button"
            class="dd-nav__item"
            :class="{
              'is-active': mainTab === item.key,
              'is-running': taskRunningMap[item.key]?.running,
            }"
            @click="mainTab = item.key"
          >
            <span class="dd-nav__label">{{ item.label }}</span>
            <span
              v-if="taskRunningMap[item.key]?.running"
              class="dd-nav__live"
              :class="{ 'is-stale': taskRunningMap[item.key]?.stale }"
              :title="taskRunningMap[item.key]?.stale ? '任务可能卡顿' : '后台任务运行中'"
            >
              <span
                v-if="!taskRunningMap[item.key]?.stale"
                class="dd-nav__spinner"
                aria-hidden="true"
              />
              <span v-else class="dd-nav__live-dot" />
              <span v-if="taskRunningMap[item.key]?.stale">卡顿</span>
              <span v-else-if="(taskRunningMap[item.key]?.count || 0) > 1">×{{ taskRunningMap[item.key]?.count }}</span>
            </span>
          </button>
        </nav>
      </aside>

      <!-- 右侧主工作区 -->
      <main class="dd-main">
        <div class="dd-topbar">
          <div class="dd-topbar__title">{{ currentTabTitle }}</div>
          <div class="dd-topbar__right">
            <span class="dd-status-dot" :class="clientStatusClass" :title="clientStatusTitle" />
            <el-select
              v-model="selectedClientId"
              size="small"
              filterable
              clearable
              placeholder="选择客户端"
              :loading="loading"
              class="dd-select dd-select--client"
            >
              <el-option
                v-for="item in clientOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              >
                <div class="dd-option">
                  <span class="dd-option__name">{{ item.label }}</span>
                  <span class="dd-option__meta">{{ item.meta || item.hint }}</span>
                </div>
              </el-option>
            </el-select>

            <el-select
              v-model="selectedProfileValue"
              size="small"
              filterable
              clearable
              placeholder="选择浏览器环境"
              :disabled="!selectedClientId"
              :loading="loading"
              class="dd-select dd-select--profile"
            >
              <el-option
                v-for="item in profileOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              >
                <div class="dd-option">
                  <span class="dd-option__name">{{ item.label }}</span>
                  <span class="dd-option__meta">{{ item.meta }}</span>
                </div>
              </el-option>
            </el-select>

            <el-button
              size="small"
              class="dd-refresh-btn"
              :loading="loading"
              :icon="Refresh"
              title="刷新客户端与环境"
              @click="refreshClients"
            />
          </div>
        </div>

        <div class="dd-body">
          <template v-if="mainTab === 'chapter' || mainTab === 'associate'">
            <div v-if="!selectedClientId" class="dd-empty-env">
              请先在右上角选择在线客户端与浏览器环境
            </div>
            <ChapterPanel
              v-else-if="mainTab === 'chapter'"
              :client-id="selectedClientId"
              :profile-id="activeProfileId"
            />
            <AssociatePanel
              v-else
              :client-id="selectedClientId"
              :profile-id="activeProfileId"
              :profile-name-map="profileNameMap"
              @runner-status-change="handleRunnerStatusChange"
              @select-profile="handleSelectProfile"
            />
          </template>

          <PlatformSessionToolkitPage
            v-else
            embedded
            :external-client-id="selectedClientId"
            :external-profile-id="activeProfileId"
            platform-key="doudian"
            platform-label="抖店"
            session-tool-key="doudian-session-acquire"
            check-login-tool-key="doudian-check-login"
            open-workspace-tool-key="doudian-open-workspace"
            empty-description="当前环境暂无抖店会话。"
          />
        </div>
      </main>
    </div>
  </ContentWrap>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import { ElButton, ElOption, ElSelect } from "element-plus";
import { getDoudianRunnerStatus } from "@/api/external/toolkit";
import {
  normalizeBrowserAutomationProfilesPayload,
  useBrowserAutomationExecutionContext,
} from "@/services/browserAutomationExecutionContext";
import PlatformSessionToolkitPage from "../shared/PlatformSessionToolkitPage.vue";
import ChapterPanel from "./ChapterPanel.vue";
import AssociatePanel from "./AssociatePanel.vue";
import type { DoudianRunnerSummary } from "./AutoRunBar.vue";

defineOptions({ name: "ToolkitDoudianPage" });

const mainTab = ref<"chapter" | "associate" | "session">("associate");

type DoudianTaskRunBadge = { running: boolean; count?: number; stale?: boolean };

const navItems: Array<{ key: DoudianMainTab; label: string }> = [
  { key: "chapter", label: "商机采集" },
  { key: "associate", label: "商机关联" },
  { key: "session", label: "会话管理" },
];

const currentTabTitle = computed(() => {
  return navItems.find((i) => i.key === mainTab.value)?.label || "商机关联";
});

const runnerSummary = reactive<DoudianRunnerSummary>({
  running: false,
  stale: false,
  currentPage: 0,
  totalPages: 0,
  totalSubmitted: 0,
  pauseReason: "",
});

const {
  loading,
  refreshClients,
  clients,
  clientOptions,
  profileOptions,
  selectedClientId,
  selectedClient,
  selectedProfileValue,
  effectiveProfileId,
  selectedProfile,
  activeProfile,
  setProfilesPayload,
  resetProfiles,
} = useBrowserAutomationExecutionContext();

const activeProfileId = computed(() =>
  String(
    effectiveProfileId.value ||
      selectedProfile.value?.id ||
      activeProfile.value?.id ||
      "",
  ).trim(),
);

const clientStatusClass = computed(() => {
  if (!selectedClient.value) return "is-idle";
  if (selectedClient.value.isOnline === false) return "is-offline";
  const runtime = selectedClient.value.runtime;
  if (runtime?.available || runtime?.connected) return "is-online";
  return "is-warn";
});

const clientStatusTitle = computed(() => {
  if (!selectedClient.value) return "未选择客户端";
  if (selectedClient.value.isOnline === false) return "客户端离线";
  const runtime = selectedClient.value.runtime;
  if (runtime?.available || runtime?.connected) return "客户端在线就绪";
  return runtime?.message || "浏览器服务未就绪";
});

const profileNameMap = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  for (const opt of profileOptions.value || []) {
    const pid = String((opt as any).profileId || opt.value || "").trim();
    if (pid) map[pid] = String(opt.label || pid).trim();
  }
  return map;
});

function handleSelectProfile(profileId: string) {
  const target = String(profileId || "").trim();
  if (!target) return;
  const matched = (profileOptions.value || []).find(
    (opt) => String((opt as any).profileId || opt.value || "").trim() === target,
  );
  selectedProfileValue.value = matched ? String(matched.value) : target;
}

// 统一任务运行态注册表：未来新增任何抖店后台任务，只需在这里接入即可自动在左侧菜单展示 loading 动效
const extraTaskStates = reactive<Partial<Record<DoudianMainTab, DoudianTaskRunBadge>>>({});

const taskRunningMap = computed<Record<DoudianMainTab, DoudianTaskRunBadge>>(() => {
  const assocCount = Number(runnerSummary.activeRunnerCount || (runnerSummary.running ? 1 : 0));
  return {
    chapter: extraTaskStates.chapter || { running: false },
    associate: {
      running: runnerSummary.running || assocCount > 0,
      count: assocCount,
      stale: runnerSummary.stale,
    },
    session: extraTaskStates.session || { running: false },
  };
});

const anyTaskRunning = computed(() =>
  Object.values(taskRunningMap.value).some((item) => item?.running),
);

function handleRunnerStatusChange(summary: DoudianRunnerSummary) {
  Object.assign(runnerSummary, summary);
}

let bgPollTimer: number | null = null;
let bgPolling = false;

async function pollRunnerInBackground() {
  if (
    bgPolling ||
    !selectedClientId.value ||
    mainTab.value === "associate" ||
    (typeof document !== "undefined" && document.hidden)
  ) {
    return;
  }
  bgPolling = true;
  try {
    const res: any = await getDoudianRunnerStatus(selectedClientId.value, {
      profileId: activeProfileId.value || undefined,
    });
    const payload = res?.data || res;
    const client = payload?.client || null;
    const activeList = Array.isArray(client?.activeRunners) ? client.activeRunners : [];
    const activeCount = activeList.filter((r: any) => !!r?.running).length;
    const running = !!client?.running || activeCount > 0;
    const lastAt = client?.recentLogs?.[0]?.at || client?.startedAt;
    const diffMin = lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / 60_000) : 0;
    const pageSize = Math.max(1, Number(client?.config?.pageSize ?? 20));
    const totalProducts = Number(client?.cursor?.totalProducts ?? 0);
    runnerSummary.running = running;
    runnerSummary.activeRunnerCount = activeCount || (client?.running ? 1 : 0);
    runnerSummary.stale = !!client?.running && diffMin >= 5;
    runnerSummary.currentPage = Number(client?.cursor?.currentPage ?? 0);
    runnerSummary.totalPages = totalProducts > 0 ? Math.ceil(totalProducts / pageSize) : 0;
    runnerSummary.totalSubmitted = Number(client?.stats?.totalSubmitted ?? 0);
    runnerSummary.pauseReason = String(client?.pauseReason || "");
  } catch {
    // 忽略后台探活异常
  } finally {
    bgPolling = false;
  }
}

watch(
  () => selectedClient.value?.runtime?.details,
  (details) => {
    setProfilesPayload(normalizeBrowserAutomationProfilesPayload(details as Record<string, any>));
  },
  { immediate: true, deep: true },
);

watch(selectedClientId, (value, prev) => {
  if (value === prev) return;
  resetProfiles();
  selectedProfileValue.value = "";
  runnerSummary.running = false;
  runnerSummary.stale = false;
  if (!value) return;
  setProfilesPayload(
    normalizeBrowserAutomationProfilesPayload(
      selectedClient.value?.runtime?.details as Record<string, any>,
    ),
  );
  pollRunnerInBackground();
});

watch(
  [clients, loading],
  ([list, isLoading]) => {
    if (isLoading || selectedClientId.value || !list.length) return;
    const online = list.find(
      (c) => c.isOnline !== false && (c.runtime?.available || c.runtime?.connected),
    );
    const fallback = online || list.find((c) => c.isOnline !== false) || list[0];
    if (fallback?.clientId) {
      selectedClientId.value = fallback.clientId;
    }
  },
  { immediate: true },
);

watch(
  [selectedClientId, profileOptions],
  ([clientId, options]) => {
    if (!String(clientId || "").trim() || String(selectedProfileValue.value || "").trim()) return;
    const activeOpt = (options || []).find((item) => item.isActiveOption) || (options || [])[0];
    if (activeOpt?.value) {
      selectedProfileValue.value = String(activeOpt.value).trim();
    }
  },
  { immediate: true, deep: true },
);

const startBgPoll = () => {
  if (!bgPollTimer) {
    bgPollTimer = window.setInterval(pollRunnerInBackground, 30_000);
  }
};

const stopBgPoll = () => {
  if (bgPollTimer) {
    window.clearInterval(bgPollTimer);
    bgPollTimer = null;
  }
};

onMounted(async () => {
  await refreshClients();
  pollRunnerInBackground();
  startBgPoll();
});

onActivated(() => {
  startBgPoll();
});

onDeactivated(() => {
  stopBgPoll();
});

onBeforeUnmount(() => {
  stopBgPoll();
});
</script>

<style scoped lang="scss">
.doudian-page {
  display: flex;
  flex-direction: column;
}

.dd-shell {
  display: flex;
  align-items: stretch;
  gap: 16px;
  min-height: calc(100vh - 140px);
}

.dd-sidebar {
  width: 172px;
  flex-shrink: 0;
  padding-right: 12px;
  border-right: 1px solid var(--el-border-color-lighter);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dd-sidebar__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  padding: 4px 8px;
  letter-spacing: 0.02em;
}

.dd-sidebar__busy {
  display: inline-flex;
  align-items: center;
}

.dd-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dd-nav__item {
  appearance: none;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 500;
  height: 32px;
  padding: 0 10px;
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  text-align: left;
  transition: background-color 0.12s ease, color 0.12s ease;

  &:hover {
    background: var(--el-fill-color-light);
    color: var(--el-text-color-primary);
  }

  &.is-active {
    background: var(--el-fill-color);
    color: var(--el-text-color-primary);
    font-weight: 600;
  }
}

.dd-nav__label {
  white-space: nowrap;
}

.dd-nav__live {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--el-color-success-dark-2);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;

  &.is-stale {
    color: var(--el-color-warning-dark-2);
  }
}

.dd-nav__spinner {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.8px solid var(--el-color-success-light-5);
  border-top-color: var(--el-color-success);
  animation: dd-spin 0.85s linear infinite;
  flex-shrink: 0;

  &--sm {
    width: 11px;
    height: 11px;
    border-width: 1.5px;
  }
}

.dd-nav__live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-warning);
}

@keyframes dd-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes dd-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

.dd-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.dd-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.dd-topbar__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.dd-topbar__right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dd-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;

  &.is-online {
    background: var(--el-color-success);
  }
  &.is-warn {
    background: var(--el-color-warning);
  }
  &.is-offline {
    background: var(--el-color-danger);
  }
  &.is-idle {
    background: var(--el-border-color-darker);
  }
}

.dd-select {
  :deep(.el-select__wrapper) {
    min-height: 28px;
    border-radius: 6px;
    box-shadow: 0 0 0 1px var(--el-border-color) inset;
  }

  &--client {
    width: 160px;
  }

  &--profile {
    width: 176px;
  }
}

.dd-refresh-btn {
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 6px;
}

.dd-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dd-option__name {
  font-size: 12px;
  color: var(--el-text-color-primary);
}

.dd-option__meta {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.dd-body {
  padding-top: 12px;
}

.dd-empty-env {
  padding: 48px 16px;
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
}
</style>
