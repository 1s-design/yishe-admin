<template>
  <teleport to="body">
    <div v-if="visible" class="pqr" :class="{ 'is-dark': isDark }">
      <!-- ================= 左侧：负责图片与沉浸式操作 ================= -->
      <section
        class="pqr__stage-wrap"
        v-loading="loadingBatch"
        element-loading-text="正在加载素材图片..."
      >
        <!-- 极简悬浮顶条：无多余实底头栏，浮动毛玻璃轻量胶囊控件 -->
        <header class="pqr__floating-bar">
          <div class="pqr__floating-left">
            <span v-if="queue.length" class="pqr__floating-progress">
              {{ currentIndex + 1 }} / {{ queue.length }}
            </span>
            <span v-if="hasUserSelection" class="pqr__floating-badge">已选</span>

            <!-- 模式切换：极简文字分段切换 -->
            <div v-if="!hasUserSelection" class="pqr__mode-segmented">
              <button
                type="button"
                class="pqr__mode-tab"
                :class="{ 'is-active': activeMode === 'recent' }"
                :disabled="loadingBatch"
                title="按创建时间从最新到最旧审核"
                @click="switchMode('recent')"
              >
                <span>最近</span>
              </button>
              <button
                type="button"
                class="pqr__mode-tab"
                :class="{ 'is-active': activeMode === 'oldest' }"
                :disabled="loadingBatch"
                title="按创建时间从最早到最新审核"
                @click="switchMode('oldest')"
              >
                <span>最早</span>
              </button>
              <button
                type="button"
                class="pqr__mode-tab"
                :class="{ 'is-active': activeMode === 'random' }"
                :disabled="loadingBatch"
                title="随机乱序抽检审核"
                @click="switchMode('random')"
              >
                <span>随机</span>
              </button>
            </div>

            <!-- 多维度精准过滤 Popover -->
            <el-popover
              v-if="!hasUserSelection"
              v-model:visible="filterPopoverVisible"
              trigger="click"
              placement="bottom-start"
              :width="500"
              popper-class="pqr-filter-popover"
              :teleported="true"
            >
              <template #reference>
                <button
                  type="button"
                  class="pqr__filter-trigger-btn"
                  :class="{ 'has-active': activeFilterCount > 0, 'is-open': filterPopoverVisible }"
                  :disabled="loadingBatch"
                  title="多维度筛选：图片尺寸比例、是否抠图、时间范围、后缀格式"
                >
                  <el-icon class="mr-0.5"><Operation /></el-icon>
                  <span>筛选</span>
                  <span v-if="activeFilterCount > 0" class="pqr__filter-count-badge">{{ activeFilterCount }}</span>
                </button>
              </template>

              <!-- 筛选控制面板 -->
              <div class="pqr-filter-panel">
                <div class="pqr-filter-header">
                  <div class="pqr-filter-header-left">
                    <span class="pqr-filter-title">审核素材精准过滤</span>
                    <span class="pqr-filter-subtitle">按比例、抠图、时间与格式定制审核队列</span>
                  </div>
                  <el-button
                    v-if="activeFilterCount > 0"
                    link
                    type="primary"
                    size="small"
                    @click="resetFilters"
                  >
                    重置所有
                  </el-button>
                </div>

                <!-- 1. 图片尺寸比例 -->
                <div class="pqr-filter-section">
                  <div class="pqr-filter-label">
                    <span>图片尺寸比例</span>
                    <span v-if="hasInheritedRatio" class="pqr-filter-val-hint">
                      已同步列表：{{ inheritedRatioLabel }}
                    </span>
                    <span v-else-if="reviewFilters.aspectRatioCategory !== 'all'" class="pqr-filter-val-hint">
                      {{ getRatioCategoryLabel(reviewFilters.aspectRatioCategory) }}
                    </span>
                    <button
                      v-if="hasInheritedRatio"
                      type="button"
                      class="pqr-filter-clear-inherited"
                      @click="clearInheritedRatio"
                    >
                      清除
                    </button>
                  </div>
                  <div class="pqr-filter-chips">
                    <button
                      v-for="opt in RATIO_FILTER_OPTIONS"
                      :key="opt.key"
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': !hasInheritedRatio && reviewFilters.aspectRatioCategory === opt.key }"
                      @click="selectRatioCategory(opt.key)"
                    >
                      <span>{{ opt.label }}</span>
                      <span v-if="opt.sub" class="pqr-chip-sub">{{ opt.sub }}</span>
                    </button>
                  </div>
                </div>

                <!-- 2. 是否抠图 -->
                <div class="pqr-filter-section">
                  <div class="pqr-filter-label">
                    <span>是否抠图</span>
                    <span v-if="reviewFilters.isCutout !== undefined && reviewFilters.isCutout !== null" class="pqr-filter-val-hint">
                      {{ reviewFilters.isCutout ? '仅透明底抠图' : '仅含底色背景' }}
                    </span>
                  </div>
                  <div class="pqr-filter-chips">
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.isCutout === undefined || reviewFilters.isCutout === null }"
                      @click="reviewFilters.isCutout = undefined"
                    >
                      全部
                    </button>
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.isCutout === true }"
                      @click="reviewFilters.isCutout = true"
                    >
                      <i class="pqr-chip-dot pqr-chip-dot--cutout"></i>
                      <span>已抠图 (透明底)</span>
                    </button>
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.isCutout === false }"
                      @click="reviewFilters.isCutout = false"
                    >
                      <i class="pqr-chip-dot pqr-chip-dot--bg"></i>
                      <span>未抠图 (含底色)</span>
                    </button>
                  </div>
                </div>

                <!-- 2.5 是否适合裁剪 -->
                <div class="pqr-filter-section">
                  <div class="pqr-filter-label">
                    <span>适合裁剪</span>
                    <span v-if="reviewFilters.canCrop !== undefined && reviewFilters.canCrop !== null" class="pqr-filter-val-hint">
                      {{ reviewFilters.canCrop ? '仅可裁剪素材' : '仅不可裁剪 (禁裁)' }}
                    </span>
                  </div>
                  <div class="pqr-filter-chips">
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.canCrop === undefined || reviewFilters.canCrop === null }"
                      @click="reviewFilters.canCrop = undefined"
                    >
                      全部
                    </button>
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.canCrop === true }"
                      @click="reviewFilters.canCrop = true"
                    >
                      可裁剪
                    </button>
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.canCrop === false }"
                      @click="reviewFilters.canCrop = false"
                    >
                      不可裁剪 (禁裁)
                    </button>
                  </div>
                </div>

                <!-- 3. 时间范围 -->
                <div class="pqr-filter-section">
                  <div class="pqr-filter-label">
                    <span>时间范围</span>
                  </div>
                  <div class="pqr-filter-chips">
                    <button
                      v-for="tOpt in TIME_PRESET_OPTIONS"
                      :key="tOpt.key"
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.timePreset === tOpt.key }"
                      @click="selectTimePreset(tOpt.key)"
                    >
                      {{ tOpt.label }}
                    </button>
                  </div>
                  <!-- 自定义时间范围选择器 -->
                  <div v-if="reviewFilters.timePreset === 'custom'" class="pqr-filter-custom-time">
                    <el-date-picker
                      v-model="reviewFilters.dateRange"
                      type="datetimerange"
                      size="small"
                      range-separator="至"
                      start-placeholder="开始时间"
                      end-placeholder="结束时间"
                      format="YYYY-MM-DD HH:mm"
                      value-format="x"
                      style="width: 100%"
                    />
                  </div>
                </div>

                <!-- 4. 文件格式 / 后缀 -->
                <div class="pqr-filter-section">
                  <div class="pqr-filter-label">
                    <span>文件格式 / 后缀</span>
                    <span v-if="reviewFilters.suffix.length" class="pqr-filter-val-hint">
                      {{ reviewFilters.suffix.map(s => s.toUpperCase()).join('、') }}
                    </span>
                  </div>
                  <div class="pqr-filter-chips">
                    <button
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': !reviewFilters.suffix.length }"
                      @click="reviewFilters.suffix = []"
                    >
                      全部格式
                    </button>
                    <button
                      v-for="ext in SUFFIX_OPTIONS"
                      :key="ext"
                      type="button"
                      class="pqr-chip"
                      :class="{ 'is-active': reviewFilters.suffix.includes(ext) }"
                      @click="toggleSuffix(ext)"
                    >
                      {{ ext.toUpperCase() }}
                    </button>
                  </div>
                </div>

                <!-- 底部操作按钮 -->
                <div class="pqr-filter-footer">
                  <span class="pqr-filter-tips">应用后将自动从第 1 页加载符合条件的素材</span>
                  <div class="pqr-filter-btns">
                    <el-button size="small" @click="filterPopoverVisible = false">取消</el-button>
                    <el-button size="small" type="primary" :loading="loadingBatch" @click="applyFilters">
                      应用并审核
                    </el-button>
                  </div>
                </div>
              </div>
            </el-popover>

            <!-- 活跃过滤标签展示条 -->
            <div v-if="!hasUserSelection && activeFilterTags.length" class="pqr__active-tags">
              <span
                v-for="tag in activeFilterTags"
                :key="tag.key"
                class="pqr__active-tag"
                :title="`点击移除 ${tag.label} 筛选`"
                @click="tag.onRemove"
              >
                <span>{{ tag.label }}</span>
                <el-icon class="pqr__active-tag-close"><Close /></el-icon>
              </span>
              <button
                type="button"
                class="pqr__clear-all-link"
                title="清空所有筛选条件"
                @click="resetFilters"
              >
                清空
              </button>
            </div>

            <!-- 非指定勾选模式下，支持随时换一批 -->
            <button
              v-if="!hasUserSelection"
              type="button"
              class="pqr__refresh-batch-btn"
              :class="{ 'is-loading': loadingBatch }"
              :disabled="loadingBatch"
              :title="activeMode === 'random' ? '随机从素材库换一批50张素材' : '从素材库加载下一批50张素材'"
              @click="loadNextBatch"
            >
              <el-icon :class="{ 'is-loading': loadingBatch }"><Refresh /></el-icon>
              <span>换一批</span>
            </button>
          </div>

          <div class="pqr__floating-right">
            <div class="pqr__stats">
              <span class="pqr__stat-item" :title="`已为 ${createdMaterialCount} 张素材创建 ${createdTaskCount} 个任务`">
                <i class="pqr__stat-dot pqr__stat-dot--create"></i>
                <span class="pqr__stat-name">创建</span>
                <span class="pqr__stat-val">{{ createdMaterialCount }}</span>
                <span v-if="createdTaskCount" class="pqr__stat-sub">({{ createdTaskCount }})</span>
              </span>
              <span class="pqr__stat-divider">/</span>
              <span class="pqr__stat-item">
                <i class="pqr__stat-dot pqr__stat-dot--skip"></i>
                <span class="pqr__stat-name">忽略</span>
                <span class="pqr__stat-val">{{ skippedCount }}</span>
              </span>
              <template v-if="deletedCount">
                <span class="pqr__stat-divider">/</span>
                <span class="pqr__stat-item">
                  <i class="pqr__stat-dot pqr__stat-dot--delete"></i>
                  <span class="pqr__stat-name">删除</span>
                  <span class="pqr__stat-val">{{ deletedCount }}</span>
                </span>
              </template>
            </div>

            <div class="pqr__ops-divider"></div>

            <button
              v-if="skippedQueue.length"
              type="button"
              class="pqr__text-btn"
              title="把已跳过的素材重新追加回队列末尾"
              @click="restoreSkipped"
            >
              重置忽略 ({{ skippedQueue.length }})
            </button>
            <button
              type="button"
              class="pqr__text-btn"
              title="重新从第一张开始审核"
              @click="reloadQueue"
            >
              重新开始
            </button>
          </div>
        </header>

        <!-- 左右翻页按钮：固定在舞台两侧安全区域，绝不超出屏幕，绝不遮挡右侧面板 -->
        <button
          v-if="current && currentIndex > 0 && !loadingBatch"
          type="button"
          class="pqr__nav-arrow pqr__nav-arrow--prev"
          title="上一张 (快捷键：← 或 W)"
          @click.stop="actPrev"
        >
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <button
          v-if="current && !loadingBatch"
          type="button"
          class="pqr__nav-arrow pqr__nav-arrow--next"
          title="忽略/下一张 (当前不处理，直接看下一张；快捷键：空格、→ 或 D)"
          @click.stop="actSkip"
        >
          <el-icon><ArrowRight /></el-icon>
        </button>

        <div
          v-if="current"
          class="pqr__stage-container"
        >
          <!-- 图片区域 -->
          <div
            class="pqr__stage"
            title="双击在新标签查看原图"
            @dblclick="openOriginal"
          >
            <img
              ref="stageImageRef"
              v-if="displayUrl || current.url"
              :src="displayUrl || current.url"
              :alt="current.name || '素材图片'"
              draggable="false"
              class="pqr__image"
              :class="{ 'is-pending': deckPending }"
              @load="onStageImageLoad"
            />
            <div v-if="deckPending" class="pqr__deck-loading-dot" title="高清图解码中..."></div>

            <!-- 配置裁剪预览：4 块遮罩覆盖被裁区域 + 中间裁剪框高亮 -->
            <div
              v-if="hoveredConfig"
              class="pqr__crop-wrap"
              :style="cropWrapStyle"
            >
              <!-- 上遮罩 -->
              <div class="pqr__crop-mask" :style="maskTopStyle"></div>
              <!-- 下遮罩 -->
              <div class="pqr__crop-mask" :style="maskBottomStyle"></div>
              <!-- 左遮罩（夹在上下遮罩之间） -->
              <div class="pqr__crop-mask" :style="maskLeftStyle"></div>
              <!-- 右遮罩（夹在上下遮罩之间） -->
              <div class="pqr__crop-mask" :style="maskRightStyle"></div>
              <!-- 裁剪框边框 -->
              <div class="pqr__crop-frame" :style="cropFrameStyle">
                <div class="pqr__crop-box">
                  <span class="pqr__crop-label">
                    {{ hoveredConfig.aspectRatioLabel || `${hoveredConfig.targetAspectRatio}:1` }}
                  </span>
                  <span v-if="hoveredConfig.minWidth && hoveredConfig.minHeight" class="pqr__crop-sub">
                    ≥{{ hoveredConfig.minWidth }}×{{ hoveredConfig.minHeight }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- 图片规格与素材信息条 -->
          <div class="pqr__image-info-bar">
            <span class="pqr__info-name" :title="current.name || ''">
              {{ current.name || `素材 #${current.id}` }}
            </span>
            <span
              v-if="currentPublishedCount > 0"
              class="pqr__info-pill pqr__info-pill--published"
              :title="`该素材已关联 ${currentPublishedCount} 项商品发布记录，删除时将强制二次确认`"
            >
              <span>已发布 {{ currentPublishedCount }} 项</span>
            </span>
            <button
              v-if="current.id"
              type="button"
              class="pqr__info-pill pqr__info-pill--copyable"
              :title="`点击复制素材 ID：${current.id}`"
              @click="copyMaterialId(current.id, $event)"
            >
              <span>ID: {{ current.id }}</span>
            </button>
            <span class="pqr__info-pill pqr__info-pill--highlight">
              <span>{{ dimensionText }}</span>
            </span>
            <span class="pqr__info-pill">
              <span>{{ ratioText }}</span>
            </span>
            <span v-if="current.suffix" class="pqr__info-pill">
              <span>{{ String(current.suffix).toUpperCase() }}</span>
            </span>
            <span v-if="current.folderName" class="pqr__info-pill pqr__info-pill--folder" :title="current.folderName">
              <span>{{ current.folderName }}</span>
            </span>
          </div>
        </div>

        <div v-else-if="!loadingBatch" class="pqr__empty">
          <template v-if="createdMaterialCount > 0 || skippedCount > 0">
            <p class="pqr__empty-title">队列中的素材已全部审核完毕！</p>
            <p class="pqr__empty-desc">
              本次共完成 {{ createdMaterialCount }} 张素材的商品任务制作（共派发 {{ createdTaskCount }} 个发布任务），忽略 {{ skippedCount }} 张素材。
            </p>
            <div class="mt-4 flex gap-3 justify-center">
              <el-button type="primary" @click="reloadQueue">重新开始审核</el-button>
              <el-button @click="close">返回素材列表</el-button>
            </div>
          </template>
          <template v-else>
            <p class="pqr__empty-title">当前素材库暂无可审核素材</p>
            <p class="pqr__empty-desc">
              未能加载到待审核的素材图片，请点击重试加载或选择其他文件夹。
            </p>
            <div class="mt-4 flex gap-3 justify-center">
              <el-button type="primary" :loading="loadingBatch" @click="() => fetchBatch(activeMode, 1)">重试加载</el-button>
              <el-button @click="close">返回素材列表</el-button>
            </div>
          </template>
        </div>

        <!-- 底部简洁浮动 Dock 快捷键操作栏 -->
        <footer class="pqr__dock">
          <div class="pqr__dock-capsule">
            <button
              type="button"
              class="pqr__dock-btn"
              :disabled="currentIndex <= 0 || loadingBatch"
              title="查看上一张（快捷键：← 或 W）"
              @click="actPrev"
            >
              <span class="pqr__dock-text">上一张</span>
              <kbd class="pqr__dock-kbd">← / W</kbd>
            </button>

            <div class="pqr__dock-sep"></div>

            <button
              type="button"
              class="pqr__dock-btn"
              :disabled="!current || loadingBatch"
              title="当前不处理，直接忽略并进入下一张（快捷键：空格 Space、→、D、S）"
              @click="actSkip"
            >
              <span class="pqr__dock-text">忽略</span>
              <kbd class="pqr__dock-kbd">Space</kbd>
            </button>

            <div class="pqr__dock-sep"></div>

            <button
              type="button"
              class="pqr__dock-btn pqr__dock-btn--danger"
              :disabled="!current || loadingBatch || deleteChecking"
              :title="currentPublishedCount > 0
                ? `该素材已关联 ${currentPublishedCount} 项已发布商品，删除时将弹出高风险确认（Shift 跳过与回车快捷确认已禁用）`
                : '彻底删除当前素材（从素材库移除）。快捷键：Delete / X；确认框内 Enter = 确认删除、Esc = 取消；按住 Shift 跳过确认'"
              @click="actDelete"
            >
              <span class="pqr__dock-text">删除</span>
              <kbd class="pqr__dock-kbd pqr__dock-kbd--danger">Del</kbd>
            </button>

            <div class="pqr__dock-sep"></div>

            <button
              type="button"
              class="pqr__dock-btn pqr__dock-btn--primary"
              :disabled="!current || !selectedVisibleConfigIds.length || loadingBatch"
              title="一键直接创建任务并自动切换下一张（快捷键：↵ Enter）"
              @click="actCreateAndNext"
            >
              <span class="pqr__dock-text">
                创建并下一张
                <template v-if="selectedVisibleConfigIds.length">({{ selectedVisibleConfigIds.length }})</template>
              </span>
              <kbd class="pqr__dock-kbd pqr__dock-kbd--primary">↵</kbd>
            </button>
          </div>
        </footer>
      </section>

      <!-- ================= 右侧：负责完整配置面板 ================= -->
      <aside
        class="pqr__side"
        v-loading="loadingBatch"
        element-loading-text="正在加载发布配置..."
      >
        <!-- 顶栏：极简标题 + 匹配/选中摘要 + 关闭 -->
        <div class="pqr__side-header">
          <div class="pqr__side-title-row">
            <span class="pqr__side-title">匹配发布配置</span>
            <span v-if="current" class="pqr__header-summary">
              推荐 {{ totalMatchedInSearchCount }} · 已选 {{ selectedVisibleConfigIds.length }}
            </span>
          </div>

          <button type="button" class="pqr__side-close" title="退出审核 (Esc)" @click="close">
            <el-icon><Close /></el-icon>
          </button>
        </div>

        <!-- 紧凑统一工具区：搜索 + 单行视图与批量操作 -->
        <div class="pqr__side-toolbar">
          <div class="pqr__config-search">
            <el-icon class="pqr__config-search-icon" aria-hidden="true"><Search /></el-icon>
            <input
              ref="configSearchInputRef"
              v-model="configSearch"
              type="search"
              aria-label="搜索发布配置"
              placeholder="搜索配置名称或平台..."
              autocomplete="off"
              :spellcheck="false"
              @keydown="handleSearchKeydown"
            />
            <kbd v-if="!configSearch" class="pqr__search-kbd" title="按 / 键快速搜索">/</kbd>
            <button
              v-else
              type="button"
              class="pqr__config-search-clear"
              aria-label="清空配置搜索"
              title="清空搜索 (Esc)"
              @click="configSearch = ''"
            >
              <el-icon aria-hidden="true"><Close /></el-icon>
            </button>
          </div>

          <!-- 单行合体控制条：左侧视图筛选，右侧批量勾选 -->
          <div v-if="current" class="pqr__side-bar">
            <div class="pqr__side-tabs" role="tablist" aria-label="配置视图筛选">
              <button
                type="button"
                role="tab"
                class="pqr__side-tab"
                :class="{ 'is-active': configFilterTab === 'all' }"
                :aria-selected="configFilterTab === 'all'"
                @click="configFilterTab = 'all'"
              >
                全部 <em>{{ allSearchedConfigs.length }}</em>
              </button>
              <button
                type="button"
                role="tab"
                class="pqr__side-tab"
                :class="{ 'is-active': configFilterTab === 'matched' }"
                :aria-selected="configFilterTab === 'matched'"
                @click="configFilterTab = 'matched'"
              >
                推荐 <em>{{ totalMatchedInSearchCount }}</em>
              </button>
              <button
                type="button"
                role="tab"
                class="pqr__side-tab"
                :class="{ 'is-active': configFilterTab === 'selected' }"
                :aria-selected="configFilterTab === 'selected'"
                @click="configFilterTab = 'selected'"
              >
                已选 <em>{{ totalSelectedInSearchCount }}</em>
              </button>
            </div>

            <div class="pqr__side-actions">
              <button
                v-if="matchedCount > 0"
                type="button"
                class="pqr__action-link"
                :disabled="loadingBatch"
                title="仅勾选推荐匹配项"
                @click="selectOnlyMatched"
              >
                仅匹配
              </button>
              <button
                type="button"
                class="pqr__action-link"
                :disabled="loadingBatch || !displayConfigs.length"
                @click="toggleSelectAll"
              >
                {{ isAllSelected ? '全不选' : '全选' }}
              </button>
              <button
                v-if="selectedVisibleConfigIds.length > 0 && !isAllSelected"
                type="button"
                class="pqr__action-link pqr__action-link--muted"
                :disabled="loadingBatch"
                @click="clearSelectedConfigs"
              >
                清空
              </button>
            </div>
          </div>
        </div>

        <!-- 配置列表：无框留白扁平行，名称完整展示、可划选、悬停一键复制 -->
        <div ref="configScrollRef" class="pqr__config-scroll">
          <template v-if="current && displayConfigs.length > 0">
            <!-- 推荐匹配区域 -->
            <template v-if="matchedDisplayConfigs.length > 0">
              <div
                v-for="item in matchedDisplayConfigs"
                :key="item.id"
                class="pqr__config-row"
                :class="{
                  'is-selected': selectedConfigIds.includes(item.id),
                  'is-published': isItemPublished(item.id)
                }"
                @click="handleCardClick(item)"
                @mouseenter="hoveredConfig = item; scheduleCropOverlayCalc()"
                @mouseleave="hoveredConfig = null"
              >
                <span class="pqr__check" :class="{ 'is-published': isItemPublished(item.id) }">
                  <el-icon
                    v-if="isItemPublished(item.id) || selectedConfigIds.includes(item.id)"
                    :size="11"
                  >
                    <Check />
                  </el-icon>
                </span>

                <div class="pqr__config-main">
                  <div class="pqr__config-head">
                    <span class="pqr__config-name">{{ item.name }}</span>
                    <div class="pqr__row-right">
                      <kbd
                        v-if="shortcutIndexMap.has(item.id)"
                        class="pqr__row-kbd"
                        :title="`按数字键 ${shortcutIndexMap.get(item.id)} 快速切换勾选`"
                      >
                        {{ shortcutIndexMap.get(item.id) }}
                      </kbd>
                      <span
                        class="pqr__ratio-text"
                        :class="`pqr__ratio-text--${getRatioBadgeKind(item)}`"
                        :title="item.targetAspectRatio ? `目标宽高比：${item.targetAspectRatio}:1` : '不限比例'"
                      >
                        {{ item.aspectRatioLabel }}
                      </span>
                      <button
                        type="button"
                        class="pqr__copy-btn"
                        :class="{ 'is-copied': copiedConfigId === item.id }"
                        :title="copiedConfigId === item.id ? '已复制' : '复制配置名称'"
                        @click.stop="copyConfigName(item)"
                      >
                        <el-icon :size="13">
                          <Check v-if="copiedConfigId === item.id" />
                          <CopyDocument v-else />
                        </el-icon>
                      </button>
                    </div>
                  </div>

                  <div class="pqr__config-meta">
                    <span v-if="isItemPublished(item.id)" class="pqr__score-text pqr__score-text--published">
                      已发布
                    </span>
                    <span
                      v-else
                      class="pqr__score-text"
                      :class="`pqr__score-text--${item.matchStatus}`"
                      :title="item.mismatchReason || ''"
                    >
                      {{ getMatchStatusBadgeText(item) }}
                    </span>

                    <span v-if="item.minWidth && item.minHeight" class="pqr__spec-text">
                      ≥{{ item.minWidth }}×{{ item.minHeight }}
                    </span>

                    <span v-if="platformPrefix(item)" class="pqr__meta-platform">{{ platformPrefix(item) }}</span>
                  </div>
                </div>
              </div>
            </template>

            <!-- 其他配置分组（极简静音标题，点击折叠/展开） -->
            <template v-if="mismatchedDisplayConfigs.length > 0">
              <button
                v-if="configFilterTab === 'all' && matchedDisplayConfigs.length > 0"
                type="button"
                class="pqr__config-section"
                :class="{ 'is-collapsed': !showMismatchedConfigs }"
                @click="showMismatchedConfigs = !showMismatchedConfigs"
              >
                <el-icon class="pqr__section-arrow"><ArrowDown /></el-icon>
                <span>其他配置 ({{ mismatchedDisplayConfigs.length }})</span>
              </button>
              <div
                v-else-if="configFilterTab === 'all'"
                class="pqr__config-section pqr__config-section--static"
              >
                <span>其他配置 · 按近似比例排序</span>
              </div>

              <template v-if="showMismatchedConfigs || configFilterTab !== 'all' || matchedDisplayConfigs.length === 0">
                <div
                  v-for="item in mismatchedDisplayConfigs"
                  :key="item.id"
                  class="pqr__config-row"
                  :class="{
                    'is-selected': selectedConfigIds.includes(item.id),
                    'is-published': isItemPublished(item.id),
                    'is-mismatch': !isItemPublished(item.id)
                  }"
                  @click="handleCardClick(item)"
                  @mouseenter="hoveredConfig = item; scheduleCropOverlayCalc()"
                  @mouseleave="hoveredConfig = null"
                >
                  <span class="pqr__check" :class="{ 'is-published': isItemPublished(item.id) }">
                    <el-icon
                      v-if="isItemPublished(item.id) || selectedConfigIds.includes(item.id)"
                      :size="11"
                    >
                      <Check />
                    </el-icon>
                  </span>

                  <div class="pqr__config-main">
                    <div class="pqr__config-head">
                      <span class="pqr__config-name">{{ item.name }}</span>
                      <div class="pqr__row-right">
                        <kbd
                          v-if="shortcutIndexMap.has(item.id)"
                          class="pqr__row-kbd"
                          :title="`按数字键 ${shortcutIndexMap.get(item.id)} 快速切换勾选`"
                        >
                          {{ shortcutIndexMap.get(item.id) }}
                        </kbd>
                        <span
                          class="pqr__ratio-text pqr__ratio-text--mismatch"
                          :class="`pqr__ratio-text--${getRatioBadgeKind(item)}`"
                          :title="item.targetAspectRatio ? `目标宽高比：${item.targetAspectRatio}:1` : '不限比例'"
                        >
                          {{ item.aspectRatioLabel }}
                        </span>
                        <button
                          type="button"
                          class="pqr__copy-btn"
                          :class="{ 'is-copied': copiedConfigId === item.id }"
                          :title="copiedConfigId === item.id ? '已复制' : '复制配置名称'"
                          @click.stop="copyConfigName(item)"
                        >
                          <el-icon :size="13">
                            <Check v-if="copiedConfigId === item.id" />
                            <CopyDocument v-else />
                          </el-icon>
                        </button>
                      </div>
                    </div>

                    <div class="pqr__config-meta">
                      <span v-if="isItemPublished(item.id)" class="pqr__score-text pqr__score-text--published">
                        已发布
                      </span>
                      <span
                        v-else
                        class="pqr__score-text"
                        :class="`pqr__score-text--${item.matchStatus}`"
                        :title="item.mismatchReason || ''"
                      >
                        {{ getMatchStatusBadgeText(item) }}
                      </span>

                      <span v-if="item.minWidth && item.minHeight" class="pqr__spec-text">
                        ≥{{ item.minWidth }}×{{ item.minHeight }}
                      </span>

                      <span v-if="platformPrefix(item)" class="pqr__meta-platform">{{ platformPrefix(item) }}</span>
                    </div>
                  </div>
                </div>
              </template>
            </template>
          </template>

          <div v-else-if="current && (configSearchKeyword || configFilterTab !== 'all') && !loadingBatch" class="pqr__side-empty" role="status">
            <p class="pqr__side-empty-text">
              {{ configSearchKeyword ? `未找到包含「${configSearch.trim()}」的配置` : (configFilterTab === 'matched' ? '当前图片暂无推荐匹配配置' : '暂未勾选任何配置') }}
            </p>
            <button type="button" class="pqr__side-empty-btn" @click="resetConfigFilters">
              查看全部配置
            </button>
          </div>
          <div v-else-if="!loadingBatch" class="pqr__side-empty">
            <el-empty description="暂无可配置素材" :image-size="64" />
          </div>
        </div>

        <!-- 侧边栏底部提交栏 -->
        <div class="pqr__side-footer">
          <div v-if="hiddenSelectedCount > 0" class="pqr__hidden-warn" role="status">
            <span>{{ hiddenSelectedCount }} 项已选被筛选隐藏（不会派发）</span>
            <button type="button" class="pqr__hidden-warn-btn" @click="resetConfigFilters">显示全部</button>
          </div>
          <div v-if="createQueue.length" class="pqr__create-pending" role="status">
            后台派发中 · 剩余 {{ createQueue.length }} 单
          </div>
          <el-button
            type="primary"
            class="pqr__submit"
            :disabled="!current || !selectedVisibleConfigIds.length || loadingBatch"
            title="一键创建选中的发布任务并看下一张 (快捷键：↵ Enter)"
            @click="actCreateAndNext"
          >
            <span>{{ current && selectedVisibleConfigIds.length ? `一键创建并下一张 (${selectedVisibleConfigIds.length})` : (loadingBatch ? '正在加载配置...' : (current ? '请先勾选配置' : '暂无可配置素材')) }}</span>
            <kbd v-if="current && selectedVisibleConfigIds.length" class="pqr__kbd-hint">↵ Enter</kbd>
          </el-button>
        </div>
      </aside>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  Close,
  CopyDocument,
  Operation,
  Refresh,
  Search,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { convertFolderIdToApiParam } from '@/constants/folder'
