<template>
  <ContentWrap :plain="true">
    <el-tabs v-model="activeMainTab" class="crawler-module-tabs">
      <el-tab-pane label="采集素材" name="material">
    <ListPageLayout class="crawler-material-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--base" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item label="按名称搜索">
                  <el-input
                    v-model="queryParams.imageName"
                    size="small"
                    placeholder="请输入图片名称"
                    clearable
                    @change="(val) => { if (!val) getList(); }"
                    @keyup.enter="getList"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="3">
                <el-form-item label="ID精确查询">
                  <el-input
                    v-model="queryParams.id"
                    size="small"
                    placeholder="请输入ID"
                    clearable
                    @change="(val) => { if (!val) getList(); }"
                    @keyup.enter="getList"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item label="图片链接">
                  <el-input
                    v-model="queryParams.url"
                    size="small"
                    placeholder="请输入完整图片URL"
                    clearable
                    @change="(val) => { if (!val) getList(); }"
                    @keyup.enter="getList"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item label="排序">
                  <el-select
                    v-model="queryParams.sortingFields"
                    size="small"
                    placeholder="请选择排序方式"
                    @change="getList"
                  >
                    <el-option label="创建时间倒序" value="createTime DESC" />
                    <el-option label="创建时间正序" value="createTime ASC" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item label="后缀">
                  <el-select
                    v-model="queryParams.suffix"
                    size="small"
                    placeholder="请选择后缀"
                    clearable
                    @change="getList"
                  >
                    <el-option label="全部" value="" />
                    <el-option label="jpg" value="jpg" />
                    <el-option label="jpeg" value="jpeg" />
                    <el-option label="png" value="png" />
                    <el-option label="gif" value="gif" />
                    <el-option label="webp" value="webp" />
                    <el-option label="svg" value="svg" />
                    <el-option label="bmp" value="bmp" />
                    <el-option label="tiff" value="tiff" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item label="时间范围">
                  <DateRangePicker
                    @change="
                      (val) => {
                        queryParams.startTime = val.start;
                        queryParams.endTime = val.end;
                        getList();
                      }
                    "
                  />
                </el-form-item>
              </el-col>
            </el-row>

            <!-- 第二行：比例搜索 + 抠图筛选 -->
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--xs" :xs="24" :sm="12" :md="8" :lg="3">
                <el-form-item label="是否抠图">
                  <el-select
                    v-model="queryParams.isCutout"
                    size="small"
                    placeholder="全部"
                    clearable
                    @change="handleFilterChange"
                  >
                    <el-option label="全部" value="" />
                    <el-option label="是" :value="true" />
                    <el-option label="否" :value="false" />
                  </el-select>
                </el-form-item>
              </el-col>

              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="16" :lg="9">
                <el-form-item label="尺寸形状（比例）">
                  <el-select
                    v-model="queryParams.sizeShape"
                    size="small"
                    placeholder="请选择尺寸形状，可多选"
                    clearable
                    multiple
                    collapse-tags
                    collapse-tags-tooltip
                    class="size-shape-select"
                    popper-class="crawler-size-shape-dropdown"
                    @change="handleFilterChange"
                  >
                    <el-option-group label="正方图">
                      <el-option
                        v-for="config in sizeShapeGroups.square"
                        :key="config.key"
                        :value="config.key"
                        :label="getFullLabel(config)"
                      >
                        <div class="size-option">
                          <div
                            class="size-thumb"
                            :style="{
                              width: `${config.thumbWidth}px`,
                              height: `${config.thumbHeight}px`,
                              background: `linear-gradient(135deg, color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 15%, transparent) 0%, color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 25%, transparent) 100%)`,
                              borderColor: `color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 40%, transparent)`,
                            }"
                          ></div>
                          <span class="size-label">{{ config.label }} ({{ config.ratio }})</span>
                          <span class="size-key">[{{ config.key }}]</span>
                        </div>
                      </el-option>
                    </el-option-group>
                    <el-option-group label="横图（宽 > 高）">
                      <el-option
                        v-for="config in sizeShapeGroups.landscape"
                        :key="config.key"
                        :value="config.key"
                        :label="getFullLabel(config)"
                      >
                        <div class="size-option">
                          <div
                            class="size-thumb"
                            :style="{
                              width: `${config.thumbWidth}px`,
                              height: `${config.thumbHeight}px`,
                              background: `linear-gradient(135deg, color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 15%, transparent) 0%, color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 25%, transparent) 100%)`,
                              borderColor: `color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 40%, transparent)`,
                            }"
                          ></div>
                          <span class="size-label">{{ config.label }} ({{ config.ratio }})</span>
                          <span class="size-key">[{{ config.key }}]</span>
                        </div>
                      </el-option>
                    </el-option-group>
                    <el-option-group label="竖图（高 > 宽）">
                      <el-option
                        v-for="config in sizeShapeGroups.portrait"
                        :key="config.key"
                        :value="config.key"
                        :label="getFullLabel(config)"
                      >
                        <div class="size-option">
                          <div
                            class="size-thumb"
                            :style="{
                              width: `${config.thumbWidth}px`,
                              height: `${config.thumbHeight}px`,
                              background: `linear-gradient(135deg, color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 15%, transparent) 0%, color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 25%, transparent) 100%)`,
                              borderColor: `color-mix(in srgb, ${SIZE_SHAPE_GROUP_COLORS[config.group]} 40%, transparent)`,
                            }"
                          ></div>
                          <span class="size-label">{{ config.label }} ({{ config.ratio }})</span>
                          <span class="size-key">[{{ config.key }}]</span>
                        </div>
                      </el-option>
                    </el-option-group>
                  </el-select>
                </el-form-item>
              </el-col>

              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item label="精确比例">
                  <el-popover
                    v-model:visible="customRatioPopoverVisible"
                    placement="bottom-start"
                    :width="320"
                    trigger="click"
                    popper-class="crawler-ratio-popover"
                  >
                    <template #reference>
                      <el-button
                        size="small"
                        :type="hasCustomAspectRatio ? 'primary' : 'default'"
                        :plain="!hasCustomAspectRatio"
                        class="custom-ratio-trigger-btn"
                        :title="customAspectRatioBadgeText"
                      >
                        <el-icon><Operation /></el-icon>
                        <span class="custom-ratio-btn-text">{{ customAspectRatioBadgeText }}</span>
                        <el-icon
                          v-if="hasCustomAspectRatio"
                          class="custom-ratio-close-icon"
                          @click.stop="clearCustomAspectRatio"
                        >
                          <Close />
                        </el-icon>
                      </el-button>
                    </template>

                    <div class="custom-ratio-popover-body">
                      <div class="ratio-presets">
                        <span
                          v-for="preset in COMMON_ASPECT_RATIOS"
                          :key="preset.label"
                          class="ratio-preset-chip"
                          :class="{ 'is-active': customRatioInput === preset.label }"
                          :title="preset.name"
                          @click="selectPresetRatio(preset)"
                        >
                          {{ preset.label }}
                        </span>
                      </div>

                      <div class="ratio-input-row">
                        <el-input
                          v-model="customRatioInput"
                          size="small"
                          placeholder="输入比例，如 0.7、16:9"
                          clearable
                          class="ratio-input"
                          @keyup.enter="applyCustomAspectRatio"
                        />
                        <el-select
                          v-model="customRatioTolerance"
                          size="small"
                          class="tolerance-select"
                          popper-class="ratio-tolerance-dropdown"
                          :teleported="false"
                        >
                          <el-option
                            v-for="opt in TOLERANCE_OPTIONS"
                            :key="opt.value"
                            :label="opt.label"
                            :value="opt.value"
                          />
                        </el-select>
                      </div>

                      <div v-if="parsedCustomRatio !== null && customRatioRange" class="ratio-preview-line">
                        <span class="preview-value">{{ parsedCustomRatio }}</span>
                        <span class="preview-range">
                          [{{ customRatioRange.min }} ~ {{ customRatioRange.max }}]
                        </span>
                      </div>
                      <div v-else-if="customRatioInput.trim()" class="ratio-hint-line is-error">
                        无效比例，支持 0.7、1.2、16:9、3:4
                      </div>
                      <div v-else class="ratio-hint-line">支持小数或比例格式</div>

                      <div class="custom-ratio-footer">
                        <el-button
                          size="small"
                          link
                          :disabled="!customRatioInput && !hasCustomAspectRatio"
                          @click="clearCustomAspectRatio"
                        >
                          清空
                        </el-button>
                        <el-button
                          size="small"
                          type="primary"
                          :disabled="parsedCustomRatio === null"
                          @click="applyCustomAspectRatio"
                        >
                          应用
                        </el-button>
                      </div>
                    </div>
                  </el-popover>
                </el-form-item>
              </el-col>

              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item label="像素尺寸">
                  <ImageSizeFilter v-model="sizeFilter" @change="handleFilterChange" />
                </el-form-item>
              </el-col>
            </el-row>
            <div class="list-page-search-form__actions">
              <el-switch
                v-model="randomSort"
                size="small"
                active-text="随机顺序"
                class="random-sort-switch"
                title="打乱审核顺序（每次开启重新洗牌，同一次内翻页顺序稳定）"
                @change="toggleRandomSort"
              />
              <el-button size="small" type="primary" :icon="Search" :loading="loading" @click="getList">搜索</el-button>
              <el-button
                size="small"
                class="quick-review-btn"
                :icon="Aim"
                :disabled="!total"
                title="全屏逐张审核：入库 / 删除 / 忽略"
                @click="quickReviewVisible = true"
              >
                快捷审核
              </el-button>
              <el-button
                size="small"
                type="success"
                :icon="Upload"
                @click="handleBatchImport"
                :loading="importLoading"
                :disabled="!canBatchImport"
                :title="!ids.length ? '请选择要入库的数据' : ''"
              >
                批量入库({{ ids.length }})
              </el-button>
              <el-button size="small" @click="handleMultiDownload">下载 ({{ ids.length }})</el-button>
              <el-button size="small" type="danger" :icon="Delete" @click="handleDelete(null)">
                批量删除({{ ids.length }})
              </el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #table>
        <div class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat">
          <div class="list-page-table-panel__body">
            <div class="content-container" :style="{ width: '100%' }">
        <div class="common-table">
          <vxe-grid
            ref="gridRef"
            v-bind="gridOptions"
            :max-height="maxHeight"
            :data="dataSource"
            :loading="loading"
            @checkbox-change="checkboxChange"
            @checkbox-all="checkboxAllChange"
          >
            <template #previewDefaultSlot="{ row }">
              <div class="material-thumb png-checker-bg">
                <img
                  v-if="row.url && !row._thumbError"
                  :key="`${row.id}_p${queryParams.currentPage}`"
                  :src="getFastPreviewImageUrl(row.url, { width: 160 })"
                  :alt="row.name || '素材图片'"
                  class="material-thumb__img"
                  loading="lazy"
                  decoding="async"
                  @error="row._thumbError = true"
                  @click="openImagePreview(row.url, row.name)"
                />
                <span v-else class="material-thumb__empty">无图片</span>
              </div>
            </template>
            <template #dimensionSlot="{ row }">
              <span v-if="row.width && row.height" class="dimension-cell">
                {{ row.width }} × {{ row.height }}
                <span v-if="row.aspectRatio" class="dimension-cell__ratio">
                  ({{ Number(row.aspectRatio).toFixed(2) }})
                </span>
              </span>
              <span v-else>-</span>
            </template>
            <template #fileSizeSlot="{ row }">
              <span>{{ row.fileSize ? formatFileSize(row.fileSize) : "-" }}</span>
            </template>
            <template #cutoutSlot="{ row }">
              <el-tag
                :type="row.isCutout ? 'success' : 'info'"
                effect="plain"
                size="small"
                class="table-status-tag"
              >
                {{ row.isCutout ? "是" : "否" }}
              </el-tag>
            </template>
            <template #operationDefaultSlot="{ row }">
              <div class="flex items-center">
                <el-dropdown :persistent="false"
                  trigger="click"
                  @command="(command) => handleOperationCommand(command, row)"
                  class="operation-dropdown"
                >
                  <el-button type="primary" link size="small" class="operation-trigger-button">
                    操作
                  </el-button>
                  <template #dropdown>
                    <el-dropdown-menu class="operation-menu-compact">
                      <el-dropdown-item command="edit">
                        <el-icon><Edit /></el-icon>
                        <span>编辑</span>
                      </el-dropdown-item>
                      <el-dropdown-item command="download">
                        <el-icon><Download /></el-icon>
                        <span>下载</span>
                      </el-dropdown-item>
                      <el-dropdown-item command="import">
                        <el-icon><Upload /></el-icon>
                        <span>入库</span>
                      </el-dropdown-item>
                      <el-dropdown-item
                        command="delete"
                        divided
                        class="operation-menu-item--danger">
                        <el-icon><Delete /></el-icon>
                        <span>删除</span>
                      </el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
            </template>
            <template #idSlot="{ row }">
              <span style=" font-size: 12px;color: #999">{{ row.id }}</span>
            </template>
            <template #suffixSlot="{ row }">
              <el-tag :type="getSuffixTagType(row.suffix)" size="small">{{
                row.suffix || "-"
              }}</el-tag>
            </template>
            <template #originUrlSlot="{ row }">
              <div v-if="row.originUrl" class="origin-url-cell">
                <img decoding="async"
                  :key="`${row.id}_origin_p${queryParams.currentPage}`"
                  :src="row.originUrl"
                  :alt="row.name || '原始图片'"
                  class="origin-url-cell__img png-checker-bg"
                  loading="lazy"
                  @click="openImagePreview(row.originUrl, row.name)"
                />
                <el-link
                  :href="row.originUrl"
                  target="_blank"
                  type="primary"
                  underline="never"
                  class="origin-url-cell__link"
                >
                  {{
                    row.originUrl.length > 50
                      ? row.originUrl.substring(0, 50) + "..."
                      : row.originUrl
                  }}
                </el-link>
              </div>
            </template>
            <template #nameSlot="{ row }">
              <div class="flex items-center gap-2 flex-wrap">
                <span>{{ row.name || `素材 ${row.id}` }}</span>
              </div>
            </template>

            <template #shareTypeSlot="{ row }">
              <el-tooltip
                v-if="row.shareType === 'shared'"
                content="这是共享快捷引用，请将资源转存副本备份，防止源文件删除导致丢失"
                placement="top"
              >
                <el-tag type="warning" size="small" effect="plain" class="table-status-tag table-status-tag--help">
                  由【{{ row.sourceUser?.name || row.sourceUser?.account || ('用户' + row.sourceUserId) }}】共享
                </el-tag>
              </el-tooltip>
              <el-tag v-else-if="row.shareType === 'copy' || (row.sourceUserId && row.sourceUserId !== row.userId)" type="success" size="small" effect="plain" class="table-status-tag">
                由【{{ row.sourceUser?.name || row.sourceUser?.account || ('用户' + row.sourceUserId) }}】转存
              </el-tag>
              <el-tag v-else type="info" size="small" effect="plain" class="table-status-tag">我上传的</el-tag>
            </template>
          </vxe-grid>
        </div>
            </div>
          </div>
        </div>
      </template>

      <template #pagination>
        <div class="list-page-panel list-page-panel--flat list-page-table-panel__pagination list-page-table-panel__pagination--flat">
          <pagination
            v-model:page="queryParams.currentPage"
            v-model:limit="queryParams.pageSize"
            :total="total"
            @pagination="getList"
          />
        </div>
      </template>
    </ListPageLayout>
      </el-tab-pane>
      <el-tab-pane label="图片采集灵感" name="inspiration" lazy>
        <InspirationPanel />
      </el-tab-pane>
      <el-tab-pane label="采集黑名单" name="blacklist" lazy>
        <BlacklistPanel />
      </el-tab-pane>
    </el-tabs>

    <el-dialog
      v-model="editDialogVisible"
      title="编辑素材信息"
      width="800px"
      :destroy-on-close="true"
      align-center
    >
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="名称">
          <el-input
            v-model="editForm.name"
            placeholder="请输入名称"
            style=" width: 100%; height: 48px;font-size: 16px"
          />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="editForm.description"
            type="textarea"
            :rows="5"
            placeholder="请输入描述"
            style=" width: 100%; min-height: 100px;font-size: 16px"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="editForm.keywords"
            placeholder="请输入关键字（逗号分隔）"
            style=" width: 100%; height: 48px;font-size: 16px"
          />
        </el-form-item>
        <el-form-item label="来源">
          <el-input
            v-model="editForm.source"
            placeholder="请输入来源"
            style=" width: 100%; height: 48px;font-size: 16px"
          />
        </el-form-item>
        <el-form-item label="原始地址">
          <el-input
            v-model="editForm.originUrl"
            placeholder="请输入原始地址"
            style=" width: 100%; height: 48px;font-size: 16px"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="editLoading" @click="submitEdit"
          >保存</el-button
        >
      </template>
    </el-dialog>

    <!-- 图片预览弹窗，点击蒙层可关闭（由 ImagePreview 组件实现） -->
    <ImagePreview
      :visible="imagePreviewVisible"
      :image-url="currentImageUrl"
      @close="closeImagePreview"
    />

    <!-- 入库确认对话框 -->
    <el-dialog
      v-model="importConfirmDialogVisible"
      title="确认入库"
      width="400px"
      :destroy-on-close="true"
      align-center
    >
      <div class="import-confirm-summary">
        <div class="import-confirm-summary__count">{{ importIds.length }}</div>
        <div class="import-confirm-summary__label">个素材即将入库到贴纸库</div>
        <div class="import-confirm-summary__hint">入库将在后台执行，完成后可在贴纸素材库中查看</div>
      </div>
      <template #footer>
        <el-button @click="importConfirmDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="importLoading" @click="confirmBatchImport"
          >确认入库</el-button
        >
      </template>
    </el-dialog>

    <!-- 快捷审核（全屏逐张：入库 / 删除 / 忽略） -->
    <CrawlerQuickReview
      v-model:visible="quickReviewVisible"
      :query="quickReviewQuery"
      @reviewed="getList"
    />
  </ContentWrap>
