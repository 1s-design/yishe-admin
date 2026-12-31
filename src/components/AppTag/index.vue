<template>
  <span
    class="app-tag"
    :class="[
      `app-tag--${normalizedType}`,
      `app-tag--${size}`,
      `app-tag--${variant}`,
      {
        'is-dot': dot,
        'is-mono': mono,
        'is-round': round,
        'is-interactive': interactive,
      },
    ]"
  >
    <span v-if="dot" class="app-tag__dot" aria-hidden="true" />
    <span v-if="prefix" class="app-tag__prefix">{{ prefix }}</span>
    <span class="app-tag__label"><slot /></span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

defineOptions({ name: 'AppTag' })

export type AppTagType = 'neutral' | 'info' | 'primary' | 'success' | 'warning' | 'danger'
export type AppTagSize = 'xs' | 'sm' | 'md'
export type AppTagVariant = 'subtle' | 'outline'

const props = withDefaults(
  defineProps<{
    type?: AppTagType | string
    size?: AppTagSize
    variant?: AppTagVariant
    dot?: boolean
    prefix?: string
    mono?: boolean
    round?: boolean
    interactive?: boolean
  }>(),
  {
    type: 'neutral',
    size: 'sm',
    variant: 'subtle',
    dot: false,
    prefix: '',
    mono: false,
    round: false,
    interactive: false,
  },
)

const normalizedType = computed<AppTagType>(() => {
  const t = String(props.type || 'neutral').toLowerCase()
  if (t === 'primary' || t === 'success' || t === 'warning' || t === 'danger') return t
  if (t === 'info') return 'neutral'
  return 'neutral'
})
</script>
