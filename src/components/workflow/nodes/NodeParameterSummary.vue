<script setup lang="ts">
import { computed } from "vue";
import type { NodeIOSchemaField } from "@/views/workflow/editor/config/node-manifest";

const props = defineProps<{
  data?: { config?: Record<string, any> };
  /** 可选：节点 manifest 的输入 Schema。有值时用它补全字段名/选项文案与展示顺序。 */
  schema?: NodeIOSchemaField[];
}>();
const LABELS: Record<string, string> = {
  keyword: "关键词",
  query: "查询",
  maxCount: "数量",
  limit: "数量",
  zoomLevel: "分辨率",
  category: "分类",
  city: "城市",
  method: "方法",
  url: "地址",
  storeUrl: "店铺",
  expression: "定时",
  path: "路径",
  channelName: "渠道",
  outputFormat: "格式",
  temperature: "温度",
  maxTokens: "令牌数",
  color: "颜色",
  style: "样式",
  mediaType: "媒体类型",
  formatPreference: "格式",
  timezone: "时区",
  word: "单词",
  latitude: "纬度",
  longitude: "经度",
  location: "位置编码",
  cityCode: "城市编码",
  codes: "证券代码",
  secid: "证券标识",
  symbol: "股票代码",
  ids: "币种",
  from: "基准货币",
  to: "目标货币",
  base: "基准货币",
  scope: "范围",
  platform: "平台",
  format: "格式",
  channelId: "渠道",
  triggerType: "触发方式",
  scoreId: "评分ID",
  sortby: "排序",
  executionMode: "执行端",
  targetConnectionId: "客户端",
  targetConnectionIdName: "客户端",
  targetServerNode: "执行节点",
  targetServerNodeName: "执行节点",
  publishConfigIds: "发布配置",
  publishConfigNames: "发布配置",
  page: "页码",
  pageSize: "每页",
};

const VALUE_LABELS: Record<string, string> = {
  all: "全部",
  monocolor: "单色",
  multicolor: "多色",
  duotone: "双色",
  technology: "科技",
  business: "商业",
  world: "国际",
  science: "科学",
  finance: "财经",
  sports: "体育",
  entertainment: "娱乐",
  photos: "图片",
  icons: "图标",
  videos: "视频",
  boards: "画板",
  pins: "图片",
  outlined: "描边",
  rounded: "圆角",
  sharp: "锐角",
  two_tone: "双色",
  color: "彩色",
  black: "黑白",
  png: "PNG 图片",
  svg: "SVG 矢量",
  jpg: "JPG 图片",
  text: "文本",
  json: "JSON",
  GET: "GET",
  POST: "POST",
  PUT: "PUT",
  DELETE: "DELETE",
  manual: "手动",
  cron: "定时",
  webhook: "Webhook",
  general: "综合",
  createtime: "最新",
  createtimeasc: "最早",
  replytime: "回复",
  light: "最亮",
  reply: "热门",
  server: "服务端",
  client: "客户端",
  true: "开启",
  false: "关闭",
  skip: "跳过本轮",
  fail: "节点失败",
  hotsearch: "全部热搜",
  news: "全部资讯",
};

const HIDDEN_KEYS = new Set([
  "code",
  "body",
  "headers",
  "conditions",
  "cases",
  "systemPrompt",
  "userPrompt",
  "metadata",
]);

const schemaMap = computed(
  () => new Map((props.schema || []).map((field) => [field.field, field])),
);

