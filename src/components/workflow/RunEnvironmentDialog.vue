<script setup lang="ts">
import { ref, watch } from "vue";
import { Refresh } from "@element-plus/icons-vue";
import request from "@/config/axios";
import { getWorkflowServerNodesApi, type WorkflowServerNode } from "@/api/workflow";

export interface RuntimeDeviceSelection {
  targetServerNode: string;
  targetConnectionId: string;
}

interface ClientDeviceOption {
  clientId: string;
  label: string;
  subLabel: string;
  isOnline: boolean;
}

const props = defineProps<{
  modelValue: boolean;
  workflowName?: string;
  submitting?: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "confirm", payload: RuntimeDeviceSelection): void;
}>();

const loading = ref(false);
const serverNodes = ref<WorkflowServerNode[]>([]);
const clientDevices = ref<ClientDeviceOption[]>([]);
const selectedServerNode = ref("");
const selectedConnectionId = ref("");

const loadDevices = async () => {
  loading.value = true;
  try {
    const [nodesRes, clientsRes]: any[] = await Promise.allSettled([
      getWorkflowServerNodesApi(),
      request.get({ url: "/external/toolkit/clients" }),
    ]);

    if (nodesRes.status === "fulfilled") {
      const raw = nodesRes.value;
      serverNodes.value = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
    } else {
      serverNodes.value = [];
    }

    if (clientsRes.status === "fulfilled") {
      const raw = clientsRes.value;
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
      clientDevices.value = list
        .map((c: any) => {
          const id = String(c?.clientId || c?.id || "").trim();
          const name =
            c?.alias ||
            c?.displayName ||
            c?.machine?.hostname ||
            c?.machine?.code ||
            id ||
            "未知客户端";
          const host = c?.machine?.hostname && c.machine.hostname !== name ? c.machine.hostname : "";
          return {
            clientId: id,
            label: String(name),
            subLabel: host || id,
            isOnline: c?.isOnline !== false,
          };
        })
        .filter((item: ClientDeviceOption) => Boolean(item.clientId))
        .sort((a: ClientDeviceOption, b: ClientDeviceOption) => Number(b.isOnline) - Number(a.isOnline));
    } else {
      clientDevices.value = [];
    }
  } finally {
    loading.value = false;
  }
};

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      selectedServerNode.value = "";
      selectedConnectionId.value = "";
      void loadDevices();
    }
  },
);

const handleClose = () => {
  emit("update:modelValue", false);
};

const handleConfirm = () => {
  emit("confirm", {
    targetServerNode: selectedServerNode.value.trim(),
    targetConnectionId: selectedConnectionId.value.trim(),
  });
};
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="选择执行环境与设备"
    width="460px"
    align-center
    destroy-on-close
    @update:model-value="(val) => emit('update:modelValue', val)"
  >
    <div v-loading="loading" class="run-env">
      <div class="run-env__header">
        <span class="run-env__wf-name" :title="workflowName">{{ workflowName || "当前工作流" }}</span>
        <el-button link size="small" :icon="Refresh" :loading="loading" @click="loadDevices">
          刷新设备
        </el-button>
      </div>

      <el-form label-position="top" size="default" class="run-env__form">
        <el-form-item label="服务端执行节点（工作流调度 / AI 审核）">
          <el-select
            v-model="selectedServerNode"
            placeholder="自动（跟随全局路由策略）"
            style="width: 100%"
            clearable
          >
            <el-option label="自动（跟随全局路由策略）" value="" />
            <el-option
              v-for="node in serverNodes"
              :key="node.nodeId"
              :label="`${node.nodeId}${node.isCurrent ? ' · 当前' : ''}${node.auditEnabled ? ' · 审核开启' : ''}`"
              :value="node.nodeId"
              :disabled="!node.online"
            >
              <div class="run-env__option">
                <span class="run-env__option-main">
                  <span :class="['run-env__dot', node.online ? 'run-env__dot--on' : 'run-env__dot--off']" />
                  <span class="run-env__mono">{{ node.nodeId }}</span>
                </span>
                <span class="run-env__tags">
                  <span v-if="node.isCurrent" class="run-env__tag">当前</span>
                  <span v-if="node.auditEnabled" class="run-env__tag run-env__tag--green">审核</span>
                </span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>

        <el-form-item label="客户端执行设备（桌面采集 / 浏览器 MCP）">
          <el-select
            v-model="selectedConnectionId"
            placeholder="自动（任一在线客户端）"
            style="width: 100%"
            clearable
          >
            <el-option label="自动（任一在线客户端）" value="" />
            <el-option
              v-for="client in clientDevices"
              :key="client.clientId"
              :label="`${client.label}${client.isOnline ? ' (在线)' : ' (离线)'}`"
              :value="client.clientId"
              :disabled="!client.isOnline"
            >
              <div class="run-env__option">
                <span class="run-env__option-main">
                  <span :class="['run-env__dot', client.isOnline ? 'run-env__dot--on' : 'run-env__dot--off']" />
                  <span>{{ client.label }}</span>
                </span>
                <span class="run-env__sub">{{ client.isOnline ? "在线" : "离线" }}</span>
              </div>
            </el-option>
          </el-select>
          <div v-if="!loading && clientDevices.filter((c) => c.isOnline).length === 0" class="run-env__hint">
            当前暂无在线的桌面客户端；若工作流不含客户端节点可直接执行。
          </div>
        </el-form-item>
      </el-form>

      <p class="run-env__note">仅对本次执行生效，不会覆盖画布中已保存的节点配置。</p>
    </div>

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleConfirm">立即执行</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.run-env {
  display: flex;
  flex-direction: column;
  gap: 10px;

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 7px;
  }

  &__wf-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__form {
    margin-top: 2px;

    :deep(.el-form-item) {
      margin-bottom: 14px;
    }

    :deep(.el-form-item__label) {
      font-size: 12px;
      font-weight: 500;
      color: var(--el-text-color-secondary);
      padding-bottom: 4px;
    }
  }

  &__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
  }

  &__option-main {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  &__mono {
    font-family: var(--el-font-family-mono, monospace);
    font-size: 12.5px;
  }

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;

    &--on {
      background: #10b981;
    }

    &--off {
      background: #9ca3af;
    }
  }

  &__tags {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  &__tag {
    padding: 0 5px;
    font-size: 10.5px;
    line-height: 18px;
    border-radius: 4px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color);

    &--green {
      color: #059669;
      background: rgba(16, 185, 129, 0.12);
    }
  }

  &__sub {
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }

  &__hint {
    margin-top: 4px;
    font-size: 11.5px;
    color: var(--el-text-color-secondary);
  }

  &__note {
    margin: 0;
    font-size: 11.5px;
    color: var(--el-text-color-placeholder);
  }
}
</style>