</template>
<script setup lang="tsx">
import { ref, reactive, watchEffect, computed } from "vue";
import { CrawlerMaterialApi } from "@/api/crawler-material";
import InspirationPanel from "@/views/material/inspiration/index.vue";
import BlacklistPanel from "@/views/material/blacklist/index.vue";

// 采集模块主 Tab：素材审核 / 图片采集灵感 / 采集黑名单
const activeMainTab = ref("material");
import { buildOperationColumn, commonGridOptions, useSharedWindowSize } from "@/common/table";
import { formatTimestamp } from "@/common/date";
import { ElNotification, ElMessage, ElMessageBox } from "element-plus";
import {
  Delete,
  Search,
  Upload,
  Edit,
  Download,
  Operation,
  Close,
  Aim,
} from "@element-plus/icons-vue";
import { useLocalStorage } from "@vueuse/core";
import { downloadImage } from "@/common/download";
import { getFastPreviewImageUrl } from "@/utils/image";
import { useUserStore } from "@/store/modules/user";
import {
  SIZE_SHAPE_GROUPS,
  SIZE_SHAPE_GROUP_COLORS,
  getFullLabel,
  COMMON_ASPECT_RATIOS,
  TOLERANCE_OPTIONS,
  parseAspectRatioInput,
  calculateAspectRatioRange,
} from "./sizeShapeConfig";
import ContentWrap from '@/components/ContentWrap/src/ContentWrap.vue'
import ListPageLayout from '@/components/ListPageLayout/index.vue'
import Pagination from '@/components/Pagination/index.vue'
import DateRangePicker from '@/components/DateRangePicker.vue'
import ImageSizeFilter, { type ImageSizeFilterValue } from '@/components/ImageSizeFilter.vue'
import CrawlerQuickReview from './CrawlerQuickReview.vue'
import {
  markCrawlerMaterialVisited,
  refreshCrawlerMaterialState,
} from '@/services/crawlerMaterialState'

