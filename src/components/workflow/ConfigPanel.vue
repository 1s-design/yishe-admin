<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import { Pointer, Plus, FullScreen, QuestionFilled, Refresh } from "@element-plus/icons-vue";
import type { Node } from "@vue-flow/core";
import AdvancedCronDialog from "./AdvancedCronDialog.vue";
import VariableSelector from "./VariableSelector.vue";
import EntityPickerDialog, { type EntityPickerItem } from "./EntityPickerDialog.vue";
import {
  NODE_MANIFEST_REGISTRY,
  type NodeManifest,
  type NodeIOSchemaField,
} from "@/views/workflow/editor/config/node-manifest";
import { getMessagePushList, type MessagePushConfig } from "@/api/messagePush";
import request from "@/config/axios";
import { getPublishConfigPageApi } from "@/api/product/publishConfig";
import { listCollectSources, type CollectSourceItem } from "@/api/external/collect-source";
import { useWorkflowNodeManifest } from "@/composables/useWorkflowNodeManifest";
import { getWorkflowVariableKey } from "@/views/workflow/editor/config/workflowVariableKey";

const props = defineProps<{
  node: Node | null;
  workflowId?: string;
  allNodes?: Node[];
  allEdges?: any[];
  selectedEdge?: any | null;
}>();

const emit = defineEmits<{
  (e: "update", node: Node): void;
  (e: "delete", nodeId: string): void;
  (e: "updateEdge", edge: any): void;
}>();

const form = ref({ label: "", variableKey: "", config: {} as any });
const advancedCronVisible = ref(false);
const edgeCondition = ref("");

// 通用多选列表弹窗（供 multi_select 字段使用）
const entityPickerVisible = ref(false);
const activePickerField = ref<NodeIOSchemaField | null>(null);
const { byType, load: loadServerManifest } = useWorkflowNodeManifest();
loadServerManifest(true);

// 变量选择器（支持普通字段与条件分支规则行）
const variableSelectorVisible = ref(false);
const activeFieldForVariable = ref("");
const activeConditionTarget = ref<{ index: number; key: "field" | "value" } | null>(null);

// 条件分支操作符定义（与后端 conditionExecutor 严格对齐）
const CONDITION_OPERATORS = [
  { value: "==", label: "等于 (==)", shortLabel: "等于" },
  { value: "!=", label: "不等于 (!=)", shortLabel: "不等于" },
  { value: ">", label: "大于 (>)", shortLabel: "大于" },
  { value: ">=", label: "大于等于 (>=)", shortLabel: "大于等于" },
  { value: "<", label: "小于 (<)", shortLabel: "小于" },
  { value: "<=", label: "小于等于 (<=)", shortLabel: "小于等于" },
  { value: "contains", label: "包含文本 (contains)", shortLabel: "包含" },
  { value: "empty", label: "为空 (empty)", shortLabel: "为空" },
  { value: "not_empty", label: "不为空 (not_empty)", shortLabel: "不为空" },
];

const CONDITION_BRANCH_COLORS = ["#22c55e", "#f59e0b", "#3b82f6", "#a855f7", "#ec4899"];

const isUnaryConditionOperator = (op?: string) => op === "empty" || op === "not_empty";

const normalizeConditionsArray = (raw: any): any[] => {
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => ({
      label: item?.label ?? `条件${idx + 1}`,
      handleId: item?.handleId || `condition-${idx}`,
      field: item?.field ?? "",
      operator: item?.operator || "==",
      value: item?.value ?? "",
      color: item?.color || CONDITION_BRANCH_COLORS[idx % CONDITION_BRANCH_COLORS.length],
    }));
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return normalizeConditionsArray(parsed);
    } catch {
      // 历史误操作导致的非法字符串，保持空数组避免继续污染
    }
  }
  return [];
};

const formatConditionPreview = (cond: any) => {
  const fieldText = String(cond?.field || "").trim() || "未设置判断字段";
  const opItem = CONDITION_OPERATORS.find((item) => item.value === cond?.operator);
  const opText = opItem?.shortLabel || cond?.operator || "等于";
  const branchText = String(cond?.label || "").trim() || "匹配分支";
  if (isUnaryConditionOperator(cond?.operator)) {
    return `当 ${fieldText} ${opText} → 走「${branchText}」`;
  }
  const valText = cond?.value === undefined || cond?.value === "" ? "空" : String(cond.value);
  return `当 ${fieldText} ${opText} ${valText} → 走「${branchText}」`;
};

const addConditionItem = () => {
  if (!Array.isArray(form.value.config.conditions)) {
    form.value.config.conditions = [];
  }
  const idx = form.value.config.conditions.length;
  form.value.config.conditions.push({
    label: `条件${idx + 1}`,
    handleId: `condition-${idx}`,
    field: "",
    operator: ">",
    value: "0",
    color: CONDITION_BRANCH_COLORS[idx % CONDITION_BRANCH_COLORS.length],
  });
  handleDataChange();
};

const removeConditionItem = (index: number) => {
  if (!Array.isArray(form.value.config.conditions)) return;
  form.value.config.conditions.splice(index, 1);
  handleDataChange();
};

// 通用 JSON 字段文本缓冲（避免对象/数组直接绑定 el-input 变成 [object Object]）
const jsonFieldDrafts = ref<Record<string, string>>({});
const jsonFieldErrors = ref<Record<string, string>>({});

const getJsonFieldDraft = (fieldName: string) => {
  if (fieldName in jsonFieldDrafts.value) return jsonFieldDrafts.value[fieldName];
  const raw = form.value.config[fieldName];
  if (raw === undefined || raw === null || raw === "") return "";
  if (typeof raw === "string") return raw;
  try {
    return JSON.stringify(raw, null, 2);
  } catch {
    return "";
  }
};

const handleJsonFieldInput = (fieldName: string, text: string) => {
  jsonFieldDrafts.value[fieldName] = text;
  const trimmed = text.trim();
  if (!trimmed) {
    delete jsonFieldErrors.value[fieldName];
    form.value.config[fieldName] = undefined;
    handleDataChange();
    return;
  }
  try {
    form.value.config[fieldName] = JSON.parse(trimmed);
    delete jsonFieldErrors.value[fieldName];
    handleDataChange();
  } catch {
    jsonFieldErrors.value[fieldName] = "JSON 格式未完成或有误，暂未覆盖原配置";
  }
};

// 代码字段不在窄侧栏中直接编辑：使用草稿缓冲，只有点击“保存代码”才写回工作流节点。
const codeEditorVisible = ref(false);
const activeCodeField = ref("");
const codeEditorDraft = ref("");
const codeEditorTextarea = ref<HTMLTextAreaElement | null>(null);

const activeCodeFieldLabel = computed(() =>
  resolvedInputSchema.value.find((field) => field.field === activeCodeField.value)?.label || "代码",
);

const openCodeEditor = async (field: NodeIOSchemaField) => {
  activeCodeField.value = field.field;
  codeEditorDraft.value = String(form.value.config[field.field] ?? "");
  codeEditorVisible.value = true;
  await nextTick();
  codeEditorTextarea.value?.focus();
};

const saveCodeEditor = () => {
  if (!activeCodeField.value) return;
  form.value.config[activeCodeField.value] = codeEditorDraft.value;
  handleDataChange();
  codeEditorVisible.value = false;
};

const insertCodeIndent = (event: KeyboardEvent) => {
  const textarea = event.target as HTMLTextAreaElement;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  codeEditorDraft.value = `${codeEditorDraft.value.slice(0, start)}  ${codeEditorDraft.value.slice(end)}`;
  nextTick(() => {
    textarea.selectionStart = textarea.selectionEnd = start + 2;
  });
};

const openVariableSelector = (fieldName: string) => {
  activeConditionTarget.value = null;
  activeFieldForVariable.value = fieldName;
  variableSelectorVisible.value = true;
};

const openConditionVariableSelector = (index: number, key: "field" | "value") => {
  activeFieldForVariable.value = "";
  activeConditionTarget.value = { index, key };
  variableSelectorVisible.value = true;
};

const handleVariableSelect = (variablePath: string, _label: string) => {
  if (!props.node) return;
  if (activeConditionTarget.value) {
    const { index, key } = activeConditionTarget.value;
    const list = form.value.config.conditions;
    if (Array.isArray(list) && list[index]) {
      const prev = String(list[index][key] ?? "");
      list[index][key] = key === "field" && !prev ? `{{ ${variablePath} }}` : `${prev}{{ ${variablePath} }}`;
      handleDataChange();
    }
    activeConditionTarget.value = null;
    variableSelectorVisible.value = false;
    return;
  }
  const fieldName = activeFieldForVariable.value;
  if (!fieldName) return;
  const currentVal = form.value.config[fieldName] || "";
  form.value.config[fieldName] = currentVal + `{{ ${variablePath} }}`;
  handleDataChange();
  variableSelectorVisible.value = false;
};

