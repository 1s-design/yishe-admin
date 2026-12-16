<template>
  <el-dropdown
    ref="dropdownRef"
    :trigger="trigger"
    :placement="placement"
    :disabled="disabled"
    :class="dropdownClass"
    @command="handleCommand"
    @visible-change="handleVisibleChange"
  >
    <slot name="trigger">
      <el-button type="primary" link size="small" class="operation-trigger-button">
        {{ label }}
        <el-icon class="el-icon--right">
          <ArrowDown />
        </el-icon>
      </el-button>
    </slot>
    <template #dropdown>
      <slot v-if="hasDropdownSlot" name="dropdown" />
      <div v-else-if="visibleItems.length" class="op-menu unified-op-menu" @click.stop>
        <template v-for="(item, idx) in visibleItems" :key="item.key || String(item.command) || idx">
          <div v-if="item.divided && idx > 0" class="op-divider" />
          <div
            v-if="item.children && item.children.length"
            class="op-menu-item has-submenu"
            :class="{ danger: item.danger, 'is-disabled': item.disabled }"
            @mouseenter="handleSubmenuEnter($event, idx)"
            @mouseleave="handleSubmenuLeave"
          >
            <span class="op-menu-label">{{ item.label }}</span>
            <span v-if="item.tip" class="op-menu-tip">{{ item.tip }}</span>
            <el-icon class="op-menu-arrow unified-op-menu__chevron">
              <ArrowRight />
            </el-icon>
            <div
              v-show="activeSubmenuIndex === idx"
              class="op-submenu unified-op-submenu"
              :style="submenuStyle"
              @mouseenter="cancelSubmenuClose"
              @mouseleave="handleSubmenuLeave"
            >
              <template
                v-for="(child, cIdx) in getVisibleChildren(item.children)"
                :key="child.key || String(child.command) || cIdx"
              >
                <div v-if="child.divided && cIdx > 0" class="op-divider" />
                <div
                  class="op-submenu-item"
                  :class="{ danger: child.danger, 'is-disabled': child.disabled }"
                  @click="handleItemClick(child)"
                >
                  <span>{{ child.label }}</span>
                </div>
              </template>
            </div>
          </div>
          <div
            v-else
            class="op-menu-item"
            :class="{ danger: item.danger, 'is-disabled': item.disabled }"
            @click="handleItemClick(item)"
          >
            <span class="op-menu-label">{{ item.label }}</span>
            <span v-if="item.tip" class="op-menu-tip">{{ item.tip }}</span>
          </div>
        </template>
      </div>
      <el-dropdown-menu v-else class="operation-menu-compact">
        <slot />
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup lang="ts">
import { computed, ref, useSlots, type Component, type CSSProperties } from 'vue'
import { ArrowDown, ArrowRight } from '@element-plus/icons-vue'

export interface TableActionItem {
  key?: string
  command: string | number | Record<string, any>
  label: string
  icon?: Component | string
  danger?: boolean
  disabled?: boolean
  divided?: boolean
  hidden?: boolean
  tip?: string
  children?: TableActionItem[]
}

const props = withDefaults(
  defineProps<{
    label?: string
    trigger?: 'click' | 'hover' | 'contextmenu'
    placement?:
      | 'top'
      | 'top-start'
      | 'top-end'
      | 'bottom'
      | 'bottom-start'
      | 'bottom-end'
    disabled?: boolean
    dropdownClass?: string
    items?: TableActionItem[]
  }>(),
  {
    label: '操作',
    trigger: 'click',
    placement: 'bottom-end',
    disabled: false,
    dropdownClass: 'operation-dropdown',
    items: undefined
  }
)

const emit = defineEmits<{
  command: [command: string | number | object]
}>()

const slots = useSlots()
const dropdownRef = ref<any>(null)
const hasDropdownSlot = computed(() => Boolean(slots.dropdown))

const visibleItems = computed(() => (props.items || []).filter((item) => !item.hidden))

const getVisibleChildren = (children?: TableActionItem[]) =>
  (children || []).filter((child) => !child.hidden)

const activeSubmenuIndex = ref<number | null>(null)
const submenuStyle = ref<CSSProperties>({})
let submenuCloseTimer: ReturnType<typeof setTimeout> | null = null

const cancelSubmenuClose = () => {
  if (submenuCloseTimer) {
    clearTimeout(submenuCloseTimer)
    submenuCloseTimer = null
  }
}

const handleSubmenuEnter = (event: MouseEvent, idx: number) => {
  cancelSubmenuClose()
  const itemEl = event.currentTarget as HTMLElement | null
  if (!itemEl) return

  const rect = itemEl.getBoundingClientRect()
  const popperEl = itemEl.closest('.el-popper') as HTMLElement | null
  const popperRect = popperEl ? popperEl.getBoundingClientRect() : null
  const submenuMinWidth = 140
  const openOnLeft = rect.right + submenuMinWidth + 8 > window.innerWidth

  if (popperRect) {
    // .el-popper 带有 transform，position: fixed 实际相对 .el-popper 定位
    const left = openOnLeft
      ? rect.left - popperRect.left - submenuMinWidth - 4
      : rect.right - popperRect.left + 4
    const top = rect.top - popperRect.top - 4
    submenuStyle.value = {
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      opacity: '1',
      visibility: 'visible',
      pointerEvents: 'auto'
    }
  } else {
    const left = openOnLeft ? rect.left - submenuMinWidth - 4 : rect.right + 4
    submenuStyle.value = {
      left: `${Math.max(8, Math.round(left))}px`,
      top: `${Math.max(8, Math.round(rect.top - 4))}px`,
      opacity: '1',
      visibility: 'visible',
      pointerEvents: 'auto'
    }
  }
  activeSubmenuIndex.value = idx
}

const handleSubmenuLeave = () => {
  cancelSubmenuClose()
  submenuCloseTimer = setTimeout(() => {
    activeSubmenuIndex.value = null
  }, 120)
}

const handleVisibleChange = (visible: boolean) => {
  if (!visible) {
    cancelSubmenuClose()
    activeSubmenuIndex.value = null
  }
}

const handleCommand = (command: string | number | object) => {
  emit('command', command)
}

const handleItemClick = (item: TableActionItem) => {
  if (item.disabled) return
  activeSubmenuIndex.value = null
  dropdownRef.value?.handleClose?.()
  emit('command', item.command)
}
</script>

<style scoped lang="scss">
.unified-op-menu {
  padding: 4px;
  overflow: visible !important;
  min-width: 136px;
}

.unified-op-menu__icon {
  font-size: 13px;
  flex-shrink: 0;
  color: inherit;
}

.unified-op-menu__chevron {
  margin-left: auto;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.unified-op-submenu {
  min-width: 136px;

  .op-submenu-item {
    display: flex;
    align-items: center;
    gap: 6px;

    &.danger {
      color: var(--el-color-danger);

      &:hover {
        background: color-mix(in srgb, var(--el-color-danger) 10%, transparent);
        color: var(--el-color-danger);
      }
    }

    &.is-disabled {
      opacity: 0.48;
      cursor: not-allowed;

      &:hover {
        background: transparent;
      }
    }
  }
}
</style>