const userStore = useUserStore();

// 判断是否为管理员
const isAdmin = computed(() => userStore.user?.isAdmin ?? false);

const queryParams = reactive({
  currentPage: 1,
  pageSize: 20,
  imageName: "",
  startTime: "",
  endTime: "",
  sortingFields: "createTime DESC", // 默认倒序
  suffix: "", // 后缀参数
  id: "", // ID精确查询参数
  url: "", // 图片链接查询参数
  isCutout: "" as boolean | "", // 是否抠图：'' 表示全部
  sizeShape: [] as string[], // 尺寸形状（比例）多选
  targetAspectRatio: undefined as number | undefined, // 精确比例目标值
  aspectRatioTolerance: undefined as number | undefined, // 精确比例容差（百分比）
  minAspectRatio: undefined as number | undefined, // 宽高比下限
  maxAspectRatio: undefined as number | undefined, // 宽高比上限
});
const gridRef = ref();

// 比例搜索相关状态
const sizeShapeGroups = SIZE_SHAPE_GROUPS;
const customRatioPopoverVisible = ref(false);
const customRatioInput = ref("");
const customRatioTolerance = ref(5);

// 像素尺寸筛选（宽/高，精确或范围）
const sizeFilter = ref<ImageSizeFilterValue>({});

// 随机审核顺序：同一种子下跨页顺序稳定（逐张审核的翻页/删除补偿依赖它），换种子即重新打乱
const randomSort = useLocalStorage("crawler_material_random_sort", false);
const randomSortSeed = useLocalStorage("crawler_material_random_seed", "");
const sortQuery = computed(() =>
  randomSort.value ? { sort: "random", randomSeed: randomSortSeed.value } : {},
);

