<template>
  <ContentWrap :plain="true" class="doudian-page">
    <!-- 顶部极简一体化控制栏 -->
    <div class="dd-topbar">
      <div class="dd-topbar__left">
        <div class="dd-brand">
          <span class="dd-brand__title">抖店运营工具</span>
          <span class="dd-brand__sep">/</span>
          <div class="dd-segment" role="tablist">
            <button
              type="button"
              class="dd-segment__btn"
              :class="{ 'is-active': mainTab === 'chapter' }"
              @click="mainTab = 'chapter'"
            >
              商机采集
            </button>
            <button
              type="button"
              class="dd-segment__btn"
              :class="{ 'is-active': mainTab === 'associate' }"
              @click="mainTab = 'associate'"
            >
              商机关联
            </button>
            <button
              type="button"
              class="dd-segment__btn"
              :class="{ 'is-active': mainTab === 'session' }"
              @click="mainTab = 'session'"
            >
              会话管理
            </button>
          </div>
        </div>
      </div>

      <div class="dd-topbar__right">
        <div class="dd-env-item">
          <span class="dd-status-dot" :class="clientStatusClass" :title="clientStatusTitle" />
          <span class="dd-env-label">客户端</span>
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
        </div>

        <div class="dd-env-item">
          <span class="dd-env-label">环境</span>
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
        </div>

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

    <!-- 主内容区 -->
    <div class="dd-body">
      <template v-if="mainTab === 'chapter' || mainTab === 'associate'">
        <div v-if="!selectedClientId" class="dd-empty-env">
          <div class="dd-empty-env__title">请先在右上角选择客户端与浏览器环境</div>
          <div class="dd-empty-env__desc">选择在线的 yishe-client 节点后即可开始抖店商机采集与关联</div>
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
  </ContentWrap>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import { ElButton, ElOption, ElSelect } from "element-plus";
import {
  normalizeBrowserAutomationProfilesPayload,
  useBrowserAutomationExecutionContext,
} from "@/services/browserAutomationExecutionContext";
import PlatformSessionToolkitPage from "../shared/PlatformSessionToolkitPage.vue";
import ChapterPanel from "./ChapterPanel.vue";
import AssociatePanel from "./AssociatePanel.vue";

defineOptions({ name: "ToolkitDoudianPage" });

const mainTab = ref<"chapter" | "associate" | "session">("chapter");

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
  if (!value) return;
  setProfilesPayload(
    normalizeBrowserAutomationProfilesPayload(
      selectedClient.value?.runtime?.details as Record<string, any>,
    ),
  );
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

onMounted(async () => {
  await refreshClients();
});
</script>

<style scoped lang="scss">
.doudian-page {
  display: flex;
  flex-direction: column;
}

.dd-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.dd-topbar__left,
.dd-topbar__right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.dd-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dd-brand__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  letter-spacing: -0.01em;
}

.dd-brand__sep {
  color: var(--el-border-color-dark);
  font-size: 12px;
}

.dd-segment {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  gap: 2px;
}

.dd-segment__btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  height: 24px;
  padding: 0 10px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    border-color: var(--el-border-color-light);
  }
}

.dd-env-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dd-env-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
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
    width: 170px;
  }

  &--profile {
    width: 196px;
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
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 56px 20px;
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  background: var(--el-fill-color-blank);
}

.dd-empty-env__title {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.dd-empty-env__desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