import { stickerPsdSetApi } from '@/api/stickerPsdSet'
import { getMaterialList, deleteAssetLibrary } from '@/api/material'
import { useImageDeck } from '@/composables/useImageDeck'
import { getReviewImageUrl } from '@/utils/image'
import { useAppStore } from '@/store/modules/app'
import {
  extractDimensions,
  findMatchingConfigsSync,
  evaluatePublishConfigsForSticker,
  getCachedPublishBindings,
  getRatioBadgeKind,
  invalidatePublishBindingsCache,
  preloadPublishConfigs,
  preloadMaterialBindings,
  type PublishBindingRecord,
  type QuickPublishMatchResult,
  type MatchedPublishConfigItem
} from './useMaterialPublishQuick'
import { invalidateMaterialRelations } from './useMaterialRelations'
import { calculateAspectRatioRange, getSizeShapeConfig } from './sizeShapeConfig'

defineOptions({ name: 'MaterialPublishQuickReview' })

export type QuickReviewMode = 'recent' | 'oldest' | 'random'

const appStore = useAppStore()
const isDark = computed(() => appStore.getIsDark)

const props = withDefaults(
  defineProps<{
    visible: boolean
    items?: any[]
    startIndex?: number
    initialMode?: QuickReviewMode
    hasUserSelection?: boolean
    folderId?: any
    initialFilters?: Record<string, any>
  }>(),
  {
    items: () => [],
    startIndex: 0,
    initialMode: 'recent',
    hasUserSelection: false,
    folderId: undefined,
    initialFilters: () => ({})
  }
)