function toggleRandomSort() {
  randomSortSeed.value = randomSort.value
    ? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
    : "";
  queryParams.currentPage = 1;
  getList();
}

const parsedCustomRatio = computed(() => parseAspectRatioInput(customRatioInput.value));

const customRatioRange = computed(() => {
  if (parsedCustomRatio.value === null) return null;
  return calculateAspectRatioRange(parsedCustomRatio.value, customRatioTolerance.value);
});

const hasCustomAspectRatio = computed(
  () =>
    queryParams.targetAspectRatio !== undefined ||
    (queryParams.minAspectRatio !== undefined && queryParams.maxAspectRatio !== undefined),
);

const customAspectRatioBadgeText = computed(() => {
  if (queryParams.targetAspectRatio !== undefined) {
    const tol = queryParams.aspectRatioTolerance ?? 5;
    return `${queryParams.targetAspectRatio} (±${tol}%)`;
  }
  if (queryParams.minAspectRatio !== undefined && queryParams.maxAspectRatio !== undefined) {
    return `${queryParams.minAspectRatio}~${queryParams.maxAspectRatio}`;
  }
  return "精确比例";
});

function selectPresetRatio(preset: { label: string; value: number }) {
  customRatioInput.value = preset.label;
}

function applyCustomAspectRatio() {
  const target = parsedCustomRatio.value;
  if (target === null) {
    ElMessage.warning("请输入有效的宽高比例（如 1.2 或 16:9）");
    return;
  }
  const range = calculateAspectRatioRange(target, customRatioTolerance.value);
  queryParams.targetAspectRatio = target;
  queryParams.aspectRatioTolerance = customRatioTolerance.value;
  queryParams.minAspectRatio = range.min;
  queryParams.maxAspectRatio = range.max;
  customRatioPopoverVisible.value = false;
  queryParams.currentPage = 1;
  getList();
}