// 输出变量点击复制
const copiedField = ref("");
const copyVariable = async (nodeId: string, fieldName: string) => {
  const variableKey = props.node
    ? getWorkflowVariableKey(props.node, props.allNodes || [])
    : nodeId;
  const text = `{{ ${variableKey}.${fieldName} }}`;
  try {
    await navigator.clipboard.writeText(text);
    copiedField.value = fieldName;
    setTimeout(() => {
      copiedField.value = "";
    }, 1500);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    copiedField.value = fieldName;
    setTimeout(() => {
      copiedField.value = "";
    }, 1500);
  }
};

// 监听选中 edge，同步 condition
watch(
  () => props.selectedEdge,
  (edge) => {
    edgeCondition.value = edge?.data?.condition || edge?.condition || "";
  },
  { immediate: true },
);

const handleUpdateEdgeCondition = () => {
  if (!props.selectedEdge) return;
  const edge = { ...props.selectedEdge };
  if (!edge.data) edge.data = {};
  edge.data.condition = edgeCondition.value;
  edge.condition = edgeCondition.value;
  emit("updateEdge", edge);
};

// 发布配置列表（用于 auto_publish_match 节点多选）
const publishConfigOptions = ref<Array<{ label: string; value: string }>>([]);
const publishConfigItems = ref<EntityPickerItem[]>([]);
const publishConfigLoading = ref(false);
const publishConfigLoaded = ref(false);

const loadPublishConfigOptions = async () => {
  publishConfigLoading.value = true;
  try {
    const res: any = await getPublishConfigPageApi({
      pageNo: 1,
      pageSize: 300,
      isActive: true,
    });
    const list: any[] = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.list)
          ? res.list
          : Array.isArray(res?.data?.list)
            ? res.data.list
            : [];
    const activeList = list.filter(
      (item: any) => item?.isActive === true || item?.isActive === 1 || String(item?.isActive) === "true",
    );

    publishConfigItems.value = activeList.map((item: any) => {
      const spec = item?.configData?.imageSpecConfig;
      const title = item.name || `配置 #${item.id}`;
      const metaParts: string[] = [];
      if (spec?.ratioMode === "range" && spec?.aspectRatioMin && spec?.aspectRatioMax) {
        metaParts.push(`${spec.aspectRatioMin}~${spec.aspectRatioMax}`);
      } else if (spec?.ratioMode === "unlimited" || !spec?.aspectRatio) {
        metaParts.push("尺寸不限");
      } else {
        metaParts.push(`${spec.aspectRatio}:1`);
      }
      if (spec?.cutoutMode === "required") metaParts.push("抠图");
      else if (spec?.cutoutMode === "forbidden") metaParts.push("非抠图");
      if (spec?.cropMode === "croppable_only") metaParts.push("仅可裁剪");
      else if (spec?.cropMode === "non_croppable_only") metaParts.push("仅不可裁剪");
      if (Array.isArray(spec?.matchRules) && spec.matchRules.length > 1) {
        metaParts.push(`${spec.matchRules.length}套方案`);
      }

      const meta = metaParts.join(" · ");
      return {
        value: String(item.id),
        title,
        meta,
        searchText: `${title} ${meta} ${item.id}`,
      };
    });

    publishConfigOptions.value = publishConfigItems.value.map((it) => ({
      label: it.title,
      value: it.value,
    }));
    publishConfigLoaded.value = true;

    const currentIds = form.value.config?.publishConfigIds;
    if (Array.isArray(currentIds) && currentIds.length > 0) {
      const titleMap = new Map(publishConfigItems.value.map((it) => [it.value, it.title]));
      const normalizedIds = Array.from(new Set(currentIds.map((id: any) => String(id))));
      const validIds = normalizedIds.filter((id) => titleMap.has(id));
      const validNames = validIds.map((id) => titleMap.get(id)!);
      const rawQuotas =
        form.value.config?.publishConfigQuotas &&
        typeof form.value.config.publishConfigQuotas === "object" &&
        !Array.isArray(form.value.config.publishConfigQuotas)
          ? form.value.config.publishConfigQuotas
          : {};
      const nextQuotas: Record<string, number> = {};
      for (const id of validIds) {
        const q = Number(rawQuotas[id]);
        nextQuotas[id] = Number.isFinite(q) && q >= 1 ? Math.min(50, Math.floor(q)) : 1;
      }

      const prevNames = Array.isArray(form.value.config?.publishConfigNames)
        ? form.value.config.publishConfigNames
        : [];
      const idsChanged =
        validIds.length !== currentIds.length ||
        validIds.some((id, idx) => String(currentIds[idx]) !== id);
      const namesChanged =
        validNames.length !== prevNames.length ||
        validNames.some((name, idx) => prevNames[idx] !== name);
      const quotasChanged =
        Object.keys(rawQuotas).length !== Object.keys(nextQuotas).length ||
        validIds.some((id) => rawQuotas[id] !== nextQuotas[id]);

      if (idsChanged || namesChanged || quotasChanged) {
        form.value.config.publishConfigIds = validIds;
        form.value.config.publishConfigNames = validNames;
        form.value.config.publishConfigQuotas = nextQuotas;
        handleDataChange();
      }
    }
  } catch (e) {
    console.warn("加载发布配置列表失败:", e);
  } finally {
    publishConfigLoading.value = false;
  }
};

// 采集源列表（用于 collect_source_run 节点多选）
const collectSourceOptions = ref<Array<{ label: string; value: string }>>([]);
const collectSourceItems = ref<EntityPickerItem[]>([]);
const collectSourceLoading = ref(false);
const collectSourceLoaded = ref(false);

const DRIVER_MODE_LABELS: Record<string, string> = {
  rule: "规则提取",
  cdp_smart: "CDP智能捞图",
  api_script: "API/脚本",
};

const SOURCE_STATUS_LABELS: Record<string, string> = {
  active: "启用",
  cooldown: "冷却中",
  disabled: "已停用",
};

const loadCollectSourceOptions = async () => {
  collectSourceLoading.value = true;
  try {
    const res: any = await listCollectSources({ onlyAvailable: true });
    const list: CollectSourceItem[] = Array.isArray(res?.list)
      ? res.list
      : Array.isArray(res?.data?.list)
        ? res.data.list
        : Array.isArray(res)
          ? res
          : [];
    const activeList = list.filter((item) => item?.enabled && item?.status !== "disabled");

    collectSourceItems.value = activeList.map((item) => {
      const driverLabel = DRIVER_MODE_LABELS[item.driverMode] || item.driverMode;
      const statusLabel = SOURCE_STATUS_LABELS[item.status] || item.status;
      const queueLen = Array.isArray(item.queue) ? item.queue.length : 0;
      const meta = `${driverLabel} · ${queueLen}项队列 · ${statusLabel}`;
      return {
        value: String(item.id),
        title: item.name || item.siteKey,
        meta,
        searchText: `${item.name} ${item.siteKey} ${driverLabel} ${statusLabel}`,
      };
    });

    collectSourceOptions.value = collectSourceItems.value.map((it) => ({
      label: it.title,
      value: it.value,
    }));
    collectSourceLoaded.value = true;

    const currentIds = form.value.config?.collectSourceIds;
    if (Array.isArray(currentIds) && currentIds.length > 0) {
      const titleMap = new Map(collectSourceItems.value.map((it) => [it.value, it.title]));
      const normalizedIds = Array.from(new Set(currentIds.map((id: any) => String(id))));
      const validIds = normalizedIds.filter((id) => titleMap.has(id));
      const validNames = validIds.map((id) => titleMap.get(id)!);
      const prevNames = Array.isArray(form.value.config?.collectSourceNames)
        ? form.value.config.collectSourceNames
        : [];
      const idsChanged =
        validIds.length !== currentIds.length ||
        validIds.some((id, idx) => String(currentIds[idx]) !== id);
      const namesChanged =
        validNames.length !== prevNames.length ||
        validNames.some((name, idx) => prevNames[idx] !== name);
      if (idsChanged || namesChanged) {
        form.value.config.collectSourceIds = validIds;
        form.value.config.collectSourceNames = validNames;
        handleDataChange();
      }
    }
  } catch (e) {
    console.warn("加载采集源列表失败:", e);
  } finally {
    collectSourceLoading.value = false;
  }
};