const emit = defineEmits<{
  (e: 'update:visible', val: boolean): void
  (e: 'reviewed'): void
}>()

// ==================== 审核模式状态 ====================
const activeMode = ref<QuickReviewMode>('recent')
const loadingBatch = ref(false)
const batchPage = ref(1)

// ==================== 多维度筛选状态 ====================
const filterPopoverVisible = ref(false)

export interface QuickReviewFiltersState {
  isCutout?: boolean | null | undefined
  canCrop?: boolean | null | undefined
  suffix: string[]
  aspectRatioCategory: string
  /** 继承自列表页的精细尺寸形状（多选，如 wide / ultra-long） */
  sizeShape: string[]
  /** 继承自列表页的自定义精确比例（与 sizeShape 可同时生效） */
  ratioTarget?: number
  ratioTolerance?: number
  timePreset: string
  dateRange: any[]
}

const reviewFilters = ref<QuickReviewFiltersState>({
  isCutout: undefined,
  canCrop: undefined,
  suffix: [],
  aspectRatioCategory: 'all',
  sizeShape: [],
  ratioTarget: undefined,
  ratioTolerance: undefined,
  timePreset: 'all',
  dateRange: []
})

const RATIO_FILTER_OPTIONS = [
  { key: 'all', label: '全部比例' },
  { key: '1:1', label: '1:1 方图', sub: '正方' },
  { key: '3:4', label: '3:4 竖图', sub: '商品/海报' },
  { key: '4:3', label: '4:3 横图', sub: '画报' },
  { key: '9:16', label: '9:16 竖图', sub: '壁纸/立标' },
  { key: '16:9', label: '16:9 横图', sub: '宽屏/电脑' },
  { key: '2:1', label: '2:1 长图', sub: '桌垫/横幅' },
  { key: 'portrait', label: '所有竖图', sub: '高 > 宽' },
  { key: 'landscape', label: '所有横图', sub: '宽 > 高' }
]

const TIME_PRESET_OPTIONS = [
  { key: 'all', label: '全部时间' },
  { key: 'today', label: '今天' },
  { key: '3days', label: '近3天' },
  { key: '7days', label: '近7天' },
  { key: '30days', label: '近30天' },
  { key: 'custom', label: '自定义范围' }
]

const SUFFIX_OPTIONS = ['png', 'jpg', 'webp', 'svg', 'psd']

/** 预设比例对应的查询参数（容差为百分比，与列表页一致） */
const RATIO_PRESET_QUERY: Record<string, { target: number; tolerance: number }> = {
  '1:1': { target: 1.0, tolerance: 5 },
  '3:4': { target: 0.75, tolerance: 6 },
  '4:3': { target: 1.333, tolerance: 6 },
  '9:16': { target: 0.5625, tolerance: 6 },
  '16:9': { target: 1.778, tolerance: 6 },
  '2:1': { target: 2.0, tolerance: 15 }
}

const activeFilterCount = computed(() => {
  let count = 0
  if (reviewFilters.value.isCutout !== undefined && reviewFilters.value.isCutout !== null) count++
  if (reviewFilters.value.canCrop !== undefined && reviewFilters.value.canCrop !== null) count++
  if (reviewFilters.value.suffix && reviewFilters.value.suffix.length > 0) count++
  if (
    hasInheritedRatio.value ||
    (reviewFilters.value.aspectRatioCategory && reviewFilters.value.aspectRatioCategory !== 'all')
  ) {
    count++
  }
  if (reviewFilters.value.timePreset && reviewFilters.value.timePreset !== 'all') count++
  return count
})

const activeFilterTags = computed(() => {
  const tags: Array<{ key: string; label: string; onRemove: () => void }> = []

  if (reviewFilters.value.isCutout === true) {
    tags.push({
      key: 'cutout',
      label: '已抠图',
      onRemove: () => {
        reviewFilters.value.isCutout = undefined
        applyFilters()
      }
    })
  } else if (reviewFilters.value.isCutout === false) {
    tags.push({
      key: 'cutout',
      label: '未抠图',
      onRemove: () => {
        reviewFilters.value.isCutout = undefined
        applyFilters()
      }
    })
  }

  if (reviewFilters.value.canCrop === true) {
    tags.push({
      key: 'canCrop',
      label: '可裁剪',
      onRemove: () => {
        reviewFilters.value.canCrop = undefined
        applyFilters()
      }
    })
  } else if (reviewFilters.value.canCrop === false) {
    tags.push({
      key: 'canCrop',
      label: '禁裁',
      onRemove: () => {
        reviewFilters.value.canCrop = undefined
        applyFilters()
      }
    })
  }

  if (hasInheritedRatio.value) {
    tags.push({
      key: 'ratio',
      label: inheritedRatioLabel.value,
      onRemove: () => {
        clearInheritedRatio()
        applyFilters()
      }
    })
  } else if (reviewFilters.value.aspectRatioCategory && reviewFilters.value.aspectRatioCategory !== 'all') {
    const item = RATIO_FILTER_OPTIONS.find((o) => o.key === reviewFilters.value.aspectRatioCategory)
    tags.push({
      key: 'ratio',
      label: item ? item.label : reviewFilters.value.aspectRatioCategory,
      onRemove: () => {
        reviewFilters.value.aspectRatioCategory = 'all'
        applyFilters()
      }
    })
  }

  if (reviewFilters.value.suffix && reviewFilters.value.suffix.length > 0) {
    tags.push({
      key: 'suffix',
      label: reviewFilters.value.suffix.map((s) => s.toUpperCase()).join('/'),
      onRemove: () => {
        reviewFilters.value.suffix = []
        applyFilters()
      }
    })
  }

  if (reviewFilters.value.timePreset && reviewFilters.value.timePreset !== 'all') {
    const timeLabels: Record<string, string> = {
      today: '今天',
      '3days': '近3天',
      '7days': '近7天',
      '30days': '近30天',
      custom: '自定义时间'
    }
    tags.push({
      key: 'time',
      label: timeLabels[reviewFilters.value.timePreset] || '指定时间',
      onRemove: () => {
        reviewFilters.value.timePreset = 'all'
        reviewFilters.value.dateRange = []
        applyFilters()
      }
    })
  }

  return tags
})

function getRatioCategoryLabel(key: string): string {
  const item = RATIO_FILTER_OPTIONS.find((o) => o.key === key)
  return item ? item.label : key
}

function selectTimePreset(key: string) {
  reviewFilters.value.timePreset = key
  if (key !== 'custom') {
    reviewFilters.value.dateRange = []
  }
}

function toggleSuffix(ext: string) {
  const idx = reviewFilters.value.suffix.indexOf(ext)
  if (idx > -1) {
    reviewFilters.value.suffix.splice(idx, 1)
  } else {
    reviewFilters.value.suffix.push(ext)
  }
}

function initReviewFilters() {
  const init = props.initialFilters || {}
  const hasInit = Object.keys(init).length > 0
  const sizeShape = hasInit
    ? Array.isArray(init.sizeShape)
      ? init.sizeShape.filter(Boolean)
      : init.sizeShape
        ? [init.sizeShape]
        : []
    : []
  const targetNum = Number(init.targetAspectRatio)
  const hasTarget =
    hasInit &&
    init.targetAspectRatio !== undefined &&
    init.targetAspectRatio !== null &&
    init.targetAspectRatio !== '' &&
    Number.isFinite(targetNum) &&
    targetNum > 0
  const toleranceNum = Number(init.aspectRatioTolerance)
  const legacyCategory = init.aspectRatioCategory
  const category =
    hasInit && legacyCategory && RATIO_FILTER_OPTIONS.some((o) => o.key === legacyCategory)
      ? legacyCategory
      : 'all'

  reviewFilters.value = {
    isCutout: hasInit && init.isCutout !== undefined && init.isCutout !== '' ? init.isCutout : undefined,
    canCrop: hasInit && init.canCrop !== undefined && init.canCrop !== '' ? init.canCrop : undefined,
    suffix: hasInit && Array.isArray(init.suffix) ? [...init.suffix] : hasInit && init.suffix ? [init.suffix] : [],
    aspectRatioCategory: sizeShape.length || hasTarget ? 'all' : category,
    sizeShape,
    ratioTarget: hasTarget ? targetNum : undefined,
    ratioTolerance: hasTarget ? (Number.isFinite(toleranceNum) ? toleranceNum : 5) : undefined,
    timePreset: hasInit && (init.startTime || init.endTime) ? 'custom' : init.timePreset || 'all',
    dateRange: hasInit && init.startTime && init.endTime ? [init.startTime, init.endTime] : []
  }
}

/** 是否带有从列表页同步来的比例条件（精细形状 / 自定义比例） */
const hasInheritedRatio = computed(
  () => reviewFilters.value.sizeShape.length > 0 || reviewFilters.value.ratioTarget !== undefined
)

const inheritedRatioLabel = computed(() => {
  const parts: string[] = []
  if (reviewFilters.value.sizeShape.length) {
    parts.push(
      reviewFilters.value.sizeShape.map((key) => getSizeShapeConfig(key)?.label || key).join('、')
    )
  }
  if (reviewFilters.value.ratioTarget !== undefined) {
    parts.push(`比例 ${reviewFilters.value.ratioTarget} (±${reviewFilters.value.ratioTolerance ?? 5}%)`)
  }
  return parts.join(' + ')
})

/** 点击预设比例：覆盖同步来的比例条件 */
function selectRatioCategory(key: string) {
  reviewFilters.value.sizeShape = []
  reviewFilters.value.ratioTarget = undefined
  reviewFilters.value.ratioTolerance = undefined
  reviewFilters.value.aspectRatioCategory = key
}

function clearInheritedRatio() {
  reviewFilters.value.sizeShape = []
  reviewFilters.value.ratioTarget = undefined
  reviewFilters.value.ratioTolerance = undefined
  reviewFilters.value.aspectRatioCategory = 'all'
}

function applyFilters() {
  filterPopoverVisible.value = false
  batchPage.value = 1
  fetchBatch(activeMode.value, 1)
}

function resetFilters() {
  reviewFilters.value = {
    isCutout: undefined,
    canCrop: undefined,
    suffix: [],
    aspectRatioCategory: 'all',
    sizeShape: [],
    ratioTarget: undefined,
    ratioTolerance: undefined,
    timePreset: 'all',
    dateRange: []
  }
  applyFilters()
}

// ==================== 辅助排序与模式调度 ====================
function getMaterialTimestamp(item: any): number {
  if (item?.createTime) {
    const t = new Date(item.createTime).getTime()
    if (!isNaN(t)) return t
  }
  if (item?.created_at) {
    const t = new Date(item.created_at).getTime()
    if (!isNaN(t)) return t
  }
  const idNum = Number(item?.id)
  return isNaN(idNum) ? 0 : idNum
}