function clearCustomAspectRatio() {
  customRatioInput.value = "";
  queryParams.targetAspectRatio = undefined;
  queryParams.aspectRatioTolerance = undefined;
  queryParams.minAspectRatio = undefined;
  queryParams.maxAspectRatio = undefined;
  customRatioPopoverVisible.value = false;
  queryParams.currentPage = 1;
  getList();
}

/** 筛选条件变化后回到第一页重新查询 */
function handleFilterChange() {
  queryParams.currentPage = 1;
  getList();
}

const { height } = useSharedWindowSize();
const maxHeight = ref(Math.max(height.value - 280, 360));

watchEffect(() => {
  maxHeight.value = Math.max(height.value - 280, 360);
});

const gridOptions = computed(() => {
  const baseColumns = [
    {
      type: "checkbox" as const,
      field: "_selection",
      title: "",
      width: 50,
      ellipsis: true,
      reserve: true,
    },
    {
      title: "图片预览",
      field: "url",
      width: 160,
      slots: { default: "previewDefaultSlot" },
    },
    { title: "图片名称", field: "name", minWidth: 180, className: "font-bold", slots: { default: "nameSlot" } },
    { title: "描述", field: "description", minWidth: 200 },
    { title: "关键词", field: "keywords", minWidth: 160 },
    { title: "后缀", field: "suffix", width: 80 },
    { title: "尺寸", field: "width", width: 150, slots: { default: "dimensionSlot" } },
    { title: "文件大小", field: "fileSize", width: 110, slots: { default: "fileSizeSlot" } },
    { title: "是否抠图", field: "isCutout", width: 100, align: "center", slots: { default: "cutoutSlot" } },
  ]

  // 只有管理员显示的字段
  const adminOnlyColumns = [

    { title: "来源", field: "source", minWidth: 160 }, // 新增来源列
    {
      title: "上传者",
      field: "uploader",
      width: 140,
      formatter: ({ row }) => row?.uploader?.account || row?.uploader?.name || row?.userId || "-",
    },
    {
      title: "原始地址",
      field: "originUrl",
      width: 320,
      slots: { default: "originUrlSlot" },
    }, // 原始地址列
    {
      title: "创建时间",
      field: "createTime",
      width: 180,
      ellipsis: true,
      formatter: (e) => formatTimestamp(e.cellValue),
    },
    {
      title: "修改时间",
      field: "updateTime",
      width: 180,
      ellipsis: true,
      formatter: (e) => formatTimestamp(e.cellValue),
    },
    {
      title: "资源类型",
      field: "shareType",
      width: 220,
      slots: { default: "shareTypeSlot" },
    },
  ]

  const operationColumn = buildOperationColumn("operationDefaultSlot")

  return {
    ...commonGridOptions,
    maxHeight: maxHeight.value,
    rowConfig: { keyField: "id" },
    checkboxConfig: { reserve: true },
    columns: [
      ...baseColumns,
      ...(isAdmin.value ? adminOnlyColumns : []),
      operationColumn
    ] as any,
  }
});
const dataSource = ref([]);
const loading = ref(false);
const importLoading = ref(false);
const ids = ref<string[]>([]);
const selectedRowMap = ref<Map<string, any>>(new Map());
const total = ref(0);
const editDialogVisible = ref(false);
const editForm = ref({
  id: "",
  name: "",
  description: "",
  keywords: "",
  source: "",
  originUrl: "",
});
const editLoading = ref(false);
const hasSelection = computed(() => ids.value.length > 0);
const canBatchImport = computed(() => hasSelection.value);