const openEntityPicker = (field: NodeIOSchemaField) => {
  activePickerField.value = field;
  if (field.field === "publishConfigIds") {
    loadPublishConfigOptions();
  } else if (field.field === "collectSourceIds") {
    loadCollectSourceOptions();
  }
  entityPickerVisible.value = true;
};

const activePickerItems = computed<EntityPickerItem[]>(() => {
  const field = activePickerField.value;
  if (!field) return [];
  if (field.field === "publishConfigIds") return publishConfigItems.value;
  if (field.field === "collectSourceIds") return collectSourceItems.value;
  return (field.options || []).map((opt) => ({
    value: String(opt.value),
    title: opt.label,
  }));
});

const activePickerSelectedValues = computed<string[]>(() => {
  const fieldName = activePickerField.value?.field;
  if (!fieldName) return [];
  const raw = form.value.config?.[fieldName];
  return Array.isArray(raw) ? raw.map((v: any) => String(v)) : [];
});

const activePickerQuantities = computed<Record<string, number>>(() => {
  if (activePickerField.value?.field !== "publishConfigIds") return {};
  const raw = form.value.config?.publishConfigQuotas;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
});

const handleEntityPickerConfirm = (values: string[], quantities?: Record<string, number>) => {
  const fieldName = activePickerField.value?.field;
  if (!fieldName) return;
  if (fieldName === "publishConfigIds") {
    const titleMap = new Map(publishConfigItems.value.map((it) => [it.value, it.title]));
    const deduped = Array.from(new Set(values.map(String)));
    const validValues = publishConfigLoaded.value ? deduped.filter((v) => titleMap.has(v)) : deduped;
    form.value.config[fieldName] = validValues;
    form.value.config.publishConfigNames = validValues.map((v) => titleMap.get(v) || `#${v}`);
    const nextQuotas: Record<string, number> = {};
    for (const v of validValues) {
      const q = Number(quantities?.[v]);
      nextQuotas[v] = Number.isFinite(q) && q >= 1 ? Math.min(50, Math.floor(q)) : 1;
    }
    form.value.config.publishConfigQuotas = nextQuotas;
  } else if (fieldName === "collectSourceIds") {
    const titleMap = new Map(collectSourceItems.value.map((it) => [it.value, it.title]));
    const deduped = Array.from(new Set(values.map(String)));
    const validValues = collectSourceLoaded.value ? deduped.filter((v) => titleMap.has(v)) : deduped;
    form.value.config[fieldName] = validValues;
    form.value.config.collectSourceNames = validValues.map((v) => titleMap.get(v) || `#${v}`);
  } else {
    form.value.config[fieldName] = values;
  }
  handleDataChange();
};

const getMultiSelectSummary = (field: NodeIOSchemaField) => {
  const raw = form.value.config?.[field.field];
  const values: string[] = Array.isArray(raw) ? raw.map((v: any) => String(v)) : [];
  if (!values.length) {
    if (field.field === "publishConfigIds") return "全部启用配置（各 1 张）";
    if (field.field === "collectSourceIds") return "全部启用且未冷却的采集源";
    return field.placeholder || "点击选择";
  }
  if (field.field === "publishConfigIds") {
    const titleMap = new Map(publishConfigItems.value.map((it) => [it.value, it.title]));
    const savedNames: string[] = Array.isArray(form.value.config?.publishConfigNames)
      ? form.value.config.publishConfigNames
      : [];
    const quotas: Record<string, any> = form.value.config?.publishConfigQuotas || {};
    const effectiveValues = publishConfigLoaded.value
      ? Array.from(new Set(values)).filter((val) => titleMap.has(val))
      : values;
    if (!effectiveValues.length) {
      return "全部启用配置（各 1 张）";
    }
    let totalCount = 0;
    const formatted = effectiveValues.map((val, idx) => {
      const name = titleMap.get(val) || savedNames[idx] || `#${val}`;
      const q = Number(quotas[val]);
      const qty = Number.isFinite(q) && q >= 1 ? Math.floor(q) : 1;
      totalCount += qty;
      return `${name}×${qty}`;
    });
    return formatted.length === 1
      ? formatted[0]
      : `已选 ${formatted.length} 项 · 共 ${totalCount} 张：${formatted.join("、")}`;
  }
  if (field.field === "collectSourceIds") {
    const titleMap = new Map(collectSourceItems.value.map((it) => [it.value, it.title]));
    const savedNames: string[] = Array.isArray(form.value.config?.collectSourceNames)
      ? form.value.config.collectSourceNames
      : [];
    const effectiveValues = collectSourceLoaded.value
      ? Array.from(new Set(values)).filter((val) => titleMap.has(val))
      : values;
    if (!effectiveValues.length) {
      return "全部启用且未冷却的采集源";
    }
    const names = effectiveValues.map((val, idx) => titleMap.get(val) || savedNames[idx] || `#${val}`);
    return names.length === 1 ? names[0] : `已选 ${names.length} 个采集源：${names.join("、")}`;
  }
  const optMap = new Map((field.options || []).map((o) => [String(o.value), o.label]));
  const names = values.map((val) => optMap.get(val) || val);
  return names.length === 1 ? names[0] : `已选 ${names.length} 项：${names.join("、")}`;
};

// 在线客户端列表（用于 targetConnectionId 下拉选择）
const clientOptions = ref<Array<{ label: string; value: string }>>([]);
const loadClientOptions = async () => {
  try {
    const res: any = await request.get({ url: "/external/toolkit/clients" });
    const clients = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    clientOptions.value = clients.map((c: any) => {
      const name =
        c.alias ||
        c.displayName ||
        c.machine?.hostname ||
        c.machine?.code ||
        c.clientId ||
        '未知设备';
      return {
        label: `${name}${c.isOnline ? ' (在线)' : ' (离线)'}`,
        value: c.clientId,
      };
    });
  } catch {
    clientOptions.value = [];
  }
};

// 在线服务端执行节点列表（用于 targetServerNode 下拉选择）
const serverNodeOptions = ref<Array<{ label: string; value: string }>>([]);
const loadServerNodeOptions = async () => {
  try {
    const res: any = await request.get({ url: "/workflow/server-nodes" });
    const nodes = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    serverNodeOptions.value = nodes.map((n: any) => {
      const roleTag = n.auditEnabled ? " · 审核节点" : "";
      const selfTag = n.isCurrent ? " · 当前" : "";
      return {
        label: `${n.nodeId} (${n.online ? "在线" : "离线"}${roleTag}${selfTag})`,
        value: n.nodeId,
      };
    });
  } catch {
    serverNodeOptions.value = [];
  }
};

// 消息推送渠道列表（动态从 API 加载）
const messagePushChannels = ref<MessagePushConfig[]>([]);
const messagePushLoading = ref(false);

const isNotifyNode = computed(() => {
  if (!props.node) return false;
  const t = props.node.type;
  return t === "message_push" || t === "message_push_feishu" || t === "message_push_wecom";
});

const loadMessagePushChannels = async () => {
  try {
    messagePushLoading.value = true;
    const res = await getMessagePushList();
    if (res && Array.isArray(res)) {
      messagePushChannels.value = res.filter((item) => item.enabled);
    }
  } catch (err) {
    console.error("加载消息推送渠道失败:", err);
  } finally {
    messagePushLoading.value = false;
  }
};

// 当前节点的 capability 定义
const currentCapability = computed<NodeManifest | null>(() => {
  if (!props.node) return null;
  const type = props.node.data?.capabilityType || props.node.type;
  const local = NODE_MANIFEST_REGISTRY.find((item) => item.type === type);
  const remote = byType.value?.get?.(type);
  if (!remote) return local || null;

  // 深度合并 inputSchema，确保本地定义的精细控件 (select options 等) 始终生效
  const localFields = Array.isArray(local?.inputSchema) ? local.inputSchema : [];
  const remoteFields = Array.isArray(remote.inputSchema) ? remote.inputSchema : [];
  const localMap = new Map(localFields.map((f) => [f.field, f]));
  const mergedInputSchema = localFields.map((lf) => {
    const rf = remoteFields.find((f: any) => f.field === lf.field);
    return rf ? { ...rf, ...lf, type: lf.type || rf.type, options: lf.options || rf.options } : lf;
  });
  // 补充仅服务端存在的字段（热搜类节点统一纯客户端执行，不再展示已废弃的 maxCount / executionMode）
  const isHotsearchType = String(type || "").startsWith("hotsearch_");
  for (const rf of remoteFields) {
    if (isHotsearchType && (rf.field === "maxCount" || rf.field === "executionMode")) continue;
    if (!localMap.has(rf.field)) {
      mergedInputSchema.push(rf);
    }
  }

  return {
    ...local,
    ...remote,
    type,
    inputSchema: mergedInputSchema.length ? mergedInputSchema : (remote.inputSchema || local?.inputSchema),
  } as NodeManifest;
});