function sortQueueItems(items: any[], mode: QuickReviewMode): any[] {
  const arr = [...items]
  if (mode === 'recent') {
    return arr.sort((a, b) => getMaterialTimestamp(b) - getMaterialTimestamp(a))
  } else if (mode === 'oldest') {
    return arr.sort((a, b) => getMaterialTimestamp(a) - getMaterialTimestamp(b))
  } else if (mode === 'random') {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
  return arr
}

function switchMode(mode: QuickReviewMode) {
  if (activeMode.value === mode && queue.value.length > 0) return
  activeMode.value = mode

  const labels: Record<QuickReviewMode, string> = {
    recent: '最近图片 (最新优先)',
    oldest: '最早图片 (最早优先)',
    random: '随机图片 (随机抽检)'
  }

  if (props.hasUserSelection) {
    queue.value = sortQueueItems(props.items || [], mode)
    currentIndex.value = 0
    skippedQueue.value = []
    syncCurrentMaterial()
    ElMessage.success(`已切换为：${labels[mode]}`)
  } else {
    batchPage.value = 1
    fetchBatch(mode, 1)
  }
}

function buildQueryPayload(mode: QuickReviewMode, page = 1) {
  const params: any = {
    currentPage: page,
    pageSize: 50,
    listMode: 'compact',
    includeRelations: false
  }
  const folderFilter = convertFolderIdToApiParam(props.folderId)
  if (folderFilter !== undefined && folderFilter !== null) {
    params.folderId = folderFilter
  }
  if (mode === 'recent') {
    params.sortOrder = 'DESC'
  } else if (mode === 'oldest') {
    params.sortOrder = 'ASC'
  } else if (mode === 'random') {
    params.random = true
    params._t = Date.now()
  }

  // 1. 是否抠图过滤
  if (reviewFilters.value.isCutout !== undefined && reviewFilters.value.isCutout !== null) {
    params.isCutout = reviewFilters.value.isCutout
  }

  // 1.5 是否适合裁剪过滤
  if (reviewFilters.value.canCrop !== undefined && reviewFilters.value.canCrop !== null) {
    params.canCrop = reviewFilters.value.canCrop
  }

  // 2. 文件后缀过滤
  if (reviewFilters.value.suffix && reviewFilters.value.suffix.length > 0) {
    params.suffix = reviewFilters.value.suffix
  }

  // 3. 尺寸比例过滤
  // 列表页同步来的精细形状与自定义比例可同时生效（后端为 AND 关系）
  const { sizeShape, ratioTarget, ratioTolerance } = reviewFilters.value
  if (sizeShape.length > 0) {
    params.sizeShape = sizeShape
  }
  if (ratioTarget !== undefined) {
    const tolerance = ratioTolerance ?? 5
    const range = calculateAspectRatioRange(ratioTarget, tolerance)
    params.targetAspectRatio = ratioTarget
    params.aspectRatioTolerance = tolerance / 100
    params.minAspectRatio = range.min
    params.maxAspectRatio = range.max
  }

  const cat = sizeShape.length > 0 || ratioTarget !== undefined ? 'all' : reviewFilters.value.aspectRatioCategory
  if (cat && cat !== 'all') {
    if (cat === 'portrait' || cat === 'landscape' || cat === 'square') {
      params.sizeShape = [cat]
    } else {
      const preset = RATIO_PRESET_QUERY[cat]
      if (preset) {
        const range = calculateAspectRatioRange(preset.target, preset.tolerance)
        params.targetAspectRatio = preset.target
        params.aspectRatioTolerance = preset.tolerance / 100
        params.minAspectRatio = range.min
        params.maxAspectRatio = range.max
      }
    }
  }

  // 4. 时间范围过滤
  const timePreset = reviewFilters.value.timePreset
  const now = Date.now()
  if (timePreset === 'today') {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    params.startTime = d.getTime()
    params.endTime = now
  } else if (timePreset === '3days') {
    params.startTime = now - 3 * 86400 * 1000
    params.endTime = now
  } else if (timePreset === '7days') {
    params.startTime = now - 7 * 86400 * 1000
    params.endTime = now
  } else if (timePreset === '30days') {
    params.startTime = now - 30 * 86400 * 1000
    params.endTime = now
  } else if (
    timePreset === 'custom' &&
    Array.isArray(reviewFilters.value.dateRange) &&
    reviewFilters.value.dateRange.length === 2
  ) {
    params.startTime = reviewFilters.value.dateRange[0]
    params.endTime = reviewFilters.value.dateRange[1]
  }

  return params
}

/** 单页取数条数（与 buildQueryPayload 中的 pageSize 保持一致） */
const REVIEW_PAGE_SIZE = 50
/**
 * 已拉取到的「原始位次」。
 * 审核中删除素材会让库内数据整体前移，直接按 page+1 取数就会每删一张漏一张；
 * 这里记录原始位次，取数时用 deletedOffset 换算成库内真实位次（页码 + 页内偏移）。
 */
const fetchCursor = ref(0)

/** 取一页原始数据：页内偏移跳过 + 滤掉已删除的墓碑记录 */
async function callBatchApi(mode: QuickReviewMode, page: number, skipInPage = 0) {
  const res: any = await getMaterialList(buildQueryPayload(mode, page))
  const rawList: any[] = res?.list || []
  const sliced = skipInPage > 0 ? rawList.slice(skipInPage) : rawList
  const items = sliced.filter((item: any) => !deletedIds.value.has(String(item?.id ?? '')))
  return { items, rawCount: rawList.length, pageFull: rawList.length >= REVIEW_PAGE_SIZE }
}

/**
 * 从当前游标继续拉取一批素材（连续翻页补足到 target 条）。
 * 删除补偿 + 墓碑过滤都在这里统一处理，翻页与后台静默补货共用同一条链路。
 */
async function pullNext(mode: QuickReviewMode, target = REVIEW_PAGE_SIZE): Promise<any[]> {
  // 随机模式由后端自动生成新的 randomSeed 全库真随机打散，固定取第 1 页即可（避免筛选总数偏小时随机页码落空）
  if (mode === 'random') {
    const res = await callBatchApi(mode, 1)
    return res.items
  }
  let cursor = Math.max(0, fetchCursor.value - deletedOffset.value)
  let realPage = Math.floor(cursor / REVIEW_PAGE_SIZE) + 1
  let skipInPage = cursor % REVIEW_PAGE_SIZE
  const out: any[] = []
  // 最多顺延 6 页，避免极端删除量下无限请求
  for (let guard = 0; guard < 6; guard++) {
    const res = await callBatchApi(mode, realPage, skipInPage)
    out.push(...res.items)
    // 本页实际消费的原始条数（含被墓碑滤掉的，它们同样是「看过不再要」的数据）
    fetchCursor.value += Math.max(0, res.rawCount - skipInPage)
    if (out.length >= target || !res.pageFull) break
    realPage += 1
    skipInPage = 0
  }
  return out
}

async function fetchBatch(mode: QuickReviewMode, page = 1) {
  loadingBatch.value = true
  try {
    // page <= 1 表示从头开始（首次打开 / 切换模式 / 改筛选），游标与删除补偿一起归零：
    // 从头拉取的数据本就不含已删项，若只清游标，补偿量会一直扣减导致重复取数
    if (page <= 1 && mode !== 'random') {
      fetchCursor.value = 0
      deletedOffset.value = 0
    }
    const list = await pullNext(mode)
    if (list.length > 0) {
      deck.reset()
      queue.value = mode === 'random' ? sortQueueItems(list, 'random') : list
      currentIndex.value = 0
      skippedQueue.value = []
      // 批次到达立即预热前 4 张
      const headSlice = queue.value.slice(0, 4).map((item: any) => deckKeyOf(item)).filter(Boolean)
      if (headSlice.length) deck.warmNow(headSlice)
      syncCurrentMaterial()
      const labels: Record<QuickReviewMode, string> = {
        recent: '最近图片',
        oldest: '最早图片',
        random: '随机图片'
      }
      const filterHint = activeFilterCount.value > 0 ? ` (已生效 ${activeFilterCount.value} 个筛选)` : ''
      ElMessage.success(`已切换至【${labels[mode]}】，加载了 ${list.length} 张素材${filterHint}`)
    } else {
      if (props.items && props.items.length > 0) {
        queue.value = sortQueueItems(props.items, mode)
        currentIndex.value = 0
        skippedQueue.value = []
        syncCurrentMaterial()
      } else {
        queue.value = []
        currentIndex.value = 0
        syncCurrentMaterial()
        if (activeFilterCount.value > 0) {
          ElMessage.warning('未找到符合当前筛选条件的素材，可点击「筛选」放宽条件')
        }
      }
    }
  } catch (err) {
    console.warn('[MaterialPublishQuickReview] 拉取批次失败:', err)
    if (props.items && props.items.length > 0) {
      queue.value = sortQueueItems(props.items, mode)
      currentIndex.value = 0
      skippedQueue.value = []
      syncCurrentMaterial()
    } else {
      queue.value = []
      currentIndex.value = 0
      syncCurrentMaterial()
      ElMessage.error('拉取审核素材失败，请点击重试加载')
    }
  } finally {
    loadingBatch.value = false
  }
}

function loadNextBatch() {
  // page > 1 表示「继续补货」，内部按 fetchCursor + 删除补偿取数
  fetchBatch(activeMode.value, 2)
}

// ==================== 队列与索引状态 ====================
const queue = ref<any[]>([])
const currentIndex = ref(0)
const skippedQueue = ref<any[]>([])

const createdMaterialCount = ref(0)
const createdTaskCount = ref(0)
const skippedCount = ref(0)
/**
 * 待派发的创建请求队列。回车只负责入队并立刻切下一张，
 * 网络请求在后台串行跑，审核员永远不需要等某一张的接口。
 */
const createQueue = ref<{ stickerId: string; configIds: string[] }[]>([])
let createDraining = false

// ── 删除素材（快速审核内一键删除不合格/重复素材）────────────────
const deletedCount = ref(0)
/**
 * 已删除素材的 id 墓碑：删除是异步的，后台补货/翻页可能把同一条又拉回队列，
 * 命中墓碑的直接从批次里滤掉，避免「删了又出现」再被误操作。
 */
const deletedIds = ref<Set<string>>(new Set())
/**
 * 本次审核累计删除条数。删除会让库内数据整体前移，
 * 跨页取数时必须把已删条数从偏移里扣回，否则每删一张就会漏掉一张素材。
 */
const deletedOffset = ref(0)
/**
 * 删除确认框是否打开。
 * 全局 keydown 监听挂在 window 的 capture 阶段，会先于 ElMessageBox 拿到按键；
 * 不显式标记的话，确认框里敲回车会落到「一键创建任务」上（本该是确认删除）。
 */
const confirmOpen = ref(false)
/** 已发布素材的删除确认框禁用 Enter 快捷确认，防止审核肌肉记忆（Del → Enter）误删 */
const confirmBlockEnter = ref(false)
/** 正在校验待删素材是否有关联已发布商品（防止连按重入） */
const deleteChecking = ref(false)
/**
 * 删除确认刚按过回车后的冷却时间戳。
 * 弹窗一关 confirmOpen 就归 false，长按回车的后续 keydown 会一路落到
 * 「一键创建任务」上（删完立刻建任务），用短冷却挡掉这种连续触发。
 */
let deleteEnterCooldown = 0

/** 已经由本审核流程创建过任务的素材ID与配置ID组合 */
const optimisticRecordKeys = ref<Set<string>>(new Set())

const current = computed(() => queue.value[currentIndex.value] || null)

// ==================== 预加载与大图解码配置 ====================
/** 空闲帧里最多预热后面几张大图（紧挨着的 3 张走立即通道） */
const PRELOAD_AHEAD = 9
/** 队列剩余多少张素材时在后台无感补货下一批 */
const PREFETCH_THRESHOLD = 15

/** 图片预解码调度器：负责「下一张随时可上屏」 */
const deck = useImageDeck({ maxCache: 40, warmTimeout: 6000 })

/**
 * 实际下载/上屏的图片地址按视口宽度离散量化出图，
 * 采用 1200 / 1600 / 2000 档位消除微小视口抖动，
 * 确保预热算出的 URL 与真正渲染的 URL 100% 相同，杜绝脱靶。
 */
function pickDeckWidth(): number {
  if (typeof window === 'undefined') return 1600
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const cssWidth = window.innerWidth || 1600
  const target = cssWidth * dpr * 0.75
  if (target <= 1300) return 1200
  if (target <= 1700) return 1600
  return 2000
}

const deckWidth = ref(pickDeckWidth())

/** 预热与渲染必须算出同一个地址，否则缓存无法命中 */
function deckKeyOf(item: any): string {
  if (!item?.url) return ''
  return getReviewImageUrl(item.url, deckWidth.value) || item.url
}

function handleResize(): void {
  const nextW = pickDeckWidth()
  if (nextW !== deckWidth.value) {
    deckWidth.value = nextW
    // 档位变化时，重新预热当前及后续图片
    warmAhead()
  }
}

/** 真正上屏的图片地址与就绪状态 */
const displayUrl = ref('')
const deckPending = ref(false)
let deckSeq = 0

/**
 * 视觉层无缝极速切换：
 * 0ms 瞬间把当前目标素材的图片赋给 displayUrl，绝不卡死在上一张旧图！
 * 若已后台预解码完毕，实现 0ms 丝滑瞬切；若尚未就绪，保留轻量 pending 态并异步加速解码。
 */
function syncDeck(): void {
  const sticker = current.value
  const target = deckKeyOf(sticker)
  const seq = ++deckSeq

  if (!target) {
    displayUrl.value = ''
    deckPending.value = false
    return
  }

  // 1. 0ms 瞬间直显目标素材地址，彻底根除快速连按时旧图锁死 400ms 的缺陷
  displayUrl.value = target

  // 2. 检查是否在后台已完成预解码
  if (deck.isReady(target)) {
    deckPending.value = false
    return
  }

  // 3. 尚未预解码完成时，开启轻量 pending 提示，并在后台加速解码
  deckPending.value = true
  void deck.ensure(target).then(() => {
    if (seq === deckSeq) {
      deckPending.value = false
    }
  })
}

/**
 * 多级大图超前预热管线：
 * 1) 紧挨着的后 3 张大图走立即通道（最高优先级）
 * 2) 紧挨着的前 1 张大图走立即通道（方便用户按 W / ← 回退秒开）
 * 3) 前方的第 4~12 张通过空闲帧管道逐步预解码
 */
function warmAhead(): void {
  const list = queue.value
  const idx = currentIndex.value
  if (!list.length) return

  // 1. 立即通道：当前正在看的图确保在缓存中
  const curUrl = deckKeyOf(list[idx])
  if (curUrl) deck.ensure(curUrl)

  // 2. 立即通道：紧随其后的 3 张大图抢占式预解码
  const nextSlice: string[] = []
  for (let i = 1; i <= 3; i++) {
    if (idx + i < list.length) {
      const u = deckKeyOf(list[idx + i])
      if (u) nextSlice.push(u)
    }
  }
  // 3. 立即通道：前 1 张大图（回退秒开）
  if (idx > 0) {
    const prevU = deckKeyOf(list[idx - 1])
    if (prevU) nextSlice.push(prevU)
  }
  if (nextSlice.length) {
    deck.warmNow(nextSlice)
  }

  // 4. 空闲通道：前方第 4~12 张（共 9 张）通过空闲帧慢慢解码
  const idleSlice = list.slice(idx + 4, idx + 4 + PRELOAD_AHEAD)
  if (idleSlice.length) {
    const idleUrls = idleSlice.map((item: any) => deckKeyOf(item)).filter(Boolean)
    if (idleUrls.length) {
      deck.warmIdle(idleUrls)
    }
  }
}

/** 提前预拉取后续 5 张素材的发布配置绑定记录，填充 30s 内存缓存 */
function preloadDataAhead(): void {
  const list = queue.value
  const idx = currentIndex.value
  if (!list.length) return

  const aheadSlice = list.slice(idx + 1, idx + 6)
  aheadSlice.forEach((item: any) => {
    const id = item?.id ? String(item.id) : ''
    if (id) {
      preloadMaterialBindings(id)
      evaluatePublishConfigsForSticker(item, false).catch(() => {})
    }
  })
}

let inflightPrefetch: Promise<void> | null = null

/** 当队列剩余小于阈值时，在后台静默获取下一页数据并追加到队列末尾 */
async function checkAndPrefetchQueue(): Promise<void> {
  if (props.hasUserSelection || loadingBatch.value || inflightPrefetch) return
  const remaining = queue.value.length - (currentIndex.value + 1)
  if (remaining > PREFETCH_THRESHOLD) return

  inflightPrefetch = (async () => {
    try {
      const list = await pullNext(activeMode.value)
      if (list.length > 0) {
        const existingIds = new Set(queue.value.map((item: any) => String(item.id)))
        const fresh = list.filter((item: any) => !existingIds.has(String(item.id)))
        if (fresh.length > 0) {
          queue.value.push(...fresh)
          warmAhead()
          preloadDataAhead()
        }
      }
    } catch (err) {
      console.warn('[MaterialPublishQuickReview] 后台静默补货失败:', err)
    } finally {
      inflightPrefetch = null
    }
  })()

  return inflightPrefetch
}

// ==================== 当前素材的配置匹配与勾选 ====================
type ConfigFilterTab = 'all' | 'matched' | 'selected'

const configSearchInputRef = ref<HTMLInputElement | null>(null)
const configScrollRef = ref<HTMLElement | null>(null)
const configSearch = ref('')
const configFilterTab = ref<ConfigFilterTab>('all')
const showMismatchedConfigs = ref(false)
const configSearchKeyword = computed(() => configSearch.value.trim().toLowerCase())
const selectedConfigIds = ref<string[]>([])
let selectionTouched = false

// ==================== 裁剪预览 overlay 状态 ====================
const stageImageRef = ref<HTMLImageElement | null>(null)
const hoveredConfig = ref<MatchedPublishConfigItem | null>(null)
const imageDisplayRect = ref({ width: 0, height: 0, offsetX: 0, offsetY: 0 })

/**
 * 裁剪预览：计算遮罩和裁剪框位置
 * 4 块遮罩（上/下/左/右）覆盖被裁区域，中间裁剪框留空
 * 所有坐标相对于 .pqr__stage
 */

// 图片区域坐标 + 裁剪框坐标
const _cropRects = computed(() => {
  const cfg = hoveredConfig.value
  const rect = imageDisplayRect.value
  if (!cfg || !rect.width || !rect.height) return null

  const targetRatio = cfg.targetAspectRatio
  if (!targetRatio || targetRatio <= 0) return null

  const imgW = rect.width
  const imgH = rect.height
  const imgRatio = imgW / imgH

  let cropW: number
  let cropH: number
  if (imgRatio > targetRatio) {
    cropH = imgH
    cropW = imgH * targetRatio
  } else {
    cropW = imgW
    cropH = imgW / targetRatio
  }

  const imgLeft = rect.offsetX
  const imgTop = rect.offsetY
  const cropLeft = imgLeft + (imgW - cropW) / 2
  const cropTop = imgTop + (imgH - cropH) / 2

  return { imgLeft, imgTop, imgW, imgH, cropLeft, cropTop, cropW, cropH }
})

/** 遮罩 wrap：覆盖整个 stage */
const cropWrapStyle = computed(() => ({ position: 'absolute', inset: '0', zIndex: 20, pointerEvents: 'none' }))

const maskTopStyle = computed(() => {
  const r = _cropRects.value
  if (!r) return { display: 'none' }
  return { left: `${r.imgLeft}px`, top: `${r.imgTop}px`, width: `${r.imgW}px`, height: `${Math.max(0, r.cropTop - r.imgTop)}px` }
})
const maskBottomStyle = computed(() => {
  const r = _cropRects.value
  if (!r) return { display: 'none' }
  const bottomTop = r.cropTop + r.cropH
  return { left: `${r.imgLeft}px`, top: `${bottomTop}px`, width: `${r.imgW}px`, height: `${Math.max(0, r.imgTop + r.imgH - bottomTop)}px` }
})
const maskLeftStyle = computed(() => {
  const r = _cropRects.value
  if (!r) return { display: 'none' }
  return { left: `${r.imgLeft}px`, top: `${r.cropTop}px`, width: `${Math.max(0, r.cropLeft - r.imgLeft)}px`, height: `${r.cropH}px` }
})
const maskRightStyle = computed(() => {
  const r = _cropRects.value
  if (!r) return { display: 'none' }
  const rightLeft = r.cropLeft + r.cropW
  return { left: `${rightLeft}px`, top: `${r.cropTop}px`, width: `${Math.max(0, r.imgLeft + r.imgW - rightLeft)}px`, height: `${r.cropH}px` }
})

/** 裁剪框（蓝色边框 + 左上角标签） */
const cropFrameStyle = computed(() => {
  const r = _cropRects.value
  if (!r) return { display: 'none' }
  return { left: `${r.cropLeft}px`, top: `${r.cropTop}px`, width: `${r.cropW}px`, height: `${r.cropH}px` }
})

/** 图片加载完成后测量显示区域 */
function onStageImageLoad() {
  scheduleCropOverlayCalc()
}

/** requestAnimationFrame 防抖：测量图片在 stage 内的实际显示位置 */
let _rafPending = false
function scheduleCropOverlayCalc() {
  if (_rafPending) return
  _rafPending = true
  requestAnimationFrame(() => {
    _rafPending = false
    const img = stageImageRef.value
    const stage = img?.parentElement
    if (!img || !stage) return

    // img.getBoundingClientRect() 相对 viewport，stage 也一样，相减得到相对位置
    const imgRect = img.getBoundingClientRect()
    const stageRect = stage.getBoundingClientRect()
    imageDisplayRect.value = {
      width: imgRect.width,
      height: imgRect.height,
      offsetX: imgRect.left - stageRect.left,
      offsetY: imgRect.top - stageRect.top,
    }
  })
}

// 窗口 resize / 当前素材切换时重新测量，动态绑定 ResizeObserver 并在卸载时清理
let stageResizeObserver: ResizeObserver | null = null
watch(() => current.value?.id, () => {
  hoveredConfig.value = null
  scheduleCropOverlayCalc()
})
watch(stageImageRef, (el, prev) => {
  if (!stageResizeObserver) return
  if (prev) stageResizeObserver.unobserve(prev)
  if (el) stageResizeObserver.observe(el)
})
onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') {
    stageResizeObserver = new ResizeObserver(() => scheduleCropOverlayCalc())
    if (stageImageRef.value) stageResizeObserver.observe(stageImageRef.value)
  }
  window.addEventListener('resize', scheduleCropOverlayCalc)
})
onBeforeUnmount(() => {
  stageResizeObserver?.disconnect()
  stageResizeObserver = null
  window.removeEventListener('resize', scheduleCropOverlayCalc)
})
const matchResult = ref<QuickPublishMatchResult>({
  imageWidth: 0,
  imageHeight: 0,
  targetRatio: 0,
  ratioLabel: '',
  allConfigs: [],
  unpublishedMatches: [],
  publishedMatches: [],
  otherBindings: [],
  errors: []
})

