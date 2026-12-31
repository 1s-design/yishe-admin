<template>
  <el-date-picker
    :model-value="modelValue"
    :type="type"
    :size="size"
    :clearable="clearable"
    :disabled="disabled"
    :range-separator="rangeSeparator"
    :start-placeholder="resolvedStartPlaceholder"
    :end-placeholder="resolvedEndPlaceholder"
    :format="resolvedFormat"
    :value-format="resolvedValueFormat"
    :default-time="resolvedDefaultTime"
    :shortcuts="resolvedShortcuts"
    class="list-date-range-picker"
    @update:model-value="handleUpdate"
    @change="handleChange"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import {
  DEFAULT_DATE_RANGE_DEFAULT_TIME,
  DEFAULT_DATE_RANGE_SHORTCUTS,
  DEFAULT_DATE_TIME_RANGE_SHORTCUTS,
  type DateRangeShortcutItem,
} from "@/common/dateShortcuts";

export type ListDateRangeValue = [string, string] | [Date, Date] | string[] | null | undefined;

defineOptions({
  name: "ListDateRangePicker",
});

const props = withDefaults(
  defineProps<{
    modelValue?: ListDateRangeValue;
    type?: "daterange" | "datetimerange";
    size?: "large" | "default" | "small";
    clearable?: boolean;
    disabled?: boolean;
    rangeSeparator?: string;
    startPlaceholder?: string;
    endPlaceholder?: string;
    format?: string;
    valueFormat?: string;
    defaultTime?: [Date, Date];
    shortcuts?: DateRangeShortcutItem[];
    showShortcuts?: boolean;
  }>(),
  {
    modelValue: undefined,
    type: "datetimerange",
    size: "small",
    clearable: true,
    disabled: false,
    rangeSeparator: "至",
    startPlaceholder: undefined,
    endPlaceholder: undefined,
    format: undefined,
    valueFormat: undefined,
    defaultTime: undefined,
    shortcuts: undefined,
    showShortcuts: true,
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: ListDateRangeValue): void;
  (e: "change", value: ListDateRangeValue): void;
}>();

const isDateTime = computed(() => props.type === "datetimerange");

const resolvedStartPlaceholder = computed(
  () => props.startPlaceholder ?? (isDateTime.value ? "开始时间" : "开始日期")
);

const resolvedEndPlaceholder = computed(
  () => props.endPlaceholder ?? (isDateTime.value ? "结束时间" : "结束日期")
);

const resolvedValueFormat = computed(
  () => props.valueFormat ?? (isDateTime.value ? "YYYY-MM-DD HH:mm:ss" : "YYYY-MM-DD")
);

const resolvedFormat = computed(() => props.format ?? undefined);

const resolvedDefaultTime = computed(() => {
  if (props.defaultTime) return props.defaultTime;
  return isDateTime.value ? DEFAULT_DATE_RANGE_DEFAULT_TIME : undefined;
});

const resolvedShortcuts = computed(() => {
  if (!props.showShortcuts) return undefined;
  if (props.shortcuts) return props.shortcuts;
  return isDateTime.value
    ? DEFAULT_DATE_TIME_RANGE_SHORTCUTS
    : DEFAULT_DATE_RANGE_SHORTCUTS;
});

function handleUpdate(value: ListDateRangeValue) {
  emit("update:modelValue", value);
}

function handleChange(value: ListDateRangeValue) {
  emit("change", value);
}
</script>

<style scoped>
.list-date-range-picker {
  width: 100%;
}
</style>