// 是否受保护的边界节点（start 不允许删除）
const isProtectedBoundaryNode = computed(() => {
  return props.node?.type === "start";
});

const SERVER_ONLY_NODE_TYPES = new Set([
  "start",
  "end",
  "condition",
  "switch",
  "loop",
  "while_loop",
  "http",
  "code",
  "js_code",
  "ai_call",
  "llm",
  "message_push",
  "message_push_feishu",
  "message_push_wecom",
  "notify_message_send",
  "crawler_material_ai_audit",
  "auto_publish_match",
  "collect_source_run",
  "tts_synthesis",
]);

const SERVER_ROUTABLE_NODE_TYPES = new Set([
  "ai_call",
  "js_code",
  "http",
  "tts_synthesis",
]);

const currentNodeType = computed(() => String(props.node?.data?.capabilityType || props.node?.type || ""));
const isClientExecutedNode = computed(
  () => Boolean(currentNodeType.value) && !SERVER_ONLY_NODE_TYPES.has(currentNodeType.value),
);
const isServerRoutableNode = computed(() => SERVER_ROUTABLE_NODE_TYPES.has(currentNodeType.value));

// 计算动态输入表单 Schema（所有客户端节点自动具备「指定客户端」，服务端执行节点具备「执行节点」）
const resolvedInputSchema = computed<NodeIOSchemaField[]>(() => {
  const cap = currentCapability.value;
  const baseSchema = Array.isArray(cap?.inputSchema) ? [...cap.inputSchema] : [];

  if (
    isClientExecutedNode.value &&
    !baseSchema.some((field) => field.field === "targetConnectionId")
  ) {
    baseSchema.push({
      field: "targetConnectionId",
      type: "select",
      label: "指定客户端",
      description: "指定在哪台客户端设备上执行该节点；留空则自动选择在线设备",
    });
  }

  if (
    isServerRoutableNode.value &&
    !baseSchema.some((field) => field.field === "targetServerNode")
  ) {
    baseSchema.push({
      field: "targetServerNode",
      type: "select",
      label: "执行节点（可选）",
      description: "指定在哪台服务端设备上执行该节点；留空则自动按全局策略路由",
    });
  }

  return baseSchema.map((field) => {
    if (field.field === "publishConfigIds") {
      return {
        ...field,
        type: "multi_select",
        options: publishConfigOptions.value,
      };
    }
    if (field.field === "collectSourceIds") {
      return {
        ...field,
        type: "multi_select",
        options: collectSourceOptions.value,
      };
    }
    if (field.field === "channelId") {
      return {
        ...field,
        options: messagePushChannels.value.map((ch) => ({
          label: `${ch.name} (${ch.platform === "feishu" ? "飞书" : "企业微信"})`,
          value: ch.id,
        })),
      };
    }
    if (field.field === "targetConnectionId") {
      return {
        ...field,
        type: 'select',
        label: '指定客户端',
        options: [
          { label: '自动选择（任一在线客户端）', value: '' },
          ...clientOptions.value,
        ],
      };
    }
    if (field.field === "targetServerNode") {
      return {
        ...field,
        type: 'select',
        label: '执行节点（可选）',
        options: [
          { label: '自动（跟随全局策略）', value: '' },
          ...serverNodeOptions.value,
        ],
      };
    }
    return field;
  });
});

const isStartNode = computed(() => props.node?.type === "start");
const isConditionNode = computed(() => props.node?.type === "condition");

// 开始节点与条件分支节点已有专属可视化配置表单，不能再由通用 Schema 重复渲染。
const shouldRenderSchemaForm = computed(() => !isStartNode.value && !isConditionNode.value);
const shouldShowOutputVariables = computed(
  () => !isStartNode.value && Boolean(currentCapability.value?.outputSchema?.length),
);

watch(
  () => props.node,
  (n) => {
    codeEditorVisible.value = false;
    entityPickerVisible.value = false;
    jsonFieldDrafts.value = {};
    jsonFieldErrors.value = {};
    if (n) {
      form.value.label = n.data?.label || (n.type === "start" ? "开始" : "");
      form.value.variableKey = n.data?.variableKey || getWorkflowVariableKey(n, props.allNodes || []);
      const cfg = { ...(n.data?.config || {}) };
      if (n.type === "condition") {
        cfg.conditions = normalizeConditionsArray(cfg.conditions);
      }
      if (n.type === "start") {
        if (!Array.isArray(cfg.inputParams)) {
          cfg.inputParams = [];
        }
        // 如果 config 中存在直接定义的 key-value（非系统保留字段），自动补充为 inputParams 保证可见且可编辑
        const systemKeys = new Set(["triggerType", "cron", "inputParams", "webhook", "path"]);
        for (const [key, val] of Object.entries(cfg)) {
          if (!systemKeys.has(key) && !cfg.inputParams.some((p: any) => p.key === key)) {
            cfg.inputParams.push({
              key,
              type: typeof val === "number" ? "number" : typeof val === "boolean" ? "boolean" : typeof val === "object" ? "json" : "string",
              defaultValue: typeof val === "object" ? JSON.stringify(val) : String(val ?? ""),
            });
          }
        }
      }
      form.value.config = cfg;
    }
    if (isNotifyNode.value) {
      loadMessagePushChannels();
    }
    // 客户端节点自动加载客户端列表，并确保默认值命中「自动选择」
    const hasClientField =
      isClientExecutedNode.value ||
      resolvedInputSchema.value.some((f) => f.field === 'targetConnectionId');
    if (resolvedInputSchema.value.some((f) => f.field === "publishConfigIds")) {
      if (!Array.isArray(form.value.config.publishConfigIds)) {
        const raw = form.value.config.publishConfigIds;
        form.value.config.publishConfigIds =
          typeof raw === "string" && raw.trim()
            ? raw.split(/[\s,;，；\n\r]+/).filter(Boolean)
            : [];
      }
      loadPublishConfigOptions();
    }
    if (resolvedInputSchema.value.some((f) => f.field === "collectSourceIds")) {
      if (!Array.isArray(form.value.config.collectSourceIds)) {
        const raw = form.value.config.collectSourceIds;
        form.value.config.collectSourceIds =
          typeof raw === "string" && raw.trim()
            ? raw.split(/[\s,;，；\n\r]+/).filter(Boolean)
            : [];
      }
      loadCollectSourceOptions();
    }
    if (hasClientField) {
      if (form.value.config.targetConnectionId === undefined) {
        form.value.config.targetConnectionId = '';
      }
      loadClientOptions();
    }
    // 服务端可路由节点自动加载在线服务端节点列表，并确保默认值命中「自动」
    const hasServerField =
      isServerRoutableNode.value ||
      resolvedInputSchema.value.some((f) => f.field === 'targetServerNode');
    if (hasServerField) {
      if (form.value.config.targetServerNode === undefined) {
        form.value.config.targetServerNode = '';
      }
      if (form.value.config.fallbackOnOffline === undefined) {
        form.value.config.fallbackOnOffline = true;
      }
      loadServerNodeOptions();
    }
  },
  { immediate: true },
);

// 远端 capability 异步加载完成后补拉一次客户端/服务端节点列表，避免竞态导致下拉为空
watch(
  () => currentCapability.value,
  () => {
    if (resolvedInputSchema.value.some((f) => f.field === 'targetConnectionId') && !clientOptions.value.length) {
      loadClientOptions();
    }
    if (resolvedInputSchema.value.some((f) => f.field === 'targetServerNode') && !serverNodeOptions.value.length) {
      loadServerNodeOptions();
    }
  },
);

const onChannelChange = (channelId: any) => {
  const matched = messagePushChannels.value.find((ch) => ch.id === channelId);
  if (matched) {
    form.value.config.channelName = matched.name;
    form.value.config.platform = matched.platform;
  }
  handleDataChange("channelId", matched?.name);
};