/** 搜索词过滤后的配置全集（未套用分段 Tab，用于 Tab 计数） */
const allSearchedConfigs = computed<MatchedPublishConfigItem[]>(() => {
  const all = matchResult.value?.allConfigs || []
  const keyword = configSearchKeyword.value
  if (!keyword) return all
  return all.filter((item) =>
    `${item.name} ${item.platform || ''} ${formatPlatform(item.platform)}`.toLowerCase().includes(keyword)
  )
})

const totalMatchedInSearchCount = computed(() =>
  allSearchedConfigs.value.filter((item) => item.isMatched && !isItemPublished(item.id)).length
)

const totalSelectedInSearchCount = computed(() =>
  allSearchedConfigs.value.filter((item) => !isItemPublished(item.id) && selectedConfigIds.value.includes(item.id)).length
)

const displayConfigs = computed<MatchedPublishConfigItem[]>(() => {
  const list = allSearchedConfigs.value
  if (configFilterTab.value === 'matched') {
    return list.filter((item) => item.isMatched)
  }
  if (configFilterTab.value === 'selected') {
    return list.filter((item) => !isItemPublished(item.id) && selectedConfigIds.value.includes(item.id))
  }
  return list
})

const matchedDisplayConfigs = computed(() => displayConfigs.value.filter((item) => item.isMatched))
const mismatchedDisplayConfigs = computed(() => displayConfigs.value.filter((item) => !item.isMatched))

/** 当前实际展开可见的列表（供数字键 1-9 快捷勾选对齐视觉顺序） */
const visibleCardList = computed<MatchedPublishConfigItem[]>(() => {
  const showMismatch =
    showMismatchedConfigs.value || configFilterTab.value !== 'all' || matchedDisplayConfigs.value.length === 0
  return showMismatch
    ? [...matchedDisplayConfigs.value, ...mismatchedDisplayConfigs.value]
    : matchedDisplayConfigs.value
})

/** 前 9 个可选配置与数字快捷键 1-9 的映射 */
const shortcutIndexMap = computed<Map<string, number>>(() => {
  const map = new Map<string, number>()
  let num = 1
  for (const item of visibleCardList.value) {
    if (num > 9) break
    if (!isItemPublished(item.id)) {
      map.set(item.id, num)
      num++
    }
  }
  return map
})

const selectedVisibleConfigIds = computed(() => {
  const visibleIds = new Set(
    displayConfigs.value.filter((item) => !isItemPublished(item.id)).map((item) => item.id)
  )
  return selectedConfigIds.value.filter((id) => visibleIds.has(id))
})

/** 已勾选但被搜索/视图筛选隐藏的配置数：这些不会进入创建请求，需要明确提示 */
const hiddenSelectedCount = computed(() => selectedConfigIds.value.length - selectedVisibleConfigIds.value.length)

/** 推荐匹配的数量（排除已发布的） */
const matchedCount = computed(() => {
  return displayConfigs.value.filter((item) => item.isMatched && !isItemPublished(item.id)).length
})

function isItemPublished(configId: string): boolean {
  const stickerId = String(current.value?.id || '')
  if (optimisticRecordKeys.value.has(`${stickerId}:${configId}`)) return true
  return Boolean(matchResult.value?.publishedMatches?.some((m) => m.id === configId))
}

/** 当前素材已关联的发布商品/配置记录数量（用于舞台提示与删除前防误删） */
const currentPublishedCount = computed(() => {
  const stickerId = String(current.value?.id || '')
  if (!stickerId) return 0
  const keys = new Set<string>()
  for (const m of matchResult.value?.publishedMatches || []) {
    if (m.bindingRecord?.status === 'deleted') continue
    keys.add(String(m.id))
  }
  for (const b of matchResult.value?.otherBindings || []) {
    if (b.status === 'deleted') continue
    keys.add(String(b.publishConfigId || b.id))
  }
  const prefix = `${stickerId}:`
  for (const k of optimisticRecordKeys.value) {
    if (k.startsWith(prefix)) {
      keys.add(k.slice(prefix.length))
    }
  }
  return keys.size
})

const isAllSelected = computed(() => {
  const unpubList = displayConfigs.value.filter((c) => !isItemPublished(c.id))
  if (!unpubList.length) return false
  return unpubList.every((item) => selectedConfigIds.value.includes(item.id))
})

const dimensionText = computed(() => {
  const w = matchResult.value?.imageWidth || Number(current.value?.width || 0)
  const h = matchResult.value?.imageHeight || Number(current.value?.height || 0)
  return w && h ? `${w} × ${h}` : '-'
})

const ratioText = computed(() => {
  return matchResult.value?.ratioLabel || (matchResult.value?.targetRatio ? `${matchResult.value.targetRatio}` : '-')
})

// ==================== 初始化与切换监听 ====================
watch(
  () => props.visible,
  (val) => {
    if (val) {
      initQueue()
      window.addEventListener('keydown', handleKeydown, true)
      window.addEventListener('resize', handleResize)
    } else {
      window.removeEventListener('keydown', handleKeydown, true)
      window.removeEventListener('resize', handleResize)
    }
  },
  { immediate: true }
)

function initQueue() {
  deck.reset()
  preloadPublishConfigs()
  activeMode.value = props.initialMode || 'recent'
  initReviewFilters()
  batchPage.value = 1
  skippedQueue.value = []
  createdMaterialCount.value = 0
  createdTaskCount.value = 0
  skippedCount.value = 0

  const initialItems = Array.isArray(props.items) ? [...props.items] : []

  // 如果用户手动勾选了卡片且有数据，按选中的卡片进行审核
  if (props.hasUserSelection && initialItems.length > 0) {
    loadingBatch.value = false
    queue.value = sortQueueItems(initialItems, activeMode.value)
    currentIndex.value = Math.min(Math.max(props.startIndex || 0, 0), Math.max(queue.value.length - 1, 0))
    const startIdx = currentIndex.value
    const headSlice = queue.value.slice(startIdx, startIdx + 4).map((item: any) => deckKeyOf(item)).filter(Boolean)
    if (headSlice.length) deck.warmNow(headSlice)
    syncCurrentMaterial()
  } else {
    // 未勾选或全库审核模式：同步置 loadingBatch = true，清空 queue，确保不会短暂露底「全部审核完毕」
    loadingBatch.value = true
    queue.value = []
    currentIndex.value = 0
    fetchBatch(activeMode.value, 1)
  }
}

function syncCurrentMaterial() {
  const sticker = current.value
  selectionTouched = false
  configScrollRef.value?.scrollTo({ top: 0 })
  if (!sticker) {
    displayUrl.value = ''
    deckPending.value = false
    selectedConfigIds.value = []
    matchResult.value = {
      imageWidth: 0,
      imageHeight: 0,
      targetRatio: 0,
      ratioLabel: '',
      allConfigs: [],
      unpublishedMatches: [],
      publishedMatches: [],
      otherBindings: [],
      errors: []
    }
    return
  }

  // 1. 同步进行尺寸解析与全部配置排序初筛（0ms 纯同步内存计算）
  const { width, height, targetRatio, ratioLabel } = extractDimensions(sticker)
  const allInitialConfigs = findMatchingConfigsSync(width, height, targetRatio)
  matchResult.value = {
    imageWidth: width,
    imageHeight: height,
    targetRatio,
    ratioLabel,
    allConfigs: allInitialConfigs,
    unpublishedMatches: allInitialConfigs.filter((c) => c.isMatched),
    publishedMatches: [],
    otherBindings: [],
    errors: []
  }

  // 核心逻辑：默认只勾选「匹配且未被乐观记录发布」的配置
  const initialMatchedIds = allInitialConfigs
    .filter((item) => item.isMatched && !optimisticRecordKeys.value.has(`${sticker.id}:${item.id}`))
    .map((item) => item.id)
  selectedConfigIds.value = initialMatchedIds

  // 2. 调度图片高清上屏与无白屏平滑切换（0ms 即时生效）
  syncDeck()

  // 3. 多级高清预热管线（立即预热后 3 张 + 前 1 张，空闲预热后 4~12 张）
  warmAhead()

  // 4. 数据层预热（提前拉取后 5 张的发布记录）与无感静默补货
  preloadDataAhead()
  void checkAndPrefetchQueue()

  // 5. 异步获取已发布历史记录（若提前预热已在缓存中，则 0ms 瞬间解析）
  const stickerId = String(sticker.id || '')
  if (stickerId) {
    evaluatePublishConfigsForSticker(sticker, false)
      .then((res) => {
        if (String(current.value?.id || '') === stickerId && res) {
          matchResult.value = {
            imageWidth: res.imageWidth || width,
            imageHeight: res.imageHeight || height,
            targetRatio: res.targetRatio || targetRatio,
            ratioLabel: res.ratioLabel || ratioLabel,
            allConfigs: Array.isArray(res.allConfigs) ? res.allConfigs : allInitialConfigs,
            unpublishedMatches: Array.isArray(res.unpublishedMatches) ? res.unpublishedMatches : [],
            publishedMatches: Array.isArray(res.publishedMatches) ? res.publishedMatches : [],
            otherBindings: Array.isArray(res.otherBindings) ? res.otherBindings : [],
            errors: Array.isArray(res.errors) ? res.errors : []
          }

          const availableConfigs = matchResult.value.allConfigs.filter((item) => !isItemPublished(item.id))
          if (selectionTouched) {
            const availableIds = new Set(availableConfigs.map((item) => item.id))
            selectedConfigIds.value = selectedConfigIds.value.filter((id) => availableIds.has(id))
          } else {
            selectedConfigIds.value = availableConfigs.filter((item) => item.isMatched).map((item) => item.id)
          }
        }
      })
      .catch((err) => {
        console.warn('拉取素材发布绑定记录失败:', err)
      })
  }
}

watch(currentIndex, () => {
  // 命中墓碑的记录（同图兄弟 / 补货竞态拉回的已删项）直接略过，不再展示给审核员
  let i = currentIndex.value
  while (i < queue.value.length && deletedIds.value.has(String(queue.value[i]?.id ?? ''))) {
    i++
  }
  if (i !== currentIndex.value) {
    currentIndex.value = i
    return
  }
  syncCurrentMaterial()
})

// ==================== 交互动作与状态变更 ====================
const copiedConfigId = ref<string>('')
let copiedResetTimer: ReturnType<typeof setTimeout> | null = null

function handleCardClick(item: MatchedPublishConfigItem) {
  // 划选复制名称时不误触勾选
  const selectionText = typeof window !== 'undefined' ? window.getSelection()?.toString().trim() : ''
  if (selectionText) return
  if (isItemPublished(item.id)) return
  toggleConfig(item.id)
}

async function copyConfigName(item: MatchedPublishConfigItem) {
  const text = String(item?.name || '').trim()
  if (!text) return
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    copiedConfigId.value = item.id
    if (copiedResetTimer) clearTimeout(copiedResetTimer)
    copiedResetTimer = setTimeout(() => {
      if (copiedConfigId.value === item.id) copiedConfigId.value = ''
    }, 1200)
    ElMessage.success({ message: '已复制配置名称', duration: 1200, grouping: true })
  } catch {
    ElMessage.error('复制失败，请手动划选复制')
  }
}

async function copyMaterialId(id: string | number | null | undefined, event?: MouseEvent) {
  ;(event?.currentTarget as HTMLElement | null)?.blur?.()
  const text = String(id ?? '').trim()
  if (!text) return
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    ElMessage.success({ message: `已复制素材 ID：${text}`, duration: 1200, grouping: true })
  } catch {
    ElMessage.error('复制失败，请手动划选复制')
  }
}

function toggleConfig(id: string) {
  selectionTouched = true
  const idx = selectedConfigIds.value.indexOf(id)
  if (idx > -1) {
    selectedConfigIds.value.splice(idx, 1)
  } else {
    selectedConfigIds.value.push(id)
  }
}