// 图片预览相关状态
const imagePreviewVisible = ref(false);
const currentImageUrl = ref("");

// 快捷审核：沿用列表当前筛选条件（去掉分页参数）
const quickReviewVisible = ref(false);
const quickReviewQuery = computed(() => {
  const rest: Record<string, any> = { ...(queryParams as any) };
  delete rest.currentPage;
  delete rest.pageSize;
  return { ...rest, ...sizeFilter.value, ...sortQuery.value };
});

// 入库确认对话框相关
const importConfirmDialogVisible = ref(false);
const importIds = ref<string[]>([]); // 用于存储要入库的ID列表



// 删除isMobile、filterDialogVisible、onMobileFilterSubmit相关逻辑

function getList() {
  loading.value = true;
  dataSource.value = []; // 清空旧数据，避免切换页数时旧图残留
  CrawlerMaterialApi.getCrawlerMaterialPage({
    ...queryParams,
    ...sizeFilter.value,
    ...sortQuery.value,
    url: String(queryParams.url || "").trim() || undefined,
  })
    .then((res) => {
      dataSource.value = res.list;
      total.value = res.total;
      // 以服务端返回的种子为准：本地种子缺失时若不补上，每页都会重新洗牌导致重复/漏看
      if (randomSort.value && res.randomSeed && res.randomSeed !== randomSortSeed.value) {
        randomSortSeed.value = res.randomSeed;
      }
    })
    .finally(() => {
      loading.value = false;
    });
}





function syncSelectionState(records: any[], reserves: any[]) {
  const map = new Map<string, any>();
  [...records, ...reserves].forEach((item) => {
    if (item?.id) {
      map.set(String(item.id), item);
    }
  });
  selectedRowMap.value = map;
  ids.value = Array.from(map.keys());
}

function clearSelection() {
  ids.value = [];
  selectedRowMap.value = new Map();
  gridRef.value?.clearCheckboxRow?.();
  gridRef.value?.clearCheckboxReserve?.();
}

function checkboxChange(e) {
  const records = Array.isArray(e.records) ? e.records : [];
  const reserves = Array.isArray(e.reserves) ? e.reserves : [];
  syncSelectionState(records, reserves);
  console.log("checkboxChange - ids:", ids.value); // 添加调试信息
}

function checkboxAllChange(e) {
  const records = Array.isArray(e.records) ? e.records : [];
  const reserves = Array.isArray(e.reserves) ? e.reserves : [];
  syncSelectionState(records, reserves);
  console.log("checkboxAllChange - ids:", ids.value); // 添加调试信息
}

function handleDownload(row) {
  try {
    const downloadUrl = row.url;
    const fileName = row.name || `image_${row.id}.jpg`;
    if (!downloadUrl) {
      ElMessage.error(`图片 ${fileName} 下载失败：缺少下载链接`);
      return;
    }
    downloadImage(downloadUrl, fileName);
    ElNotification.success(`图片 ${fileName} 下载成功`);
  } catch (error) {
    ElMessage.error("图片下载失败");
  }
}

function handleMultiDownload() {
  if (!ids.value.length) {
    return ElMessage.warning("请选择要下载的数据");
  }
  // 处理批量下载逻辑
  ids.value.forEach((id, index) => {
    const row =
      selectedRowMap.value.get(id) || dataSource.value.find((item) => item.id === id);
    if (row) {
      setTimeout(() => {
        handleDownload(row);
      }, 500 * index);
    }
  });
}

function handleDelete(row?) {
  let delIds: any = null;
  if (row) {
    delIds = [row.id];
  } else {
    delIds = Array.isArray(ids.value) ? [...ids.value] : [];
    if (!delIds.length) {
      return ElMessage.warning("请选择要删除的数据");
    }
  }
  ElMessageBox.confirm("确认删除该数据吗", "删除提示", {
    confirmButtonText: "确认",
    cancelButtonText: "取消",
    type: "error",
  })
    .then(async () => {
      delIds = delIds.map((id) => String(id));
      console.log("删除参数:", { ids: delIds }); // 添加调试信息
      console.log("ids.value:", ids.value); // 添加调试信息
      console.log("delIds:", delIds); // 添加调试信息
      try {
        const result = await CrawlerMaterialApi.deleteCrawlerMaterial({ ids: delIds });
        console.log("删除结果:", result); // 添加调试信息
        ElNotification.success("删除成功");
        clearSelection();
        getList();
        void refreshCrawlerMaterialState();
      } catch (error) {
        console.error("删除失败:", error); // 添加调试信息
        ElNotification.error("删除失败: " + error.message);
      }
    })
    .catch(() => {});
}

function handleEdit(row) {
  editForm.value = {
    id: row.id,
    name: row.name,
    description: row.description,
    keywords: row.keywords,
    source: row.source,
    originUrl: row.originUrl || "",
  };
  editDialogVisible.value = true;
}