const handleDataChange = (fieldName?: string, selectedLabel?: string) => {
  if (!props.node) return;

  const config = { ...form.value.config };
  if (fieldName && selectedLabel !== undefined) {
    const nameKey = fieldName === "channelId" ? "channelName" : `${fieldName}Name`;
    config[nameKey] = config[fieldName] ? selectedLabel : "";
  }

  // 自动根据选中的 channelId 补全渠道名称和平台
  if (config.channelId && messagePushChannels.value?.length) {
    const matched = messagePushChannels.value.find((ch) => ch.id === config.channelId);
    if (matched) {
      config.channelName = matched.name;
      config.platform = matched.platform;
    }
  }

  // 开始节点：确保 inputParams 里的 key 与 defaultValue 同步到 config 根对象上，同时清理已删除的 key
  if (props.node.type === "start" && Array.isArray(config.inputParams)) {
    const systemKeys = new Set(["triggerType", "cron", "inputParams", "webhook", "path"]);
    const paramKeys = new Set(config.inputParams.map((p: any) => p.key).filter(Boolean));
    // 移除已删除的 inputParams 对应的 config 根级 key，避免 watch 自动补回
    for (const key of Object.keys(config)) {
      if (!systemKeys.has(key) && !paramKeys.has(key)) {
        delete config[key];
      }
    }
    // 同步 inputParams 到 config 根对象
    for (const param of config.inputParams) {
      if (param.key) {
        config[param.key] = param.defaultValue ?? config[param.key] ?? "";
      }
    }
  }

  emit("update", {
    ...props.node,
    data: {
      ...props.node.data,
      label: form.value.label,
      variableKey: form.value.variableKey,
      config,
    },
  });
};

const handleDelete = () => {
  if (props.node) emit("delete", props.node.id);
};

const addInputParam = () => {
  if (!form.value.config.inputParams) {
    form.value.config.inputParams = [];
  }
  form.value.config.inputParams.push({ key: "", type: "string" });
  handleDataChange();
};

const removeInputParam = (index: number) => {
  if (Array.isArray(form.value.config.inputParams)) {
    form.value.config.inputParams.splice(index, 1);
    handleDataChange();
  }
};
</script>