const entries = computed(() => {
  const config = props.data?.config || {};
  const used = new Set<string>();
  const keys: string[] = [];
  // 有 Schema 时严格按 Schema 展示，避免历史节点残留的已废弃字段（如热搜的 maxCount）继续在画布上露出；
  // 无 Schema 的旧节点保持原有“按 config 顺序 + 内置字段名”的行为。
  const hasSchema = Array.isArray(props.schema) && props.schema.length > 0;
  if (hasSchema) {
    for (const field of props.schema || []) {
      if (!field?.field || used.has(field.field)) continue;
      if (field.field === "targetConnectionId" && config.targetConnectionIdName) {
        keys.push("targetConnectionIdName");
        used.add("targetConnectionIdName");
        used.add("targetConnectionId");
        continue;
      }
      if (field.field === "targetServerNode" && config.targetServerNodeName) {
        keys.push("targetServerNodeName");
        used.add("targetServerNodeName");
        used.add("targetServerNode");
        continue;
      }
      if (field.field in config) {
        keys.push(field.field);
        used.add(field.field);
      }
    }
  } else {
    for (const key of Object.keys(config)) {
      if (!used.has(key) && LABELS[key]) {
        keys.push(key);
        used.add(key);
      }
    }
  }

  return keys
    .filter((key) => !HIDDEN_KEYS.has(key))
    .filter((key) => {
      const value = config[key];
      if (key === "publishConfigIds") return true;
      if (Array.isArray(value) && value.length === 0) return false;
      return value !== undefined && value !== null && value !== "" && value !== false;
    })
    .slice(0, 4)
    .map((key) => {
      const field = schemaMap.value.get(key);
      const label = LABELS[key] || field?.label;
      if (!label) return null;
      const raw = config[key];
      if (key === "publishConfigIds") {
        const ids = Array.isArray(raw) ? raw.map(String) : [];
        const names = Array.isArray(config.publishConfigNames) ? config.publishConfigNames : [];
        const quotas: Record<string, any> = config.publishConfigQuotas || {};
        let text = "全部启用配置（各1张）";
        let fullText = "全部已启用配置（各 1 张）";
        if (ids.length > 0) {
          let total = 0;
          const parts = ids.map((id, idx) => {
            const q = Number(quotas[id]);
            const qty = Number.isFinite(q) && q >= 1 ? Math.floor(q) : 1;
            total += qty;
            const n = names[idx] || `#${id}`;
            return `${n}×${qty}`;
          });
          fullText = parts.join("、");
          text = ids.length === 1 ? parts[0] : `${names[0] || `#${ids[0]}`} 等${ids.length}个·${total}张`;
        }
        if (text.length > 28) text = `${text.slice(0, 25)}…`;
        return { key: label, value: text, fullText };
      }
      const optionLabel = field?.options?.find(
        (option) => String(option.value) === String(raw),
      )?.label;
      let text =
        optionLabel ||
        (Array.isArray(raw)
          ? `已选 ${raw.length} 项`
          : typeof raw === "object"
            ? "{…}"
            : VALUE_LABELS[String(raw)] || String(raw));
      const fullText = text;
      if (text.length > 28) text = `${text.slice(0, 25)}…`;
      return { key: label, value: text, fullText };
    })
    .filter((item): item is { key: string; value: string; fullText: string } => !!item);
});
</script>

<template>
  <div v-if="entries.length" class="wf-node-params">
    <span
      v-for="item in entries"
      :key="item.key"
      class="wf-node-param"
      :title="`${item.key}: ${item.fullText}`"
    >
      <b>{{ item.key }}</b
      ><span>{{ item.value }}</span>
    </span>
  </div>
</template>

<style scoped>
.wf-node-params {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  margin-top: 5px;
  max-width: 230px;
}
.wf-node-param {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 3px;
  width: 100%;
  max-width: none;
  padding: 2px 5px;
  border: 1px solid color-mix(in srgb, var(--app-content-border-color) 70%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, var(--app-content-surface-color) 80%, #64748b 20%);
  color: var(--el-text-color-secondary);
  font-size: 9px;
  line-height: 1.2;
  white-space: nowrap;
  word-break: keep-all;
}
.wf-node-param b {
  flex: 0 0 auto;
  min-width: 34px;
  color: var(--el-text-color-regular);
  font-weight: 600;
  white-space: nowrap;
}
.wf-node-param span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