async function submitEdit() {
  editLoading.value = true;
  try {
    await CrawlerMaterialApi.updateCrawlerMaterial(editForm.value);
    ElNotification.success("保存成功");
    editDialogVisible.value = false;
    getList();
  } catch (e) {
    ElNotification.error("保存失败");
  } finally {
    editLoading.value = false;
  }
}

// 批量入库到贴纸
async function handleBatchImport() {
  if (!ids.value.length) {
    return ElMessage.warning("请选择要入库的数据");
  }
  const selectedRows = Array.from(selectedRowMap.value.values());
  if (!selectedRows.length) {
    return ElMessage.warning("选中的数据暂不可用，请重新选择");
  }

  // 只提示数量，素材可能很多，无法全部展示
  importIds.value = [...ids.value]; // 保存要入库的ID列表
  importConfirmDialogVisible.value = true;
}

// 确认批量入库
async function confirmBatchImport() {
  if (!importIds.value.length) {
    return ElMessage.warning("没有要入库的数据");
  }
  importLoading.value = true;
  try {
    const result = await CrawlerMaterialApi.batchImportToSticker({
      ids: importIds.value,
      userId: String(userStore.user.id),
    });

    ElNotification.success({
      title: "已提交入库任务",
      message: result.message || `已提交 ${importIds.value.length} 个素材，正在后台入库`,
      duration: 3200,
    });

    // 关闭对话框
    importConfirmDialogVisible.value = false;
    // 清空选择
    clearSelection();
    importIds.value = [];
    // 刷新一次列表，让用户尽快看到最新状态；最终结果走全局通知
    getList();
  } catch (error) {
    ElNotification.error("入库失败：" + error.message);
  } finally {
    importLoading.value = false;
  }
}

// 单个入库到贴纸
async function handleSingleImport(row) {
  importIds.value = [String(row.id)]; // 保存单个入库的ID
  importConfirmDialogVisible.value = true;
}

// 图片预览相关方法
function openImagePreview(imageUrl: string, _imageName?: string) {
  currentImageUrl.value = imageUrl;
  imagePreviewVisible.value = true;
}

function closeImagePreview() {
  imagePreviewVisible.value = false;
  currentImageUrl.value = "";
}

// 格式化文件大小（字节 → B/KB/MB/GB）
function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "-";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function getSuffixTagType(suffix) {
  switch ((suffix || "").toLowerCase()) {
    case "jpg":
    case "jpeg":
      return "warning";
    case "png":
      return "success";
    case "gif":
      return "danger";
    case "svg":
      return "info";
    case "webp":
      return "primary";
    case "bmp":
      return "info";
    case "tiff":
      return "info";
    default:
      return "primary";
  }
}

// 处理dropdown操作命令
function handleOperationCommand(command: string, row: any) {
  switch (command) {
    case "edit":
      handleEdit(row);
      break;
    case "download":
      handleDownload(row);
      break;
    case "import":
      handleSingleImport(row);
      break;
    case "delete":
      handleDelete(row);
      break;
    default:
      console.warn("未知的操作命令:", command);
  }
}

getList();
// 进入本页即视为已查看，消除左侧菜单的「新」提示
markCrawlerMaterialVisited();
</script>
<style scoped>

@media (width <= 600px) {
  .pb-4.flex,
  .search-bar {
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 8px !important;
    padding-bottom: 8px !important;
  }

  .pb-4.flex > *,
  .search-bar > * {
    width: 100% !important;
    min-width: 0 !important;
    margin-right: 0 !important;
    margin-bottom: 8px !important;
  }

  .el-input,
  .el-select,
  .el-button,
  .el-date-editor {
    width: 100% !important;
    min-width: 0 !important;
    box-sizing: border-box;
  }

  .date-range-picker {
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    box-sizing: border-box;
  }

  .date-range-picker .el-date-editor,
  .date-range-picker .el-range-editor {
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
  }

  .content-container {
    padding: 0 4px !important;
  }
}

.crawler-material-page {
  gap: 10px;
  padding: 8px 0 0;
}

.crawler-material-page .list-page-layout__main {
  gap: 10px;
}

.crawler-material-page .list-page-filter--flat {
  gap: 10px;
  padding-bottom: 10px;
}

.crawler-material-page .list-page-table-panel__pagination--flat {
  padding-top: 10px;
}

/* PC端优化 */
.pb-4.flex,
.search-bar {
  gap: 16px;
  flex-wrap: wrap;
  align-items: center;
}

.pb-4.flex > *,
.search-bar > * {
  margin-bottom: 0;
}

/* 操作dropdown样式 */

/* 尺寸列：宽 × 高 + 宽高比 */
.dimension-cell {
  white-space: nowrap;
}