<template>
  <div class="config-panel">
    <!-- Edge 条件编辑器 -->
    <template v-if="selectedEdge && !node">
      <div class="config-panel__header">
        <div class="config-panel__title-badge">
          <span class="config-panel__type-name">连线条件</span>
        </div>
      </div>
      <div class="config-panel__body">
        <el-form label-position="top" size="small">
          <el-form-item label="条件表达式">
            <el-input
              v-model="edgeCondition"
              type="textarea"
              :rows="3"
              placeholder="例如：branch === 'sufficient'"
              @input="handleUpdateEdgeCondition"
            />
            <div class="config-panel__field-desc">
              支持运算符：===, !==, &gt;, &lt;, &gt;=, &lt;=, contains
            </div>
          </el-form-item>
          <div class="config-panel__meta-box">
            <div class="config-panel__meta-row">
              <span class="config-panel__meta-label">来源节点:</span>
              <span class="config-panel__meta-val">{{ selectedEdge.source }}</span>
            </div>
            <div class="config-panel__meta-row">
              <span class="config-panel__meta-label">目标节点:</span>
              <span class="config-panel__meta-val">{{ selectedEdge.target }}</span>
            </div>
          </div>
        </el-form>
      </div>
    </template>

    <template v-if="node">
      <div class="config-panel__header">
        <div class="config-panel__title-badge">
          <span
            v-if="currentCapability"
            class="config-panel__dot"
            :style="{ background: currentCapability.color }"
          />
          <span class="config-panel__type-name">
            {{ currentCapability?.name || node.data?.label || node.type }}
          </span>
        </div>
        <el-button
          v-if="!isProtectedBoundaryNode"
          type="danger"
          text
          size="small"
          @click="handleDelete"
        >
          <svg
            class="config-panel__delete-icon"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M4 7h16M10 11v6M14 11v6M5 7l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </el-button>
      </div>

      <div class="config-panel__body">
        <el-form label-position="top" size="small">
          <!-- 基础信息：节点名称支持自由编辑 -->
          <el-form-item label="节点显示名称">
            <el-input v-model="form.label" placeholder="输入节点名称 (例如: 开始)" @input="handleDataChange" />
          </el-form-item>

          <el-form-item label="节点变量标识 (variableKey)">
            <el-input
              v-model="form.variableKey"
              placeholder="下游引用的变量标识 (例如: start, collect_input)"
              @input="handleDataChange"
            />
            <div class="config-panel__field-desc">
              下游节点引用的变量前缀：<code>{{ '{' }}{{ '{' }}{{ form.variableKey || 'node' }}.字段名{{ '}' }}{{ '}' }}</code>
            </div>
          </el-form-item>

          <!-- 1. 开始节点专属配置 -->
          <template v-if="node.type === 'start'">
            <div class="config-panel__section-title config-panel__section-title--first">启动配置</div>
            <el-form-item label="触发类型">
              <el-select
                v-model="form.config.triggerType"
                placeholder="选择类型"
                @change="() => handleDataChange()"
              >
                <el-option label="手动触发 / API" value="manual" />
                <el-option label="定时触发" value="cron" />
                <el-option label="Webhook 触发" value="webhook" />
              </el-select>
            </el-form-item>

            <template v-if="form.config.triggerType === 'cron'">
              <el-button
                size="small"
                type="primary"
                plain
                style="width: 100%; margin-bottom: 12px"
                @click="advancedCronVisible = true"
              >
                设置定时与预设模板
              </el-button>
            </template>

            <div v-if="form.config.triggerType === 'webhook'" class="config-panel__field-desc config-panel__start-note">
              Webhook 地址和启用状态请在顶部“设置”的“Webhook 触发”中配置。
            </div>

            <div class="config-panel__section-title">输入变量列表</div>
            <div class="config-panel__field-desc" style="margin-bottom: 8px">
              下游节点可通过 <code>{{ '{' }}{{ '{' }}{{ form.variableKey || 'start' }}.变量名{{ '}' }}{{ '}' }}</code> 引用此处的输入变量。
            </div>
            <el-form-item label="">
              <div class="wf-param-list" style="display: flex; flex-direction: column; gap: 8px">
                <div
                  v-for="(param, idx) in form.config.inputParams || []"
                  :key="param.key || idx"
                  class="wf-param-card"
                  style="padding: 8px; border: 1px solid var(--el-border-color-lighter); border-radius: 6px; background: var(--el-fill-color-blank); display: flex; flex-direction: column; gap: 6px"
                >
                  <div style="display: flex; align-items: center; gap: 6px">
                    <el-input
                      v-model="param.key"
                      placeholder="变量名 (如 title)"
                      size="small"
                      style="flex: 1"
                      @input="handleDataChange"
                    />
                    <el-select
                      v-model="param.type"
                      size="small"
                      style="width: 90px"
                      @change="() => handleDataChange()"
                    >
                      <el-option label="string" value="string" />
                      <el-option label="number" value="number" />
                      <el-option label="boolean" value="boolean" />
                      <el-option label="json" value="json" />
                    </el-select>
                    <el-button
                      type="danger"
                      text
                      circle
                      size="small"
                      @click="removeInputParam(Number(idx))"
                    >
                      <svg
                        class="config-panel__delete-icon config-panel__delete-icon--sm"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M4 7h16M10 11v6M14 11v6M5 7l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
                          stroke="currentColor"
                          stroke-width="1.75"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </el-button>
                  </div>
                  <div>
                    <el-input
                      v-model="param.defaultValue"
                      :type="param.type === 'json' ? 'textarea' : 'text'"
                      :rows="param.type === 'json' ? 2 : 1"
                      placeholder="默认测试值 / 初始值"
                      size="small"
                      @input="() => { if (param.key) form.config[param.key] = param.defaultValue; handleDataChange(); }"
                    />
                  </div>
                </div>
                <el-button
                  size="small"
                  type="primary"
                  plain
                  style="width: 100%; margin-top: 4px"
                  @click="addInputParam"
                >
                  + 添加输入变量
                </el-button>
              </div>
            </el-form-item>
          </template>

          <!-- 2. HTTP 请求节点专属配置 -->
          <template v-if="node.type === 'http'">
            <el-form-item label="请求 URL">
              <el-input
                v-model="form.config.url"
                placeholder="https://api.example.com/data"
                @input="handleDataChange"
              >
                <template #prefix>
                  <span
                    class="http-method-tag"
                    :class="`http-method--${(form.config.method || 'GET').toLowerCase()}`"
                  >
                    {{ form.config.method || "GET" }}
                  </span>
                </template>
              </el-input>
            </el-form-item>
            <el-form-item label="请求方法">
              <el-select v-model="form.config.method" @change="() => handleDataChange()">
                <el-option label="GET" value="GET" />
                <el-option label="POST" value="POST" />
                <el-option label="PUT" value="PUT" />
                <el-option label="DELETE" value="DELETE" />
              </el-select>
            </el-form-item>
            <el-form-item label="超时时间 (ms)">
              <el-input-number
                v-model="form.config.timeout"
                :min="1000"
                :max="60000"
                :step="1000"
                @change="() => handleDataChange()"
              />
            </el-form-item>
            <el-form-item label="请求头 (JSON)">
              <el-input
                v-model="form.config.headers"
                type="textarea"
                :rows="2"
                placeholder='{"Content-Type": "application/json"}'
                @input="handleDataChange"
              />
            </el-form-item>
            <el-form-item label="请求体 (JSON)">
              <el-input
                v-model="form.config.body"
                type="textarea"
                :rows="2"
                placeholder='{"key": "value"}'
                @input="handleDataChange"
              />
            </el-form-item>
          </template>

          <!-- AI 调用节点统一使用下方能力清单渲染，避免专属表单与 Schema 重复展示 -->
          <!-- 4. 消息推送节点专属配置 -->
          <template
            v-if="node.type === 'message_push_feishu' || node.type === 'message_push_wecom'"
          >
            <el-form-item label="推送渠道" required>
              <el-select v-model="form.config.channelId" @change="onChannelChange">
                <el-option
                  v-for="ch in messagePushChannels"
                  :key="ch.id"
                  :label="`${ch.name} (${ch.platform === 'feishu' ? '飞书' : '企微'})`"
                  :value="ch.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="消息标题">
              <el-input
                v-model="form.config.title"
                placeholder="支持 {{变量引用}}"
                @input="handleDataChange"
              />
            </el-form-item>
            <el-form-item label="消息内容" required>
              <el-input
                v-model="form.config.content"
                type="textarea"
                :rows="4"
                placeholder="支持 {{变量引用}}"
                @input="handleDataChange"
              />
            </el-form-item>
          </template>

          <!-- 5. 热搜采集节点专属配置 -->
          <template v-if="node.type && node.type.startsWith('hotsearch_')">
            <el-form-item label="平台">
              <span
                class="hotsearch-platform-badge"
                :data-platform="form.config.platform || node.type.replace('hotsearch_', '')"
              >
                {{ (form.config.platform || node.type.replace("hotsearch_", "")).toUpperCase() }}
              </span>
            </el-form-item>
          </template>

          <!-- 6. 条件分支节点专属可视化配置 -->
          <template v-if="isConditionNode">
            <div class="config-panel__section-title">分支规则配置</div>
            <div class="config-panel__field-desc" style="margin: 0 0 8px">
              按从上到下顺序判断，命中第一条规则走对应分支；都不满足时自动走默认分支（else）。
            </div>
            <div class="wf-condition-list">
              <div
                v-if="!(form.config.conditions && form.config.conditions.length)"
                class="wf-condition-empty"
              >
                暂无分支条件，当前会默认直接放行。点击下方按钮添加第一条规则。
              </div>
              <div
                v-for="(cond, idx) in form.config.conditions || []"
                :key="cond.handleId || idx"
                class="wf-condition-card"
              >
                <div class="wf-condition-card__header">
                  <span
                    class="wf-condition-card__badge"
                    :style="{ background: cond.color || '#f59e0b' }"
                  />
                  <span class="wf-condition-card__index">分支 {{ Number(idx) + 1 }}</span>
                  <el-input
                    v-model="cond.label"
                    size="small"
                    placeholder="分支名称（如：有待审素材）"
                    class="wf-condition-card__label-input"
                    @input="handleDataChange"
                  />
                  <el-button
                    type="danger"
                    text
                    circle
                    size="small"
                    title="删除该分支"
                    @click="removeConditionItem(Number(idx))"
                  >
                    <svg
                      class="config-panel__delete-icon config-panel__delete-icon--sm"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M4 7h16M10 11v6M14 11v6M5 7l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
                        stroke="currentColor"
                        stroke-width="1.75"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  </el-button>
                </div>

                <div class="wf-condition-card__row">
                  <span class="wf-condition-card__field-label">判断字段</span>
                  <el-input
                    v-model="cond.field"
                    size="small"
                    placeholder="选择或输入 {{ 上游节点.字段 }}"
                    @input="handleDataChange"
                  >
                    <template #suffix>
                      <button
                        type="button"
                        class="config-panel__insert-var-icon"
                        title="选择上游节点变量"
                        @click="openConditionVariableSelector(Number(idx), 'field')"
                      >
                        <el-icon :size="14"><Plus /></el-icon>
                      </button>
                    </template>
                  </el-input>
                </div>

                <div class="wf-condition-card__row">
                  <span class="wf-condition-card__field-label">比较方式</span>
                  <el-select
                    v-model="cond.operator"
                    size="small"
                    style="width: 100%"
                    @change="() => handleDataChange()"
                  >
                    <el-option
                      v-for="op in CONDITION_OPERATORS"
                      :key="op.value"
                      :label="op.label"
                      :value="op.value"
                    />
                  </el-select>
                </div>

                <div
                  v-if="!isUnaryConditionOperator(cond.operator)"
                  class="wf-condition-card__row"
                >
                  <span class="wf-condition-card__field-label">比较值</span>
                  <el-input
                    v-model="cond.value"
                    size="small"
                    placeholder="输入目标值（数字或文本）"
                    @input="handleDataChange"
                  >
                    <template #suffix>
                      <button
                        type="button"
                        class="config-panel__insert-var-icon"
                        title="插入变量"
                        @click="openConditionVariableSelector(Number(idx), 'value')"
                      >
                        <el-icon :size="14"><Plus /></el-icon>
                      </button>
                    </template>
                  </el-input>
                </div>

                <div class="wf-condition-card__preview" :title="formatConditionPreview(cond)">
                  {{ formatConditionPreview(cond) }}
                </div>
              </div>

              <el-button
                size="small"
                type="primary"
                plain
                style="width: 100%"
                @click="addConditionItem"
              >
                + 添加条件分支
              </el-button>
            </div>
          </template>

          <!-- 2. 基于 Schema 动态渲染输入表单 -->
          <template v-if="shouldRenderSchemaForm && resolvedInputSchema.length">
            <div class="config-panel__section-title">节点入参配置</div>
            <div
              v-for="field in resolvedInputSchema"
              :key="field.field"
              class="config-panel__schema-field"
            >
              <el-form-item :label="field.label">
                <template #label>
                  <span style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 4px">
                    <span style="display: inline-flex; align-items: center; gap: 4px">
                      {{ field.label }}
                      <el-tooltip
                        v-if="field.help"
                        placement="top"
                        :content="field.help"
                        raw-content
                      >
                        <el-icon class="config-panel__help-icon"><QuestionFilled /></el-icon>
                      </el-tooltip>
                    </span>
                    <button
                      v-if="field.field === 'targetConnectionId' || field.field === 'targetServerNode'"
                      type="button"
                      class="config-panel__refresh-btn"
                      title="刷新在线设备列表"
                      @click.prevent="field.field === 'targetConnectionId' ? loadClientOptions() : loadServerNodeOptions()"
                    >
                      <el-icon :size="11"><Refresh /></el-icon>
                      <span>刷新</span>
                    </button>
                  </span>
                </template>
                <template v-if="field.type === 'multi_select'">
                  <button
                    type="button"
                    class="config-panel__picker-trigger"
                    :title="getMultiSelectSummary(field)"
                    @click="openEntityPicker(field)"
                  >
                    <span
                      class="config-panel__picker-trigger-text"
                      :class="{ 'is-placeholder': !(Array.isArray(form.config[field.field]) && form.config[field.field].length) }"
                    >
                      {{ getMultiSelectSummary(field) }}
                    </span>
                  </button>
                </template>

                <template v-else-if="field.type === 'select'">
                  <el-select
                    v-model="form.config[field.field]"
                    :placeholder="field.placeholder || '请选择'"
                    style="width: 100%"
                    @change="
                      (val) => {
                        const opt = field.options?.find((o) => String(o.value) === String(val));
                        handleDataChange(field.field, opt?.label);
                      }
                    "
                  >
                    <el-option
                      v-for="opt in field.options || []"
                      :key="opt.value"
                      :label="opt.label"
                      :value="opt.value"
                    />
                  </el-select>
                </template>

                <template v-else-if="field.type === 'code'">
                  <button
                    type="button"
                    class="config-panel__open-code-editor"
                    @click="openCodeEditor(field)"
                  >
                    <span class="config-panel__open-code-editor-title">
                      {{ form.config[field.field] ? "已配置代码" : "点击打开代码编辑器" }}
                    </span>
                    <code class="config-panel__open-code-editor-preview">
                      {{ String(form.config[field.field] || field.placeholder || "").split("\n")[0] || "// 点击开始编写 JavaScript" }}
                    </code>
                    <el-icon class="config-panel__open-code-editor-icon"><FullScreen /></el-icon>
                  </button>
                </template>

                <template v-else-if="field.type === 'textarea'">
                  <div class="config-panel__textarea-wrapper">
                    <el-input
                      v-model="form.config[field.field]"
                      type="textarea"
                      :rows="field.field === 'criteria' ? 6 : 3"
                      :placeholder="field.placeholder || '支持 {{ node_id.variable }}'"
                      @input="handleDataChange"
                    />
                    <button
                      class="config-panel__insert-var-icon--textarea"
                      @click="openVariableSelector(field.field)"
                      title="插入变量"
                    >
                      <el-icon :size="14"><Plus /></el-icon>
                    </button>
                  </div>
                </template>

                <template v-else-if="field.type === 'number'">
                  <el-input-number
                    v-model="form.config[field.field]"
                    size="small"
                    style="width: 100%"
                    @change="() => handleDataChange()"
                  />
                </template>

                <template v-else-if="field.type === 'boolean'">
                  <el-switch
                    v-model="form.config[field.field]"
                    @change="() => handleDataChange()"
                  />
                </template>

                <template v-else-if="field.type === 'json'">
                  <el-input
                    :model-value="getJsonFieldDraft(field.field)"
                    type="textarea"
                    :rows="4"
                    :placeholder="field.placeholder || '请输入合法 JSON'"
                    class="config-panel__json-textarea"
                    @update:model-value="(val) => handleJsonFieldInput(field.field, String(val ?? ''))"
                  />
                  <div v-if="jsonFieldErrors[field.field]" class="config-panel__json-error">
                    {{ jsonFieldErrors[field.field] }}
                  </div>
                </template>

                <template v-else>
                  <el-input
                    v-model="form.config[field.field]"
                    :placeholder="field.placeholder || '输入内容或 {{ 变量 }}'"
                    @input="handleDataChange"
                  >
                    <template #suffix>
                      <button
                        class="config-panel__insert-var-icon"
                        @click="openVariableSelector(field.field)"
                        title="插入变量"
                      >
                        <el-icon :size="14"><Plus /></el-icon>
                      </button>
                    </template>
                  </el-input>
                </template>

                <!-- 字段说明提示 -->
                <div v-if="field.description" class="config-panel__field-desc">
                  {{ field.description }}
                </div>
              </el-form-item>
            </div>
          </template>

          <!-- 3. 输出变量 Schema 预览 -->
          <template v-if="shouldShowOutputVariables">
            <div class="config-panel__section-title">下游可用数据</div>
            <div class="config-panel__output-variables">
              <div
                v-for="out in currentCapability.outputSchema"
                :key="out.field"
                class="config-panel__output-row"
                :title="`复制变量：{{ ${getWorkflowVariableKey(node, allNodes || [])}.${out.field} }}`"
              >
                <span class="config-panel__output-main">
                  <span class="config-panel__output-label">{{ out.label || out.field }}</span>
                  <code class="config-panel__output-path"
                    >{{ getWorkflowVariableKey(node, allNodes || []) }}.{{ out.field }}</code
                  >
                </span>
                <button
                  type="button"
                  class="config-panel__output-copy"
                  @click="copyVariable(node.id, out.field)"
                >
                  {{ copiedField === out.field ? "已复制" : "复制" }}
                </button>
              </div>
            </div>
          </template>

          <!-- 元数据只在可编辑功能节点展示，开始/结束节点无需暴露内部 ID 与坐标。 -->
          <div v-if="!isProtectedBoundaryNode" class="config-panel__meta-box">
            <div class="config-panel__meta-row">
              <span class="config-panel__meta-label">节点 ID:</span>
              <span class="config-panel__meta-val">{{ node.id }}</span>
            </div>
            <div class="config-panel__meta-row">
              <span class="config-panel__meta-label">坐标:</span>
              <span class="config-panel__meta-val"
                >({{ Math.round(node.position.x) }}, {{ Math.round(node.position.y) }})</span
              >
            </div>
          </div>
        </el-form>
      </div>
    </template>

    <template v-else-if="!selectedEdge">
      <div class="config-panel__empty">
        <div class="config-panel__empty-illustration">
          <el-icon class="config-panel__empty-icon"><Pointer /></el-icon>
        </div>
        <div class="config-panel__empty-content">
          <p class="config-panel__empty-title">未选择节点</p>
          <p class="config-panel__empty-desc">点击画布中的节点进行配置</p>
        </div>
      </div>
    </template>

    <EntityPickerDialog
      v-model="entityPickerVisible"
      :title="activePickerField ? `选择${activePickerField.label}` : '选择项目'"
      :selected-values="activePickerSelectedValues"
      :items="activePickerItems"
      :loading="activePickerField?.field === 'publishConfigIds' ? publishConfigLoading : activePickerField?.field === 'collectSourceIds' ? collectSourceLoading : false"
      :show-quantity="activePickerField?.field === 'publishConfigIds'"
      :quantities="activePickerQuantities"
      search-placeholder="搜索..."
      @confirm="handleEntityPickerConfirm"
    />

    <VariableSelector
      v-if="node"
      v-model:visible="variableSelectorVisible"
      :current-node-id="node.id"
      :all-nodes="allNodes || []"
      :all-edges="allEdges || []"
      @select="handleVariableSelect"
    />
    <AdvancedCronDialog v-model="advancedCronVisible" :workflow-id="workflowId || ''" />

    <el-dialog
      v-model="codeEditorVisible"
      :title="`${activeCodeFieldLabel}编辑器`"
      width="min(920px, 92vw)"
      top="5vh"
      append-to-body
      class="workflow-code-dialog"
      :close-on-click-modal="false"
    >
      <div class="workflow-code-dialog__hint">
        使用 Tab 插入两个空格；保存后才会更新当前工作流节点。
      </div>
      <textarea
        ref="codeEditorTextarea"
        v-model="codeEditorDraft"
        class="workflow-code-dialog__textarea"
        :placeholder="'// $params 包含上游节点输出\n// return { ok: true };'"
        spellcheck="false"
        @keydown.tab.prevent="insertCodeIndent"
      ></textarea>
      <template #footer>
        <el-button @click="codeEditorVisible = false">取消</el-button>
        <el-button type="primary" @click="saveCodeEditor">保存代码</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.config-panel {
  display: flex;
  width: 250px;
  height: 100%;
  background: var(--app-content-surface-color, #141518);
  border-left: 1px solid var(--app-content-border-color, rgb(255 255 255 / 8%));
  user-select: none;
  flex-direction: column;
  flex-shrink: 0;
}

.config-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--app-content-border-color, rgb(255 255 255 / 6%));
}