/** 快捷按钮：仅勾选推荐匹配项（清空不匹配项） */
function selectOnlyMatched() {
  selectionTouched = true
  const matchedIds = displayConfigs.value
    .filter((item) => item.isMatched && !isItemPublished(item.id))
    .map((item) => item.id)
  selectedConfigIds.value = matchedIds
  ElMessage.info(`已选 ${matchedIds.length} 项推荐匹配配置`)
}

function toggleSelectAll() {
  selectionTouched = true
  if (isAllSelected.value) {
    selectedConfigIds.value = []
  } else {
    selectedConfigIds.value = displayConfigs.value
      .filter((item) => !isItemPublished(item.id))
      .map((item) => item.id)
  }
}

function clearSelectedConfigs() {
  selectionTouched = true
  selectedConfigIds.value = []
}

function resetConfigFilters() {
  configSearch.value = ''
  configFilterTab.value = 'all'
  showMismatchedConfigs.value = true
}

function handleSearchKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' || e.code === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    if (configSearch.value) {
      configSearch.value = ''
    } else {
      configSearchInputRef.value?.blur()
    }
    return
  }
  if (e.key === 'Enter' || e.code === 'Enter') {
    e.preventDefault()
    configSearchInputRef.value?.blur()
  }
}

function openOriginal() {
  if (current.value?.url) {
    window.open(current.value.url, '_blank')
  }
}

function actPrev() {
  if (currentIndex.value > 0) {
    currentIndex.value--
  }
}

/** 忽略当前素材：当前不处理，记录忽略，直接进入下一张 */
function actSkip() {
  if (!current.value) return
  skippedCount.value++
  skippedQueue.value.push(current.value)
  currentIndex.value++

  // 若已到达当前队列末尾且为全库/分类模式，自动拉取下一批无感续航
  if (currentIndex.value >= queue.value.length && !props.hasUserSelection && !loadingBatch.value) {
    loadNextBatch()
  }
}

/** 一键创建选中的发布任务并看下一张 */
function actCreateAndNext() {
  if (!current.value || loadingBatch.value) return
  const targetConfigIds = [...selectedVisibleConfigIds.value]
  if (!targetConfigIds.length) return

  const sticker = current.value
  const stickerId = String(sticker.id || '')
  const count = targetConfigIds.length

  // 1. 乐观更新
  targetConfigIds.forEach((cfgId) => {
    optimisticRecordKeys.value.add(`${stickerId}:${cfgId}`)
  })
  createdMaterialCount.value++
  createdTaskCount.value += count

  ElMessage.success({
    message: `已为「${sticker.name || stickerId}」创建 ${count} 个发布任务`,
    duration: 1600,
    grouping: true
  })

  // 2. 入队后台派发：上一张的接口还没回来也不挡这一张
  createQueue.value.push({ stickerId, configIds: targetConfigIds })
  void drainCreateQueue()

  // 3. 秒切下一张
  currentIndex.value++

  // 若已到达当前队列末尾且为全库/分类模式，自动拉取下一批无感续航
  if (currentIndex.value >= queue.value.length && !props.hasUserSelection && !loadingBatch.value) {
    loadNextBatch()
  }
}

let drainCreatePromise: Promise<void> | null = null
const pendingDeletes = new Set<Promise<void>>()

/** 串行消费创建队列：一次只压一个请求，失败只回滚这一单，不影响后续 */
function drainCreateQueue(): Promise<void> {
  if (drainCreatePromise) return drainCreatePromise
  createDraining = true
  drainCreatePromise = (async () => {
    try {
      while (createQueue.value.length) {
        const job = createQueue.value[0]
        try {
          await stickerPsdSetApi.batchCreateByPublishConfig({
            stickerIds: [job.stickerId],
            publishConfigIds: job.configIds
          })
          invalidatePublishBindingsCache(job.stickerId)
          invalidateMaterialRelations(job.stickerId)
        } catch (err: any) {
          const errMsg = String(err?.message || '')
          // 该素材的全部配置都已制作过属于正常的幂等结果，按跳过提示，不当成失败回滚
          if (errMsg.includes('制作过')) {
            ElMessage.warning(errMsg)
          } else {
            job.configIds.forEach((cfgId) => {
              optimisticRecordKeys.value.delete(`${job.stickerId}:${cfgId}`)
            })
            createdMaterialCount.value = Math.max(0, createdMaterialCount.value - 1)
            createdTaskCount.value = Math.max(0, createdTaskCount.value - job.configIds.length)
            ElMessage.error(errMsg || '发布任务创建失败，已回滚')
          }
        } finally {
          if (createQueue.value[0] === job) createQueue.value.shift()
        }
      }
    } finally {
      createDraining = false
      drainCreatePromise = null
    }
  })()
  return drainCreatePromise
}

/** 图片内容键：剥掉域名后的 query/hash，用来识别「同一张图的多条记录」 */
function normalizeImageKey(url?: string | null): string {
  const raw = String(url || '').trim()
  if (!raw) return ''
  return raw.split('?')[0].split('#')[0]
}

/**
 * 收集本次要一起删除的记录 id。
 * 同一张图在库里常有多条记录（复制副本 / 素材中心导入 / 快捷共享复用 url），
 * 只删一条，下次补货还会把兄弟记录拉回来，审核员就得再删一次。
 */
function collectSameImageIds(item: any): string[] {
  const ids = new Set<string>()
  const selfId = String(item?.id ?? '')
  if (selfId) ids.add(selfId)
  const key = normalizeImageKey(item?.url)
  if (!key) return [...ids]
  queue.value.forEach((it: any) => {
    const otherId = String(it?.id ?? '')
    if (otherId && normalizeImageKey(it?.url) === key) ids.add(otherId)
  })
  return [...ids]
}

const PUBLISH_STATUS_TEXT: Record<string, string> = {
  pending: '待发布',
  success: '已发布',
  failed: '发布失败',
  expired: '已过期'
}

interface PublishedDeleteWarningItem {
  key: string
  name: string
  platformLabel: string
  statusLabel: string
}

/**
 * 汇总待删除素材（含同图重复记录）已关联的商品发布记录。
 * 实时读取 30s 缓存或后端接口（防快速切图时异步绑定尚未返回），并合并本次会话乐观创建记录。
 */
async function collectPublishedRecordsForDelete(
  targetIds: string[]
): Promise<PublishedDeleteWarningItem[]> {
  const configNameMap = new Map<string, { name: string; platform?: string }>()
  for (const cfg of matchResult.value?.allConfigs || []) {
    configNameMap.set(String(cfg.id), { name: cfg.name, platform: cfg.platform })
  }

  const bindingsPerId = await Promise.all(
    targetIds.map((tid) => getCachedPublishBindings(tid).catch(() => [] as PublishBindingRecord[]))
  )

  const resultMap = new Map<string, PublishedDeleteWarningItem>()
  const addEntry = (
    configId: string,
    recordId: string,
    rawName?: string,
    rawPlatform?: string,
    rawStatus?: string
  ) => {
    if (rawStatus === 'deleted') return
    const key = configId || recordId
    if (!key || resultMap.has(key)) return
    const fallbackCfg = configId ? configNameMap.get(configId) : undefined
    const name = rawName || fallbackCfg?.name || (configId ? `发布配置 #${configId}` : `发布记录 #${recordId}`)
    const platform = rawPlatform || fallbackCfg?.platform || ''
    const platformLabel = platform ? formatPlatform(platform) : ''
    const statusLabel = rawStatus ? PUBLISH_STATUS_TEXT[rawStatus] || '' : '已发布'
    resultMap.set(key, {
      key,
      name,
      platformLabel: platformLabel && !name.includes(platformLabel) ? platformLabel : '',
      statusLabel
    })
  }

  bindingsPerId.forEach((records) => {
    for (const r of records) {
      addEntry(
        String(r.publishConfigId || r.publishConfig?.id || ''),
        String(r.id || ''),
        r.publishConfig?.name,
        r.publishConfig?.platform,
        r.status
      )
    }
  })

  // 合并本次快速审核刚乐观派发但尚未刷新缓存的记录
  for (const tid of targetIds) {
    const prefix = `${tid}:`
    for (const k of optimisticRecordKeys.value) {
      if (k.startsWith(prefix)) {
        const cfgId = k.slice(prefix.length)
        addEntry(cfgId, k, undefined, undefined, 'pending')
      }
    }
  }

  return [...resultMap.values()]
}

/**
 * 删除当前素材（彻底从素材库删除）。
 * 交互口径与「忽略 / 一键创建」一致：先乐观切到下一张，接口在后台飞；
 * 失败再回滚索引与计数，让审核节奏不被网络往返打断。
 * 若该素材（或同图重复记录）已关联已发布商品，则强制弹出高风险提示并禁用 Shift 跳过与回车快捷确认。
 */
async function actDelete(e?: MouseEvent | KeyboardEvent) {
  if (!current.value || deleteChecking.value || confirmOpen.value) return
  const item = current.value
  const id = String(item.id || '')
  if (!id) return

  const displayName = item.name || item.code || id
  const targetIds = collectSameImageIds(item)

  deleteChecking.value = true
  let publishedItems: PublishedDeleteWarningItem[] = []
  try {
    publishedItems = await collectPublishedRecordsForDelete(targetIds)
  } finally {
    deleteChecking.value = false
  }

  // 校验期间若用户已切走素材，中止本次删除避免删错对象
  if (String(current.value?.id || '') !== id) return

  if (publishedItems.length > 0) {
    // 已发布商品的素材：严禁 Shift 跳过，且禁用 Enter 快捷确认，必须手动点击确认
    confirmOpen.value = true
    confirmBlockEnter.value = true
    const previewList = publishedItems.slice(0, 5)
    const remainCount = publishedItems.length - previewList.length
    const dupHint = targetIds.length > 1 ? `（含同图 ${targetIds.length - 1} 条重复记录）` : ''
    const messageVNode = h('div', { class: 'pqr-del-pub-body' }, [
      h('p', { class: 'pqr-del-pub-lead' }, [
        `素材「${displayName}」${dupHint}已关联 `,
        h('strong', { class: 'pqr-del-pub-count' }, `${publishedItems.length} 项`),
        ' 已发布/待发布商品记录：'
      ]),
      h(
        'ul',
        { class: 'pqr-del-pub-list' },
        [
          ...previewList.map((rec) =>
            h('li', { key: rec.key, class: 'pqr-del-pub-item' }, [
              h('span', { class: 'pqr-del-pub-item-name' }, rec.name),
              h('span', { class: 'pqr-del-pub-item-tags' }, [
                rec.platformLabel ? h('span', { class: 'pqr-del-pub-tag' }, rec.platformLabel) : null,
                rec.statusLabel ? h('span', { class: 'pqr-del-pub-tag pqr-del-pub-tag--status' }, rec.statusLabel) : null
              ])
            ])
          ),
          remainCount > 0
            ? h('li', { class: 'pqr-del-pub-more' }, `… 等共 ${publishedItems.length} 项发布记录`)
            : null
        ]
      ),
      h(
        'p',
        { class: 'pqr-del-pub-warn' },
        '删除后会从素材库永久移除，可能影响已发布商品的溯源与后续补图。为避免误删，已禁用 Shift 跳过和 Enter 快捷确认，请确认后再点击「仍要彻底删除」。'
      )
    ])
    try {
      await ElMessageBox.confirm(messageVNode, '高风险提示：该素材已有已发布商品', {
        confirmButtonText: '仍要彻底删除',
        cancelButtonText: '取消（Esc）',
        type: 'error',
        confirmButtonClass: 'el-button--danger',
        customClass: 'pqr-delete-confirm pqr-delete-confirm--published',
        distinguishCancelAndClose: true
      })
    } catch {
      return
    } finally {
      confirmOpen.value = false
      confirmBlockEnter.value = false
    }
  } else if (!e?.shiftKey) {
    // 未发布商品的素材：保持快捷审核体验，按住 Shift 可跳过，弹窗内支持 Enter 确认 / Esc 取消
    confirmOpen.value = true
    confirmBlockEnter.value = false
    try {
      await ElMessageBox.confirm(
        `确认删除素材「${displayName}」？删除后会从素材库移除，提示：按住 Shift 可跳过本确认。`,
        '删除素材',
        {
          confirmButtonText: '确认删除（Enter）',
          cancelButtonText: '取消（Esc）',
          type: 'warning',
          confirmButtonClass: 'el-button--danger',
          // 面板 z-index 2500，MessageBox 默认 2000 出头会被盖住（看起来像点了没反应）
          customClass: 'pqr-delete-confirm',
          distinguishCancelAndClose: true
        }
      )
    } catch {
      return
    } finally {
      confirmOpen.value = false
      confirmBlockEnter.value = false
    }
  }

  // 0. 撤销 createQueue 中尚未发出请求的同素材任务，避免删图与建任务竞态
  const targetIdSet = new Set(targetIds)
  const startIdx = createDraining ? 1 : 0
  for (let i = createQueue.value.length - 1; i >= startIdx; i--) {
    const queued = createQueue.value[i]
    if (targetIdSet.has(queued.stickerId)) {
      createQueue.value.splice(i, 1)
      queued.configIds.forEach((cfgId) => {
        optimisticRecordKeys.value.delete(`${queued.stickerId}:${cfgId}`)
      })
      createdMaterialCount.value = Math.max(0, createdMaterialCount.value - 1)
      createdTaskCount.value = Math.max(0, createdTaskCount.value - queued.configIds.length)
    }
  }

  // 1. 乐观推进：立刻切下一张，审核手感不受接口耗时影响（支持连删）
  deletedCount.value++
  // 分页补偿按「记录条数」记，而不是按图片张数（同图多记录会一起删）
  deletedOffset.value += targetIds.length
  targetIds.forEach((tid) => deletedIds.value.add(tid))
  currentIndex.value++

  if (currentIndex.value >= queue.value.length && !props.hasUserSelection && !loadingBatch.value) {
    loadNextBatch()
  }

  // 2. 后台派发删除请求（含同一张图的其他记录），并登记到 pendingDeletes 供关闭时等待
  const deleteTask = deleteAssetLibrary({ ids: targetIds })
    .then(() => {
      const extra = targetIds.length > 1 ? `（含同图 ${targetIds.length - 1} 条重复记录）` : ''
      ElMessage.success({
        message: `已删除「${displayName}」${extra}`,
        duration: 1600,
        grouping: true
      })
      invalidateMaterialRelations(id)
    })
    .catch((err: any) => {
      // 3. 失败回滚：撤回计数与墓碑，并把这张素材插回队列当前位次。
      //    （连删时 currentIndex 可能已前移多次，直接回退索引会错位）
      deletedCount.value = Math.max(0, deletedCount.value - 1)
      deletedOffset.value = Math.max(0, deletedOffset.value - targetIds.length)
      targetIds.forEach((tid) => deletedIds.value.delete(tid))
      const pos = Math.min(currentIndex.value, queue.value.length)
      queue.value.splice(pos, 0, item)
      ElMessage.error(err?.message || '删除失败，素材已放回队列')
    })
    .finally(() => {
      pendingDeletes.delete(deleteTask)
    })
  pendingDeletes.add(deleteTask)
}

function restoreSkipped() {
  if (!skippedQueue.value.length) return
  queue.value.push(...skippedQueue.value)
  skippedQueue.value = []
  ElMessage.info('已将跳过的素材重新追加至队列末尾')
}

function reloadQueue() {
  initQueue()
}

async function close() {
  emit('update:visible', false)
  const inflight: Promise<unknown>[] = []
  if (drainCreatePromise) inflight.push(drainCreatePromise)
  if (pendingDeletes.size > 0) inflight.push(...pendingDeletes)
  if (inflight.length > 0) {
    await Promise.allSettled(inflight)
  }
  emit('reviewed')
}

/**
 * 点击当前打开的 MessageBox 按钮（confirm / cancel）。
 * ElMessageBox 是函数式调用、拿不到组件实例，只能按 DOM 找；
 * 可见性用 getClientRects() 判断（overlay 是 position:fixed，offsetParent 恒为 null）。
 * 按钮顺序固定：取消在前、确认在后，用下标取，避免 type / class 差异选错按钮。
 */