.dimension-cell__ratio {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

/* PNG 双色格子底：透明区域露出格子，不透明图自然盖住，一眼可辨是否为抠图 */
.png-checker-bg {
  background-color: #fff;
  background-image: conic-gradient(
    #dcdcdc 25%,
    #fff 0 50%,
    #dcdcdc 0 75%,
    #fff 0
  );
  background-size: 12px 12px;
  background-position: 0 0;
  background-repeat: repeat;
}

/* 列表主缩略图：与图片素材模块一致，固定尺寸 + COS 在线压缩，避免直接加载原图 */
.material-thumb {
  display: flex;
  width: 96px;
  height: 96px;
  overflow: hidden;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.material-thumb__img {
  display: block;
  width: 100%;
  height: 100%;
  cursor: zoom-in;
  object-fit: contain;
}

.material-thumb__empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

/* 原始地址列：图片与链接上下布局 */
.origin-url-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
}

.origin-url-cell__img {
  height: 80px;
  max-width: 100%;
  object-fit: contain;
  cursor: pointer;
}

.origin-url-cell__link {
  display: block;
  align-self: stretch;
  font-size: 12px;
  line-height: 1.4;
  word-break: break-all;
}

/* 状态标签：统一外观，长文本截断 */
.table-status-tag {
  max-width: 100%;
  vertical-align: middle;
}

.table-status-tag :deep(.el-tag__content) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.table-status-tag--help {
  cursor: help;
}

/* 比例筛选：尺寸形状选择器 + 精确比例触发按钮 */
.size-shape-select {
  width: 100%;
}

.custom-ratio-trigger-btn {
  display: inline-flex;
  gap: 6px;
  max-width: 100%;
  align-items: center;
}

.custom-ratio-btn-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.custom-ratio-close-icon {
  margin-left: auto;
  opacity: 0.7;
}

.custom-ratio-close-icon:hover {
  opacity: 1;
}

</style>

<!--
  尺寸形状下拉与精确比例弹层会 teleport 到 body，scoped 样式无法命中，
  因此这里用 popper-class 命名空间做非 scoped 样式（避免与图库同名类冲突）。
-->
<style>
/* 采集模块主 Tab：素材审核 / 图片采集灵感 / 采集黑名单 —— 各 pane 共用紧凑间距，切换不跳动 */
.crawler-module-tabs > .el-tabs__header { margin: 0 0 8px; }
.crawler-module-tabs .list-page-layout { padding: 8px 0 0; gap: 10px; }
.crawler-module-tabs .list-page-layout__body,
.crawler-module-tabs .list-page-layout__main { gap: 10px; }
.crawler-module-tabs .list-page-filter--flat { padding-bottom: 10px; }
/* 下拉项默认固定 34px 高，装不下带缩略图的两行内容，这里放开高度避免遮挡 */
.crawler-size-shape-dropdown .el-select-dropdown__item {
  display: flex;
  height: auto;
  min-height: 52px;
  /* 右侧留出选中勾选标记（right: 20px）的位置，避免压住 size-key 徽标 */
  padding: 8px 34px 8px 14px;
  line-height: 1.5;
  align-items: center;
}

.crawler-size-shape-dropdown .el-select-group__title {
  padding: 8px 14px;
  font-weight: 600;
  color: var(--el-text-color-regular);
}

.crawler-size-shape-dropdown .el-select-dropdown__list {
  padding: 4px 0;
}

/* 精确比例容差下拉：紧凑行高 */
.ratio-tolerance-dropdown .el-select-dropdown__list {
  padding: 4px;
}

.ratio-tolerance-dropdown .el-select-dropdown__item {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  font-size: 12px;
  line-height: 28px;
}

.crawler-size-shape-dropdown .size-option {
  display: flex;
  min-height: 36px;
  box-sizing: border-box;
  align-items: center;
  gap: 10px;
}

.crawler-size-shape-dropdown .size-thumb {
  position: relative;
  display: flex;
  flex-shrink: 0;
  background: var(--el-fill-color-light);
  border: 1.5px solid var(--el-border-color);
  border-radius: 3px;
  align-items: center;
  justify-content: center;
}

.crawler-size-shape-dropdown .size-label {
  flex: 1;
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.crawler-size-shape-dropdown .size-key {
  padding: 2px 6px;
  font-family: "Courier New", Consolas, Monaco, monospace;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border-radius: 3px;
  flex-shrink: 0;
}

.crawler-ratio-popover .custom-ratio-popover-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.crawler-ratio-popover .ratio-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.crawler-ratio-popover .ratio-preset-chip {
  padding: 2px 8px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s;
}

.crawler-ratio-popover .ratio-preset-chip:hover {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary);
}

.crawler-ratio-popover .ratio-preset-chip.is-active {
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 12%, transparent);
  border-color: var(--el-color-primary);
}

.crawler-ratio-popover .ratio-input-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.crawler-ratio-popover .ratio-input {
  flex: 1;
}

.crawler-ratio-popover .tolerance-select {
  width: 110px;
  flex-shrink: 0;
}

.crawler-ratio-popover .ratio-preview-line {
  display: flex;
  gap: 8px;
  font-size: 12px;
  align-items: center;
}

.crawler-ratio-popover .preview-value {
  font-weight: 600;
  color: var(--el-color-primary);
}

.crawler-ratio-popover .preview-range {
  color: var(--el-text-color-secondary);
}

.crawler-ratio-popover .ratio-hint-line {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.crawler-ratio-popover .ratio-hint-line.is-error {
  color: var(--el-color-danger);
}

.crawler-ratio-popover .custom-ratio-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--el-border-color-lighter);
}

/* 入库确认弹窗：只提示数量，素材可能很多无法全部展示 */
.import-confirm-summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 0 20px;
  text-align: center;
}

.import-confirm-summary__count {
  font-size: 44px;
  font-weight: 600;
  line-height: 1;
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
}

.import-confirm-summary__label {
  font-size: 15px;
  color: var(--el-text-color-primary);
}

.import-confirm-summary__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