.config-panel__picker-trigger {
  display: flex;
  align-items: center;
  width: 100%;
  height: 24px;
  padding: 0 8px;
  text-align: left;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  cursor: pointer;
  transition: border-color 0.14s ease;

  &:hover {
    border-color: var(--el-color-primary);
  }
}

.config-panel__picker-trigger-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.is-placeholder {
    color: var(--el-text-color-placeholder);
  }
}

.config-panel__title-badge {
  display: flex;
  align-items: center;
  gap: 6px;
}

.config-panel__dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.config-panel__type-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.config-panel__body {
  padding: 12px;
  flex: 1;
  overflow-y: auto;

  :deep(.el-form-item) {
    margin-bottom: 12px;
  }

  :deep(.el-form-item__label) {
    padding-bottom: 2px;
    font-size: 11px;
    font-weight: 500;
    color: var(--el-text-color-secondary);
  }
}

.config-panel__section-title {
  padding-bottom: 4px;
  margin: 14px 0 8px;
  font-size: 11px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  border-bottom: 1px dashed var(--app-content-border-color, rgb(255 255 255 / 10%));
}

.config-panel__section-title--first {
  margin-top: 0;
}

.config-panel__start-note {
  margin: -4px 0 10px;
}

.wf-param-list {
  width: 100%;
}