function clickMessageBoxButton(action: 'confirm' | 'cancel'): boolean {
  const box = Array.from(document.querySelectorAll<HTMLElement>('.el-message-box'))
    .filter((el) => el.getClientRects().length > 0)
    .pop()
  if (!box) return false
  const scope = box.querySelector<HTMLElement>('.el-message-box__btns') || box
  const btns = Array.from(scope.querySelectorAll<HTMLElement>('button'))
  if (!btns.length) return false
  const btn = action === 'confirm' ? btns[btns.length - 1] : btns[0]
  btn.click()
  return true
}

// ==================== 快捷键分发 ====================
function handleKeydown(e: KeyboardEvent) {
  if (!props.visible) return

  // 0. 删除确认框优先级最高（高于「一键创建任务」）：
  //    Enter = 确认删除，Esc = 取消（不退整页审核）。
  //    全局监听在 capture 阶段，必须在这里先拦下来，否则 Enter 会被 actCreateAndNext 抢走。
  if (confirmOpen.value) {
    if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault()
      e.stopPropagation()
      // 已发布素材的高风险确认框禁用回车快捷确认，防止 Del → Enter 肌肉记忆误删
      if (!confirmBlockEnter.value && clickMessageBoxButton('confirm')) {
        deleteEnterCooldown = Date.now() + 300
      }
      return
    }
    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      clickMessageBoxButton('cancel')
      return
    }
    // 其余按键（Delete / X / 方向键）在弹窗期间一律不响应，避免连删穿到弹窗上
    return
  }

  const activeEl = document.activeElement
  if (
    activeEl &&
    (activeEl.closest('.pqr__config-search') ||
      activeEl.tagName === 'INPUT' ||
      activeEl.tagName === 'TEXTAREA' ||
      (activeEl as HTMLElement).isContentEditable)
  ) {
    return
  }

  // 1. 退出审核 (Esc)
  if (e.key === 'Escape' || e.code === 'Escape') {
    e.preventDefault()
    close()
    return
  }

  // 加载批次中不响应其他快捷键
  if (loadingBatch.value) return

  // 1.5 快速聚焦配置搜索框 (/)
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    configSearchInputRef.value?.focus()
    return
  }

  // 1.6 数字键 1-9 快速勾选/取消对应顺位的可选配置
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && /^[1-9]$/.test(e.key)) {
    const targetNum = Number(e.key)
    for (const [cfgId, num] of shortcutIndexMap.value.entries()) {
      if (num === targetNum) {
        e.preventDefault()
        toggleConfig(cfgId)
        return
      }
    }
  }

  // 2. 一键创建选中的发布任务并看下一张：Enter / NumpadEnter
  if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault()
    // 刚在删除确认框里按过回车：300ms 内不再响应，避免长按回车连成「删完就建任务」
    if (Date.now() < deleteEnterCooldown) return
    actCreateAndNext()
    return
  }

  // 3. 删除当前素材（彻底从素材库移除）：Delete / Backspace / X
  //    放在忽略之前判断，避免被「忽略」键位吞掉
  if (
    e.code === 'Delete' ||
    e.key === 'Delete' ||
    e.code === 'Backspace' ||
    e.key === 'Backspace' ||
    e.key === 'x' ||
    e.key === 'X'
  ) {
    e.preventDefault()
    actDelete(e)
    return
  }

  // 4. 忽略 / 下一张（当前不处理，直接进入下一张素材）：
  // 覆盖：空格键(Space)、向右箭头(ArrowRight)、向右(D/d)、跳过/向下(S/s)、向下箭头(ArrowDown)、历史忽略键(A/a)
  if (
    e.code === 'Space' ||
    e.key === ' ' ||
    e.code === 'ArrowRight' ||
    e.key === 'ArrowRight' ||
    e.code === 'ArrowDown' ||
    e.key === 'ArrowDown' ||
    e.key === 'd' ||
    e.key === 'D' ||
    e.key === 's' ||
    e.key === 'S' ||
    e.key === 'a' ||
    e.key === 'A'
  ) {
    e.preventDefault()
    actSkip()
    return
  }

  // 4. 上一张（返回上一张素材）：
  // 覆盖：向左箭头(ArrowLeft)、向上箭头(ArrowUp)、向上(W/w)
  if (
    e.code === 'ArrowLeft' ||
    e.key === 'ArrowLeft' ||
    e.code === 'ArrowUp' ||
    e.key === 'ArrowUp' ||
    e.key === 'w' ||
    e.key === 'W'
  ) {
    e.preventDefault()
    actPrev()
    return
  }
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, true)
  window.removeEventListener('resize', handleResize)
})

function getMatchStatusBadgeText(item: MatchedPublishConfigItem): string {
  if (item.matchStatus === 'perfect') return '完美契合'
  if (item.matchStatus === 'qualified') return `${item.score}% 契合`
  if (item.matchStatus === 'warning') return '尺寸偏小'
  if (item.matchStatus === 'generic') return '通用'
  const diffPct = Math.round((item.ratioDiff || 0) * 100)
  return diffPct > 0 ? `偏离 ${diffPct}%` : '比例不符'
}

function formatPlatform(platform?: string): string {
  const map: Record<string, string> = {
    xiaohongshu: '小红书',
    douyin: '抖音',
    doudian: '抖店',
    kuaishou: '快手',
    taobao: '淘宝',
    pdd: '拼多多',
    temu: 'Temu',
    wechat: '微信视频号'
  }
  return platform ? map[platform] || platform : '通用'
}

/** 配置名已包含平台名时不再重复展示平台前缀，保持简洁 */
function platformPrefix(item: MatchedPublishConfigItem): string {
  if (!item.platform) return ''
  const label = formatPlatform(item.platform)
  return String(item.name || '').includes(label) ? '' : label
}
</script>

<style lang="scss" scoped>
.pqr {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  flex-direction: row;
  background: var(--app-content-bg-color, var(--el-bg-color-page));
  color: var(--el-text-color-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  user-select: none;
  overflow: hidden;
  border: none;
  outline: none;

  /* 自适应方格棋盘背景变量：日间浅色 */
  --pqr-checker-color-1: #edf1f7;
  --pqr-checker-color-2: #ffffff;

  /* 主色淡底 / 描边 / 前景：半透明叠底，深色模式自动落到深紫底，不会整块发白 */
  --pqr-primary-tint: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  --pqr-primary-border: color-mix(in srgb, var(--el-color-primary) 28%, transparent);
  --pqr-primary-on-tint: var(--el-color-primary);
  /* 移除态前景：浅色压深、深色提亮，保证在淡红底上仍有足够对比 */
  --pqr-danger-on-tint: color-mix(in srgb, var(--el-color-danger) 62%, #000000);

  /* 黑夜模式变量覆盖 */
  &.is-dark {
    --pqr-checker-color-1: #18191b;
    --pqr-checker-color-2: #101012;
    /* 深色下主色 #6900ff 偏暗，前景提亮保证可读性 */
    --pqr-primary-on-tint: color-mix(in srgb, var(--el-color-primary) 50%, #ffffff);
    --pqr-danger-on-tint: color-mix(in srgb, var(--el-color-danger) 45%, #ffffff);
  }
}

/* 全局 html.dark / body.dark 兜底覆盖 */
:global(html.dark) .pqr,
:global(html[class*="dark"]) .pqr,
:global(body.dark) .pqr {
  --pqr-checker-color-1: #18191b;
  --pqr-checker-color-2: #101012;
}

@media (prefers-color-scheme: dark) {
  :global(html:not(.light)) .pqr {
    --pqr-checker-color-1: #18191b;
    --pqr-checker-color-2: #101012;
  }
}

/* ================= 左侧大图展示与沉浸舞台 ================= */
.pqr__stage-wrap {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  position: relative;
  min-width: 0;
  overflow: hidden;
  background-image: repeating-conic-gradient(
      var(--pqr-checker-color-1, #edf1f7) 0% 25%,
      var(--pqr-checker-color-2, #ffffff) 0% 50%
    );
  background-size: 20px 20px;
  background-position: 50% 50%;
  transition: background-image 0.2s ease;
}

/* 极简悬浮顶条：无实底边框，浮动毛玻璃轻量控件 */
.pqr__floating-bar {
  position: absolute;
  top: 14px;
  left: 18px;
  right: 18px;
  z-index: 2005;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  pointer-events: none;
}

.pqr__floating-left,
.pqr__floating-right {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 6px 14px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--el-bg-color) 84%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid var(--el-border-color-extra-light);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
}

.pqr__floating-left {
  flex-wrap: wrap;
  row-gap: 6px;
}

.pqr__floating-right {
  flex-shrink: 0;
  margin-left: auto;
}

.pqr__floating-progress,
.pqr__floating-badge,
.pqr__stat-item,
.pqr__mode-tab {
  white-space: nowrap;
}

.pqr__floating-progress {
  font-size: 13px;
  font-weight: 700;
  color: var(--pqr-primary-on-tint);
  font-variant-numeric: tabular-nums;
}

.pqr__floating-badge {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.pqr__mode-segmented {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.pqr__mode-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: color 0.14s ease;
  white-space: nowrap;
  user-select: none;

  &:hover {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    color: var(--pqr-primary-on-tint);
    font-weight: 600;
  }
}

.pqr__refresh-batch-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: color 0.14s ease;

  &:hover:not(:disabled) {
    color: var(--pqr-primary-on-tint);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

/* ================= 筛选触发按钮与计数 ================= */
.pqr__filter-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: color 0.14s ease;
  user-select: none;

  &:hover,
  &.is-open {
    color: var(--el-text-color-primary);
  }

  &.has-active {
    color: var(--pqr-primary-on-tint);
    font-weight: 600;
  }
}

.pqr__filter-count-badge {
  font-size: 11px;
  font-weight: 700;
  color: var(--pqr-primary-on-tint);
}

/* ================= 活跃过滤标签快速指示条 ================= */
.pqr__active-tags {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.pqr__active-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  background: transparent;
  color: var(--pqr-primary-on-tint);
  border: none;
  padding: 0;
  cursor: pointer;
  transition: color 0.14s ease;
  white-space: nowrap;

  &:hover {
    color: var(--pqr-danger-on-tint);
  }
}

.pqr__active-tag-close {
  font-size: 10px;
}

.pqr__clear-all-link {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 0 2px;
  white-space: nowrap;

  &:hover {
    color: var(--el-color-danger);
    text-decoration: underline;
  }
}

/* ================= 筛选面板样式 ================= */
.pqr-filter-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--el-text-color-primary);
}

.pqr-filter-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding-bottom: 10px;
}

.pqr-filter-header-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pqr-filter-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.pqr-filter-subtitle {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.pqr-filter-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pqr-filter-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.pqr-filter-val-hint {
  font-size: 11px;
  font-weight: normal;
  color: var(--el-color-primary);
}

.pqr-filter-clear-inherited {
  margin-left: auto;
  padding: 0;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: none;
  border: none;
  cursor: pointer;

  &:hover {
    color: var(--el-color-primary);
  }
}

.pqr-filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pqr-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  cursor: pointer;
  transition: all 0.14s ease;
  user-select: none;
  white-space: nowrap;

  &:hover {
    color: var(--pqr-primary-on-tint);
    border-color: var(--pqr-primary-border);
    background: var(--pqr-primary-tint);
  }

  &.is-active {
    color: var(--pqr-primary-on-tint);
    background: var(--pqr-primary-tint);
    border-color: var(--el-color-primary);
    font-weight: 600;
  }
}

.pqr-chip-sub {
  font-size: 10px;
  opacity: 0.65;
  margin-left: 1px;
}

.pqr-chip-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;

  &--cutout {
    background: #10b981;
  }

  &--bg {
    background: #3b82f6;
  }
}

.pqr-filter-custom-time {
  margin-top: 4px;
}

.pqr-filter-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 12px;
  margin-top: 2px;
}

.pqr-filter-tips {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.pqr-filter-btns {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pqr__stats {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 0 4px;
}

.pqr__stat-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.pqr__stat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;

  &--create {
    background: var(--el-color-success);
  }

  &--skip {
    background: var(--el-text-color-placeholder);
  }

  &--delete {
    background: var(--el-color-danger);
  }
}

.pqr__stat-name {
  color: var(--el-text-color-secondary);
}

.pqr__stat-val {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.pqr__stat-sub {
  font-size: 11px;
  color: var(--el-color-success);
}

.pqr__stat-divider {
  color: var(--el-border-color-lighter);
}

.pqr__ops-divider {
  width: 1px;
  height: 14px;
  background: var(--el-border-color-lighter);
}

.pqr__text-btn {
  background: none;
  border: none;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  padding: 3px 6px;
  border-radius: 4px;
  transition: all 0.15s ease;

  &:hover {
    color: var(--el-color-primary);
    background: var(--el-fill-color-light);
  }
}

.pqr__floating-close {
  background: none;
  border: none;
  color: var(--el-text-color-secondary);
  font-size: 16px;
  padding: 4px;
  border-radius: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;

  &:hover {
    color: var(--el-text-color-primary);
    background: var(--el-fill-color-light);
  }
}

.pqr__stage-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  max-width: min(calc(100% - 90px), 1100px);
  max-height: 100%;
  gap: 12px;
  padding: 56px 20px 65px;
}

.pqr__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: zoom-in;
}

.pqr__image {
  max-width: min(calc(100vw - 440px - 80px), 1100px);
  max-height: calc(100vh - 160px);
  object-fit: contain;
  border: none;
  background: transparent;
  transition: opacity 0.12s ease;

  &.is-pending {
    opacity: 0.88;
  }
}

.pqr__deck-loading-dot {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pqr-primary-on-tint);
  animation: pqrDeckPulse 0.9s infinite alternate;
  pointer-events: none;
  z-index: 10;
}

/* ================= 配置裁剪预览 ================= */
.pqr__crop-wrap {
  position: absolute;
  inset: 0;
  z-index: 20;
  pointer-events: none;
}

/* 遮罩块：半透明黑色覆盖被裁掉的区域 */
.pqr__crop-mask {
  position: absolute;
  background: rgba(0, 0, 0, 0.85);
}

/* 裁剪框：蓝色高亮边框 */
.pqr__crop-frame {
  position: absolute;
  border: 1px solid var(--el-color-primary);
  border-radius: 2px;
  box-sizing: border-box;
  transition: left 0.12s ease, top 0.12s ease, width 0.12s ease, height 0.12s ease;
}

.pqr__crop-box {
  position: absolute;
  top: -28px;
  left: -1px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 3px;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 11px;
  line-height: 1;
  font-weight: 500;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
}

.pqr__crop-label {
  letter-spacing: 0.3px;
}

.pqr__crop-sub {
  opacity: 0.78;
  font-size: 10px;
}

@keyframes pqrDeckPulse {
  from {
    opacity: 0.25;
    transform: scale(0.85);
  }
  to {
    opacity: 1;
    transform: scale(1.15);
  }
}

/* 图片下方：纯文字信息行 */
.pqr__image-info-bar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  max-width: 100%;
  gap: 12px;
  padding: 0;
  font-size: 12px;
}

.pqr__info-name {
  max-width: 220px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pqr__info-pill {
  display: inline-flex;
  align-items: center;
  padding: 0;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;

  &--highlight {
    color: var(--pqr-primary-on-tint);
    font-weight: 600;
  }

  &--published {
    padding: 1px 7px;
    border-radius: 999px;
    color: var(--el-color-warning-dark-2, #b88230);
    background: color-mix(in srgb, var(--el-color-warning) 14%, transparent);
    border: 1px solid color-mix(in srgb, var(--el-color-warning) 35%, transparent);
    font-weight: 600;
  }

  &--folder {
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &--copyable {
    border: none;
    background: transparent;
    cursor: pointer;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 0.15s ease;

    &:hover {
      color: var(--el-color-primary);
    }
  }
}

.pqr__info-hint {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  margin-left: 2px;
}

/* 翻页按钮：固定在舞台左右两侧安全距离 */
.pqr__nav-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: transparent;
  border: none;
  color: var(--el-text-color-regular);
  font-size: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 15;
  transition: color 0.15s ease;

  &:hover {
    color: var(--pqr-primary-on-tint);
  }

  &--prev {
    left: 20px;
  }

  &--next {
    right: 20px;
  }
}


.pqr__empty {
  text-align: center;
  max-width: 420px;
  padding: 24px;
}

.pqr__empty-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}

.pqr__empty-desc {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

/* ================= 右侧面板（现代极简扁平设计） ================= */
.pqr__side {
  width: 440px;
  flex-shrink: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  position: relative;
  background: var(--app-content-surface-color, var(--el-bg-color));
  border-left: 1px solid var(--app-content-border-color, var(--el-border-color-lighter));
  box-sizing: border-box;
}

.pqr__side-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 10px;
}

.pqr__side-title-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.pqr__side-title {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--el-text-color-primary);
}

.pqr__header-summary {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.pqr__side-close {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 15px;
  position: relative;
  z-index: 2005;
  transition: color 0.14s ease, background-color 0.14s ease;

  &:hover {
    color: var(--el-text-color-primary);
    background: var(--el-fill-color-light);
  }
}

/* 紧凑工具区：搜索 + 单行合体控制条 */
.pqr__side-toolbar {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 20px 12px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}

.pqr__config-search {
  display: flex;
  height: 36px;
  padding: 0 10px;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 8px;
  transition: border-color 0.14s ease, background-color 0.14s ease;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;

  &:focus-within {
    background: var(--el-bg-color);
    border-color: var(--pqr-primary-on-tint);
  }

  input {
    width: 100%;
    min-width: 0;
    padding: 0;
    font: inherit;
    font-size: 13px;
    color: var(--el-text-color-primary);
    background: transparent;
    border: none;
    outline: none;

    &::placeholder {
      color: var(--el-text-color-placeholder);
    }

    &::-webkit-search-cancel-button {
      appearance: none;
    }
  }
}

.pqr__config-search-icon {
  flex-shrink: 0;
  font-size: 14px;
  color: var(--el-text-color-placeholder);
}

.pqr__search-kbd {
  flex-shrink: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  padding: 0 4px;
}

.pqr__config-search-clear {
  display: inline-flex;
  width: 22px;
  height: 22px;
  padding: 0;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 4px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  font-size: 12px;

  &:hover {
    color: var(--el-text-color-primary);
  }
}

/* 单行合体控制条：左视图、右批量操作 */
.pqr__side-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.pqr__side-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
}

.pqr__side-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.14s ease, background-color 0.14s ease;
  white-space: nowrap;

  em {
    font-style: normal;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    opacity: 0.72;
  }

  &:hover:not(.is-active) {
    color: var(--el-text-color-primary);
    background: var(--el-fill-color-lighter);
  }

  &.is-active {
    color: var(--pqr-primary-on-tint);
    background: var(--pqr-primary-tint);
    font-weight: 600;

    em {
      opacity: 1;
    }
  }
}

.pqr__side-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.pqr__action-link {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.14s ease;
  white-space: nowrap;

  &:hover:not(:disabled) {
    color: var(--pqr-primary-on-tint);
  }

  &:disabled {
    opacity: 0.38;
    cursor: not-allowed;
  }

  &--muted:hover:not(:disabled) {
    color: var(--el-text-color-primary);
  }
}

/* 配置滚动区：无框留白扁平列表 + 细滚动条 */
.pqr__config-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px 18px;
  scrollbar-width: thin;
  scrollbar-color: var(--el-border-color) transparent;

  &::-webkit-scrollbar {
    width: 5px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: color-mix(in srgb, var(--el-text-color-placeholder) 30%, transparent);
    border-radius: 999px;

    &:hover {
      background: color-mix(in srgb, var(--el-text-color-placeholder) 55%, transparent);
    }
  }
}

/* 极简静音分组标题 */
.pqr__config-section {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  padding: 16px 10px 6px;
  background: transparent;
  border: none;
  cursor: pointer;
  color: var(--el-text-color-placeholder);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-align: left;
  transition: color 0.14s ease;

  &:hover {
    color: var(--el-text-color-secondary);
  }

  &.is-collapsed .pqr__section-arrow {
    transform: rotate(-90deg);
  }

  &--static {
    cursor: default;

    &:hover {
      color: var(--el-text-color-placeholder);
    }
  }
}

.pqr__section-arrow {
  font-size: 11px;
  transition: transform 0.16s ease;
}

/* ---------- 现代极简扁平配置行：无外框、无分割线、留白呼吸感 ---------- */
.pqr__config-row {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 11px 10px;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, opacity 0.14s ease;

  &:hover {
    background: var(--el-fill-color-lighter);

    .pqr__copy-btn {
      opacity: 1;
    }
  }

  /* 选中态：柔和主色浅底 + 主色名称 */
  &.is-selected {
    background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);

    &:hover {
      background: color-mix(in srgb, var(--el-color-primary) 11%, transparent);
    }

    .pqr__check {
      background: var(--el-color-primary);
      border-color: var(--el-color-primary);
      color: #fff;
    }

    .pqr__config-name {
      color: var(--pqr-primary-on-tint);
      font-weight: 600;
    }
  }

  /* 已发布态：轻柔弱化 */
  &.is-published {
    cursor: default;
    opacity: 0.56;

    .pqr__config-name {
      color: var(--el-text-color-secondary);
      font-weight: 400;
    }

    &:hover {
      background: transparent;
    }
  }

  /* 不匹配且未选：自然降权，悬停清晰 */
  &.is-mismatch:not(.is-selected) {
    opacity: 0.72;

    &:hover {
      opacity: 1;
    }
  }
}

.pqr__check {
  flex-shrink: 0;
  width: 17px;
  height: 17px;
  margin-top: 2px;
  border-radius: 5px;
  border: 1.5px solid var(--el-border-color);
  background: transparent;
  color: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.14s ease, border-color 0.14s ease;

  &.is-published {
    border-radius: 50%;
    background: var(--el-color-success);
    border-color: var(--el-color-success);
    color: #fff;
  }
}

.pqr__config-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.pqr__config-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

/* 名称完整展示，自动换行绝不截断，支持直接划选复制 */
.pqr__config-name {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.45;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
  white-space: normal;
  word-break: break-word;
  user-select: text;
  cursor: text;
}

.pqr__row-right {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-top: 1px;
}

.pqr__row-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-light);
  line-height: 1;
}

/* 比例纯文字：等宽对齐，按形态配色 */
.pqr__ratio-text {
  font-size: 11.5px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  white-space: nowrap;

  &--portrait {
    color: #7c3aed;
  }
  &--landscape {
    color: #0d9488;
  }
  &--square {
    color: #0284c7;
  }
  &--generic {
    color: #d97706;
  }
  &--mismatch {
    opacity: 0.6;
  }
}

:global(html.dark) .pqr__ratio-text--portrait,
:global(html[class*="dark"]) .pqr__ratio-text--portrait {
  color: #c4b5fd;
}

:global(html.dark) .pqr__ratio-text--landscape,
:global(html[class*="dark"]) .pqr__ratio-text--landscape {
  color: #5eead4;
}

:global(html.dark) .pqr__ratio-text--square,
:global(html[class*="dark"]) .pqr__ratio-text--square {
  color: #7dd3fc;
}

:global(html.dark) .pqr__ratio-text--generic,
:global(html[class*="dark"]) .pqr__ratio-text--generic {
  color: #fcd34d;
}

/* 悬停显现的一键复制按钮：静默态完全隐藏，保持列表零噪点 */
.pqr__copy-btn {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--el-text-color-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.14s ease, color 0.14s ease, background-color 0.14s ease;

  &:hover {
    color: var(--pqr-primary-on-tint);
    background: var(--el-fill-color);
  }

  &.is-copied {
    opacity: 1;
    color: var(--el-color-success);
  }
}

/* 第二行元数据：去杂乱中点，靠舒适间距自然分组 */
.pqr__config-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  line-height: 1.35;
  user-select: text;
}

.pqr__score-text {
  font-weight: 500;

  &--perfect {
    color: var(--el-color-success);
  }

  &--qualified {
    color: var(--pqr-primary-on-tint);
  }

  &--warning {
    color: var(--el-color-warning);
  }

  &--generic {
    color: var(--el-text-color-secondary);
  }

  &--mismatch {
    color: var(--el-text-color-placeholder);
  }

  &--published {
    color: var(--el-color-success);
  }
}

.pqr__spec-text {
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.pqr__meta-platform {
  color: var(--el-text-color-placeholder);
}

.pqr__side-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 56px 20px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.pqr__side-empty-text {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.pqr__side-empty-btn {
  padding: 5px 14px;
  border-radius: 6px;
  border: none;
  background: var(--pqr-primary-tint);
  color: var(--pqr-primary-on-tint);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.14s ease;

  &:hover {
    opacity: 0.85;
  }
}

/* 侧边栏底部提交区 */
.pqr__side-footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 20px 18px;
  border-top: 1px solid var(--el-border-color-extra-light);
  background: var(--app-content-surface-color, var(--el-bg-color));
}

.pqr__hidden-warn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-color-warning);
  background: color-mix(in srgb, var(--el-color-warning) 10%, transparent);
}

.pqr__hidden-warn-btn {
  flex-shrink: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.pqr__create-pending {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.pqr__submit {
  width: 100%;
  height: 42px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 600;
}

.pqr__kbd-hint {
  margin-left: 8px;
  font-size: 11px;
  font-weight: 500;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: rgba(255, 255, 255, 0.78);
}

/* ================= 底部极简浮动 Dock ================= */
.pqr__dock {
  position: absolute;
  bottom: 16px;
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
  pointer-events: none;
  z-index: 10;
}

.pqr__dock-capsule {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--el-bg-color) 88%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid var(--el-border-color-lighter);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.08);
}

.pqr__dock-btn {
  background: none;
  border: none;
  height: 32px;
  padding: 0 11px;
  border-radius: 999px;
  color: var(--el-text-color-regular);
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: color 0.12s ease, background-color 0.12s ease;

  &:hover:not(:disabled) {
    color: var(--el-text-color-primary);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &--primary {
    background: var(--el-color-primary);
    color: #ffffff;

    &:hover:not(:disabled) {
      background: var(--el-color-primary-light-3);
      color: #ffffff;
    }
  }

  /* 删除：危险操作走红色文字，hover 才有淡红底，避免误点 */
  &--danger {
    color: var(--el-color-danger);

    &:hover:not(:disabled) {
      color: var(--el-color-danger);
      background: var(--el-color-danger-light-9);
    }
  }
}

.pqr__dock-kbd {
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  padding: 0;
  background: transparent;
  color: var(--el-text-color-regular);
  border: none;

  &--primary {
    color: rgba(255, 255, 255, 0.78);
  }

  &--danger {
    color: var(--el-color-danger);
    opacity: 0.7;
  }
}

.pqr__dock-sep {
  width: 1px;
  height: 16px;
  background: var(--el-border-color-lighter);
  margin: 0 2px;
}

/* ── 平板：侧栏收窄，仍保持左右分栏 ── */
@media (width <= 1100px) {
  .pqr__side {
    width: 390px;
  }

  .pqr__stat-name {
    display: none;
  }

  .pqr__image {
    max-width: min(calc(100vw - 390px - 60px), 1100px);
  }
}

/* ── 移动端：上下分栏，图片在上、配置面板贴底 ── */
@media (width <= 768px) {
  .pqr {
    flex-direction: column;
  }

  .pqr__stage-wrap {
    flex: 1 1 auto;
    min-height: 0;
  }

  .pqr__floating-bar {
    top: 10px;
    left: 10px;
    right: 10px;
    gap: 8px;
  }

  .pqr__floating-left,
  .pqr__floating-right {
    gap: 8px;
  }

  .pqr__floating-badge {
    display: none;
  }

  .pqr__stats {
    gap: 6px;
  }

  .pqr__stat-name {
    display: none;
  }

  .pqr__nav-arrow {
    display: none;
  }

  .pqr__stage-container {
    padding: 44px 12px 56px;
  }

  .pqr__image {
    max-width: calc(100vw - 28px);
    max-height: calc(54vh - 132px);
  }

  .pqr__image-info-bar {
    flex-wrap: wrap;
    justify-content: center;
    max-width: calc(100vw - 24px);
    gap: 4px 10px;
  }

  .pqr__info-hint {
    display: none;
  }

  .pqr__side {
    width: 100%;
    height: 46vh;
    flex: 0 0 auto;
    border-left: none;
    border-top: 1px solid var(--app-content-border-color, var(--el-border-color-lighter));
  }

  .pqr__side-header {
    padding: 10px 14px 6px;
  }

  .pqr__side-toolbar {
    padding: 0 14px 8px;
    gap: 6px;
  }

  .pqr__config-scroll {
    padding: 8px 14px 10px;
  }

  .pqr__config-search input {
    font-size: 16px;
  }

  .pqr__search-kbd,
  .pqr__row-kbd {
    display: none;
  }

  .pqr__copy-btn {
    opacity: 0.75;
  }

  .pqr__side-footer {
    padding: 8px 14px max(10px, env(safe-area-inset-bottom));
  }

  .pqr__dock {
    bottom: max(10px, env(safe-area-inset-bottom));
    padding: 0 10px;
    box-sizing: border-box;
  }

  .pqr__dock-capsule {
    width: 100%;
    max-width: 440px;
    justify-content: space-between;
    gap: 2px;
  }

  .pqr__dock-btn {
    flex: 1 1 0;
    min-width: 0;
    padding: 0 8px;
    justify-content: center;
    font-size: 12px;
  }

  .pqr__dock-kbd {
    display: none;
  }
}
</style>

<!-- 筛选浮层被 teleport 到 body，需非 scoped 规则收窄宽度 -->
<style lang="scss">
@media (width <= 768px) {
  .pqr-filter-popover.el-popover.el-popper {
    width: calc(100vw - 24px) !important;
    max-width: calc(100vw - 24px) !important;
  }
}
</style>

<!-- 快速审核面板 z-index 2500，Element Plus 弹层起步 2000 会被面板整体盖住：
     确认框 / toast 弹了也看不见，表现为「点了没反应」。
     用 :has 精确抬升删除确认框；toast 全局抬到面板之上（消息本就应置顶）。 -->
<style lang="scss">
.el-overlay:has(.pqr-delete-confirm) {
  z-index: 2600 !important;
}

.pqr-delete-confirm--published {
  width: 480px !important;
  max-width: calc(100vw - 32px) !important;
}

.pqr-del-pub-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}

.pqr-del-pub-lead {
  margin: 0;
  color: var(--el-text-color-primary);
}

.pqr-del-pub-count {
  color: var(--el-color-danger);
  font-weight: 700;
}

.pqr-del-pub-list {
  list-style: none;
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pqr-del-pub-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
}

.pqr-del-pub-item-name {
  color: var(--el-text-color-primary);
  font-weight: 500;
  word-break: break-word;
}

.pqr-del-pub-item-tags {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.pqr-del-pub-tag {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);

  &--status {
    color: var(--el-color-success);
    border-color: color-mix(in srgb, var(--el-color-success) 35%, transparent);
    background: color-mix(in srgb, var(--el-color-success) 10%, transparent);
  }
}

.pqr-del-pub-more {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pqr-del-pub-warn {
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-danger);
  background: color-mix(in srgb, var(--el-color-danger) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--el-color-danger) 24%, transparent);
}

.el-message {
  z-index: 2700 !important;
}
</style>