.wf-param-item {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
}

.config-panel__output-variables {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.config-panel__output-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 18%, var(--app-content-border-color));
  border-radius: 5px;
  background: color-mix(in srgb, var(--el-color-primary) 5%, transparent);
}

.config-panel__output-main {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.config-panel__output-label {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  color: var(--el-text-color-regular);
  font-size: 10px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}

.config-panel__output-path {
  display: block;
  min-width: 0;
  overflow: hidden;
  color: var(--el-color-primary);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.config-panel__output-copy {
  padding: 2px 5px;
  border: 0;
  border-radius: 3px;
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  cursor: pointer;
  font-size: 9px;
  flex-shrink: 0;
}

.config-panel__output-copy:hover {
  background: color-mix(in srgb, var(--el-color-primary) 18%, transparent);
}

.config-panel__meta-box {
  display: flex;
  padding: 8px 10px;
  margin-top: 16px;
  background: color-mix(in srgb, var(--el-text-color-secondary) 6%, transparent);
  border: 1px solid var(--app-content-border-color, rgb(255 255 255 / 4%));
  border-radius: 6px;
  flex-direction: column;
  gap: 4px;
}

.config-panel__meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 10px;
}

.config-panel__meta-label {
  color: var(--el-text-color-placeholder);
  flex-shrink: 0;
}

.config-panel__meta-val {
  min-width: 0;
  margin-left: 8px;
  overflow: hidden;
  font-family: monospace;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 1;
}

.config-panel__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 40px 20px;
  text-align: center;
}

.config-panel__empty-illustration {
  display: flex;
  width: 56px;
  height: 56px;
  background: color-mix(in srgb, var(--el-text-color-secondary) 8%, transparent);
  border-radius: 14px;
  align-items: center;
  justify-content: center;
}

.config-panel__empty-icon {
  font-size: 24px;
  color: var(--el-text-color-secondary);
  opacity: 0.5;
}

.config-panel__empty-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.config-panel__empty-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.config-panel__empty-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.4;
  color: var(--el-text-color-placeholder);
}

.config-panel__field-desc {
  margin-top: 4px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--el-text-color-placeholder);
}

.config-panel__help-icon {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  cursor: help;
  transition: color 0.2s;

  &:hover {
    color: var(--el-color-primary);
  }
}

.config-panel__refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 5px;
  height: 18px;
  font-size: 10px;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: 1px solid var(--app-content-border-color, rgb(255 255 255 / 12%));
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.14s ease;

  &:hover {
    color: var(--el-color-primary);
    border-color: color-mix(in srgb, var(--el-color-primary) 45%, transparent);
  }
}

.config-panel__delete-icon {
  width: 16px;
  height: 16px;

  &--sm {
    width: 13px;
    height: 13px;
  }
}

/* 变量插入按钮 - Input 后缀图标样式 */
.config-panel__insert-var-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  color: var(--el-text-color-placeholder);
  background: transparent;
  border: none;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: var(--el-color-primary);
    background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  }
}

.config-panel__textarea-wrapper {
  position: relative;
  width: 100%;
}

.config-panel__code-wrapper {
  position: relative;
  width: 100%;
}

.config-panel__code-editor {
  width: 100%;
  padding: 8px 10px;
  font-family: "SF Mono", "Fira Code", "Consolas", monospace;
  font-size: 11px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color-page);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  outline: none;
  resize: vertical;
  tab-size: 2;
  white-space: pre;
  overflow: auto;
}

.config-panel__code-editor:focus {
  border-color: var(--el-color-primary);
}

.config-panel__code-editor::placeholder {
  color: var(--el-text-color-placeholder);
}

.config-panel__open-code-editor {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  width: 100%;
  padding: 9px 10px;
  overflow: hidden;
  color: var(--el-text-color-regular);
  text-align: left;
  cursor: pointer;
  background: color-mix(in srgb, var(--el-bg-color-page) 88%, var(--el-color-primary) 12%);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  gap: 3px 8px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.config-panel__open-code-editor:hover {
  background: color-mix(in srgb, var(--el-bg-color-page) 78%, var(--el-color-primary) 22%);
  border-color: var(--el-color-primary);
}

.config-panel__open-code-editor-title {
  min-width: 0;
  color: var(--el-text-color-primary);
  font-size: 11px;
  font-weight: 600;
}

.config-panel__open-code-editor-preview {
  grid-column: 1;
  min-width: 0;
  overflow: hidden;
  font-family: "SF Mono", "Fira Code", "Consolas", monospace;
  font-size: 10px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.config-panel__open-code-editor-icon {
  grid-row: 1 / span 2;
  grid-column: 2;
  align-self: center;
  color: var(--el-color-primary);
  font-size: 16px;
}

:deep(.workflow-code-dialog .el-dialog__body) {
  padding-top: 12px;
}

.workflow-code-dialog__hint {
  margin-bottom: 8px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.workflow-code-dialog__textarea {
  display: block;
  width: 100%;
  min-height: min(64vh, 620px);
  padding: 14px 16px;
  overflow: auto;
  box-sizing: border-box;
  font-family: "SF Mono", "Fira Code", "Consolas", monospace;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-primary);
  tab-size: 2;
  resize: vertical;
  background: var(--el-bg-color-page);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  outline: none;
  white-space: pre;
}

.workflow-code-dialog__textarea:focus {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 16%, transparent);
}

.workflow-code-dialog__textarea::placeholder {
  color: var(--el-text-color-placeholder);
}

.config-panel__insert-var-icon--textarea {
  position: absolute;
  right: 6px;
  bottom: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  color: var(--el-text-color-placeholder);
  background: color-mix(in srgb, var(--app-content-surface-color, #141518) 85%, transparent);
  border: 1px solid var(--app-content-border-color, rgb(255 255 255 / 8%));
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: var(--el-color-primary);
    background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
    border-color: color-mix(in srgb, var(--el-color-primary) 30%, transparent);
  }
}

.config-panel__input-with-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
}
.http-method-tag {
  display: inline-block;
  padding: 2px 6px;
  font-size: 10px;
  font-weight: 600;
  border-radius: 3px;
  margin-right: 4px;
}
.http-method--get {
  background: #e8f5e9;
  color: #2e7d32;
}
.http-method--post {
  background: #e3f2fd;
  color: #1565c0;
}
.http-method--put {
  background: #fff3e0;
  color: #e65100;
}
.http-method--delete {
  background: #ffebee;
  color: #c62828;
}

.hotsearch-platform-badge {
  display: inline-block;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  border-radius: 4px;
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

.wf-config-info-box {
  margin-top: 12px;
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  border-left: 3px solid var(--el-color-primary);
}

.wf-config-info-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 6px;
}

.wf-config-info-item {
  font-size: 10px;
  color: var(--el-text-color-secondary);
  padding: 2px 0;
}

.wf-config-info-item code {
  padding: 1px 4px;
  background: var(--el-bg-color);
  border-radius: 3px;
  font-family: monospace;
  color: var(--el-color-primary);
}


.config-panel__start-note {
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.wf-condition-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.wf-condition-empty {
  padding: 10px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border: 1px dashed var(--app-content-border-color, rgb(255 255 255 / 12%));
  border-radius: 6px;
}

.wf-condition-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  background: var(--el-fill-color-blank);
  border: 1px solid var(--app-content-border-color, rgb(255 255 255 / 10%));
  border-radius: 6px;
}

.wf-condition-card__header {
  display: flex;
  align-items: center;
  gap: 5px;
}

.wf-condition-card__badge {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.wf-condition-card__index {
  font-size: 10px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.wf-condition-card__label-input {
  flex: 1;
  min-width: 0;
}

.wf-condition-card__row {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.wf-condition-card__field-label {
  font-size: 10px;
  color: var(--el-text-color-secondary);
}

.wf-condition-card__preview {
  padding: 4px 6px;
  font-size: 10px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
  background: color-mix(in srgb, #f59e0b 8%, transparent);
  border-radius: 4px;
  word-break: break-all;
}

.config-panel__json-textarea :deep(textarea) {
  font-family: "SF Mono", "Fira Code", "Consolas", monospace;
  font-size: 11px;
  line-height: 1.45;
}

.config-panel__json-error {
  margin-top: 3px;
  font-size: 10px;
  color: var(--el-color-warning);
}
</style>
