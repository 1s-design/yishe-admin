<template>
  <ContentWrap :plain="true">
    <ListPageLayout
      class="psd-template-page"
      :sidebar-width="folderTreeCollapsed ? '28px' : '280px'"
    >
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item :label="t('psdTemplate.idSearch')">
                  <el-input
                    v-model="queryParams.id"
                    size="small"
                    clearable
                    :placeholder="t('psdTemplate.idPlaceholder')"
                    @keyup.enter="getList"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="8" :lg="5">
                <el-form-item :label="t('common.search')">
                  <el-input
                    v-model="queryParams.searchKeyword"
                    size="small"
                    clearable
                    :placeholder="t('psdTemplate.searchKeywordPlaceholder')"
                    @keyup.enter="getList"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="4">
                <el-form-item :label="t('psdTemplate.sortType')">
                  <el-select v-model="queryParams.sortingFields" size="small" @change="getList">
                    <el-option
                      v-for="item in sortTypeOptions"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="3">
                <el-form-item :label="t('psdTemplate.enabled')">
                  <el-select
                    v-model="queryParams.enabled"
                    size="small"
                    clearable
                    :placeholder="t('operation.all')"
                    @change="getList"
                  >
                    <el-option :label="t('psdTemplate.available')" :value="true" />
                    <el-option :label="t('psdTemplate.unavailable')" :value="false" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="12" :lg="5">
                <el-form-item :label="t('psdTemplate.suitableSizes')">
                  <el-select
                    v-model="queryParams.suitableSizesArray"
                    size="small"
                    clearable
                    multiple
                    collapse-tags
                    collapse-tags-tooltip
                    :placeholder="t('psdTemplate.suitableSizesPlaceholder')"
                    popper-class="psd-size-select-dropdown"
                    @change="handleQuerySuitableSizesChange"
                  >
                    <el-option
                      v-for="config in sizeConfigs"
                      :key="config.key"
                      :label="getFullLabel(config)"
                      :value="config.key"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="12" :lg="5">
                <el-form-item :label="t('psdTemplate.cutoutSupport')">
                  <el-select
                    v-model="queryParams.cutoutModesArray"
                    size="small"
                    clearable
                    multiple
                    collapse-tags
                    collapse-tags-tooltip
                    :placeholder="t('psdTemplate.cutoutSupportPlaceholder')"
                    popper-class="psd-size-select-dropdown"
                    @change="handleQueryCutoutModesChange"
                  >
                    <el-option
                      v-for="item in cutoutModeOptions"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <div class="list-page-search-form__actions">
              <el-button
                size="small"
                type="primary"
                @click="getList"
                :icon="Search"
                :loading="loading"
                >{{ t('common.search') }}</el-button
              >
              <el-button
                size="small"
                type="primary"
                :disabled="single"
                @click="handleAdd"
                :icon="Plus"
              >
                {{ t('common.add') }}
              </el-button>
              <el-button
                size="small"
                type="danger"
                :icon="Delete"
                @click="handleDelete(null)"
              >
                {{ t('common.batchDelete') }} ({{ ids.length }})
              </el-button>
              <el-dropdown
                trigger="click"
                :disabled="!ids.length"
                @command="(cmd: PsdTemplateUserTransferAction) => openPsdTemplateUserTransferDialog(cmd)"
              >
                <el-button size="small" type="success" :disabled="!ids.length">
                  {{ t('psdTemplate.share') }} ({{ ids.length }})
                  <el-icon class="el-icon--right"><ArrowDown /></el-icon>
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="share">
                      <el-icon><Share /></el-icon>
                      <span>{{ t('psdTemplate.shared') }}</span>
                    </el-dropdown-item>
                    <el-dropdown-item command="copy">
                      <el-icon><DocumentCopy /></el-icon>
                      <span>{{ t('psdTemplate.saveCopy') }}</span>
                    </el-dropdown-item>
                    <el-dropdown-item command="move">
                      <el-icon><TopRight /></el-icon>
                      <span>{{ t('psdTemplate.transferOwner') }}</span>
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              <el-button
                v-if="isAdmin"
                size="small"
                type="warning"
                :disabled="!ids.length"
                @click="handleBatchPublishToLibrary"
              >
                发布到库 ({{ ids.length }})
              </el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #sidebar>
        <div
          class="list-page-panel list-page-panel--flat list-page-sidebar psd-template-sidebar folder-sidebar-shell"
        >
          <div class="list-page-sidebar__body folder-sidebar-body">
            <div v-show="!folderTreeCollapsed" class="folder-sidebar-tree">
              <FolderTree
                v-model="selectedFolderId"
                width="100%"
                :folder-category="FOLDER_CATEGORY"
                :show-count="false"
                :drag-state="dragState"
                @change="handleFolderChange"
                @folder-drag-over="handleFolderDragOver"
                @folder-drag-leave="handleFolderDragLeave"
                @folder-drop="handleFolderDrop"
              />
            </div>
          </div>
          <button
            type="button"
            class="folder-sidebar-toggle"
            @click="folderTreeCollapsed = !folderTreeCollapsed"
          >
            <el-icon :size="14">
              <DArrowRight v-if="folderTreeCollapsed" />
              <DArrowLeft v-else />
            </el-icon>
          </button>
        </div>
      </template>

      <template #table>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat"
        >
          <div class="list-page-table-panel__body">
            <div class="content-container" style="flex: 1; min-width: 0; overflow: hidden">
              <!-- 表格展示 -->
              <div class="common-table">
                <vxe-grid
                  class="psd-template-dnd-grid dnd-text-selectable"
                  v-bind="gridOptions"
                  :max-height="gridOptions.maxHeight"
                  :data="dataSource"
                  :loading="loading"
                  :row-class-name="getRowClassName"
                  @checkbox-change="checkboxChange"
                  @checkbox-all="checkboxAllChange"
                >
                  <template #dragHandleSlot>
                    <TableRowDragHandle />
                  </template>
                  <template #idSlot="{ row }">
                    <div class="table-cell-copyable" :title="t('common.copy') || '点击复制'" @click="copyId(row.id)">
                      <span class="table-cell-id">{{ row.id }}</span>
                      <el-icon class="copy-icon">
                        <DocumentCopy />
                      </el-icon>
                    </div>
                  </template>
                  <template #nameSlot="{ row }">
                    <div class="name-cell-wrapper">
                      <div class="name-cell-title" :title="row.name">{{ row.name || '-' }}</div>
                      <div
                        v-if="row.id"
                        class="name-cell-id"
                        :title="'点击复制模板 ID: ' + row.id"
                        @click.stop="copyId(row.id)"
                      >
                        <span class="name-cell-id-text">ID: {{ row.id }}</span>
                        <el-icon class="copy-icon"><DocumentCopy /></el-icon>
                      </div>
                    </div>
                  </template>
                  <template #thumbnailSlot="{ row }">
                    <div class="thumbnail-cell">
                      <div v-if="getPrimaryThumbnail(row.thumbnail)" class="thumbnail-cell__wrap">
                        <el-image
                          :src="getPrimaryThumbnail(row.thumbnail)"
                          :preview-src-list="normalizeThumbnailList(row.thumbnail)"
                          :initial-index="0"
                          preview-teleported
                          hide-on-click-modal
                          fit="contain"
                          :lazy="true"
                          class="thumbnail-image"
                        />
                        <span
                          v-if="normalizeThumbnailList(row.thumbnail).length > 1"
                          class="thumbnail-count-badge"
                        >
                          {{ normalizeThumbnailList(row.thumbnail).length }}
                        </span>
                      </div>
                      <span v-else class="thumbnail-placeholder">{{ t('psdTemplate.noThumbnail') }}</span>
                    </div>
                  </template>

                  <template #titleNameDefaultSlot="{ row }">
                    <div v-if="row.titleTemplateId" class="flex items-center gap-2">
                      <span>
                        {{ row.titleName }}
                      </span>
                    </div>
                    <div v-else class="flex items-center gap-2">
                      <el-button type="danger" @click="handleEdit(row)" link size="small">
                        {{ t('psdTemplate.selectTitlePrompt') }}
                      </el-button>
                    </div>
                  </template>

                  <template #shareTypeSlot="{ row }">
                    <el-tooltip
                      v-if="row.shareType === 'shared'"
                      :content="t('psdTemplate.sharedRefTip')"
                      placement="top"
                    >
                      <el-tag type="warning" size="small" effect="light" style="cursor: help">
                        {{
                          t('psdTemplate.sharedByWithUser', {
                            user:
                              row.sourceUser?.name ||
                              row.sourceUser?.account ||
                              t('psdTemplate.userNo', { id: row.sourceUserId }),
                          })
                        }}
                      </el-tag>
                    </el-tooltip>
                    <el-tag v-else-if="row.shareType === 'copy' || (row.sourceUserId && row.sourceUserId !== row.userId)" type="success" size="small" effect="light">
                      {{
                        t('psdTemplate.savedByWithUser', {
                          user:
                            row.sourceUser?.name ||
                            row.sourceUser?.account ||
                            t('psdTemplate.userNo', { id: row.sourceUserId }),
                        })
                      }}
                    </el-tag>
                    <el-tag v-else type="info" size="small" effect="plain">{{ t('psdTemplate.uploadedByMe') }}</el-tag>
                  </template>

                  <template #urlSlot="{ row }">
                    <div class="flex items-center gap-1">
                      <a
                        v-if="row.url"
                        :href="row.url"
                        target="_blank"
                        rel="noopener"
                        class="text-primary"
                      >
                        {{ row.url }}
                      </a>
                      <el-button
                        v-if="row.url"
                        link
                        type="primary"
                        size="small"
                        class="source-url-copy-btn"
                        :title="t('psdTemplate.copySourceUrl')"
                        @click.stop="() => copySourceFileUrl(row.url)"
                      >
                        <el-icon><DocumentCopy /></el-icon>
                      </el-button>
                      <span v-else class="text-gray-400">{{ t('psdTemplate.none') }}</span>
                    </div>
                  </template>

                  <template #psdInfoSlot="{ row }">
                    <div class="psd-info-cell">
                      <el-button
                        v-if="row.psdTemplateConfig"
                        type="primary"
                        link
                        size="small"
                        @click="handleViewPsdInfo(row)"
                      >
                        <el-icon class="info-icon">
                          <InfoFilled />
                        </el-icon>
                        <span class="info-text">{{ t('psdTemplate.config') }}</span>
                      </el-button>
                      <span v-else class="text-gray-400 text-xs">{{ t('psdTemplate.none') }}</span>
                    </div>
                  </template>

                  <template #psdFileInfoSlot="{ row }">
                    <div class="psd-info-cell">
                      <el-button
                        v-if="row.psdFileInfo"
                        type="primary"
                        link
                        size="small"
                        @click="handleViewPsdFileInfo(row)"
                      >
                        <el-icon class="info-icon">
                          <InfoFilled />
                        </el-icon>
                        <span class="info-text">{{ t('material.fileInfo') }}</span>
                      </el-button>
                      <span v-else class="text-gray-400 text-xs">{{ t('psdTemplate.none') }}</span>
                    </div>
                  </template>

                  <template #suitableSizesSlot="{ row }">
                    <div class="suitable-sizes-cell-compact">
                      <template v-if="row.suitableSizes && row.suitableSizes.length > 0">
                        <el-popover placement="top" :width="360" trigger="hover">
                          <template #reference>
                            <span class="size-summary-link">
                              {{
                                (row.suitableSizes || [])
                                  .slice(0, 2)
                                  .map((sizeKey) => getSizeShapeUiConfig(sizeKey)?.label || sizeKey)
                                  .join(" / ")
                              }}
                              <span v-if="row.suitableSizes.length > 2">
                                {{ t('psdTemplate.moreSizes', { count: row.suitableSizes.length }) }}</span
                              >
                            </span>
                          </template>
                          <div class="suitable-sizes-popover">
                            <el-tag
                              v-for="sizeKey in row.suitableSizes"
                              :key="sizeKey"
                              size="small"
                              class="size-tag-mini"
                              :style="{
                                backgroundColor: getSizeShapeUiConfig(sizeKey)?.color + '20',
                                borderColor: getSizeShapeUiConfig(sizeKey)?.color,
                                color: getSizeShapeUiConfig(sizeKey)?.color,
                              }"
                            >
                              {{ getSizeShapeUiConfig(sizeKey)?.label || sizeKey }}
                            </el-tag>
                          </div>
                        </el-popover>
                      </template>
                      <span v-else class="text-gray-400 text-xs">{{ t('psdTemplate.notSet') }}</span>
                    </div>
                  </template>

                  <template #cutoutModesSlot="{ row }">
                    <div class="suitable-sizes-cell-compact">
                      <template v-if="row.cutoutModes && row.cutoutModes.length > 0">
                        <el-tag
                          v-for="mode in row.cutoutModes"
                          :key="mode"
                          size="small"
                          class="size-tag-mini"
                          type="info"
                        >
                          {{ getCutoutModeLabel(mode) }}
                        </el-tag>
                      </template>
                      <span v-else class="text-gray-400 text-xs">{{ t('psdTemplate.notSet') }}</span>
                    </div>
                  </template>

                  <template #pathStatusSlot="{ row }">
                    <el-tag v-if="row.url && row.windowsLocalPath" type="success" size="small"
                      >{{ t('psdTemplate.remoteAndLocal') }}</el-tag
                    >
                    <el-tag v-else-if="row.url" type="primary" size="small">{{ t('psdTemplate.remotePath') }}</el-tag>
                    <el-tag v-else-if="row.windowsLocalPath" type="warning" size="small"
                      >{{ t('psdTemplate.localPath') }}</el-tag
                    >
                    <el-tag v-else type="info" size="small">{{ t('psdTemplate.noPath') }}</el-tag>
                  </template>

                  <template #enabledSlot="{ row }">
                    <el-tag v-if="row.enabled" type="success" size="small" effect="dark">
                      {{ t('psdTemplate.available') }}
                    </el-tag>
                    <el-tag v-else type="info" size="small" effect="plain"> {{ t('psdTemplate.unavailable') }} </el-tag>
                  </template>

                  <template #operationDefaultSlot="{ row }">
                    <el-dropdown trigger="click" class="operation-dropdown">
                      <el-button type="primary" link size="small" class="operation-trigger-button"
                        >{{ t('common.operation') }}</el-button
                      >
                      <template #dropdown>
                        <el-dropdown-menu class="operation-menu-compact">
                          <el-dropdown-item @click="handleEdit(row)">{{ t('common.edit') }}</el-dropdown-item>
                          <el-dropdown-item
                            :disabled="!row.url"
                            @click="handlePreviewPsd(row)"
                          >
                            在线预览
                          </el-dropdown-item>
                          <el-dropdown-item @click="handleToggleEnabled(row)">
                            {{ row.enabled ? t('psdTemplate.disable') : t('psdTemplate.enable') }}
                          </el-dropdown-item>
                          <el-dropdown-item
                            @click="handleAiGenerate(row)"
                            :disabled="!getPrimaryThumbnail(row.thumbnail) || aiTableLoading[row.id]"
                          >
                            <span v-if="aiTableLoading[row.id]">{{ t('psdTemplate.aiGenerating') }}</span>
                            <span v-else>{{ t('psdTemplate.aiGenerateContent') }}</span>
                          </el-dropdown-item>
                          <el-dropdown-item
                            :disabled="!row.url"
                            @click="() => downloadFileByElement(row.url, row.name)"
                          >
                            {{ t('psdTemplate.downloadSourceFile') }}
                          </el-dropdown-item>
                          <el-dropdown-item
                            :disabled="!row.id"
                            @click="copyId(row.id)"
                          >
                            复制模板 ID
                          </el-dropdown-item>
                          <el-dropdown-item
                            :disabled="!row.url"
                            @click="() => copySourceFileUrl(row.url)"
                          >
                            {{ t('psdTemplate.copySourceUrl') }}
                          </el-dropdown-item>
                          <el-dropdown-item
                            @click="() => openPsdTemplateUserTransferDialog('share', row)"
                          >
                            {{ t('psdTemplate.shared') }}
                          </el-dropdown-item>
                          <el-dropdown-item
                            @click="() => openPsdTemplateUserTransferDialog('copy', row)"
                          >
                            {{ t('psdTemplate.saveCopy') }}
                          </el-dropdown-item>
                          <el-dropdown-item
                            v-if="isAdmin"
                            @click="() => openPsdTemplateUserTransferDialog('move', row)"
                          >
                            {{ t('psdTemplate.transferOwner') }}
                          </el-dropdown-item>
                          <el-dropdown-item
                            @click="() => openShareRecordsDialog(row)"
                          >
                            <el-icon><Connection /></el-icon>
                            <span>{{ t('psdTemplate.viewShareRecords') }}</span>
                          </el-dropdown-item>
                          <el-dropdown-item
                            divided
                            class="dropdown-item-danger"
                            @click="handleDelete(row)"
                          >
                            <el-icon><Delete /></el-icon>
                            <span>{{ t('common.delete') }}</span>
                          </el-dropdown-item>
                        </el-dropdown-menu>
                      </template>
                    </el-dropdown>
                  </template>
                </vxe-grid>
              </div>
            </div>
          </div>
        </div>
      </template>

      <template #pagination>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel__pagination list-page-table-panel__pagination--flat"
        >
          <pagination
            :total="total"
            v-model:page="queryParams.currentPage"
            v-model:limit="queryParams.pageSize"
            @pagination="getList"
          />
        </div>
      </template>
    </ListPageLayout>

    <el-dialog
      v-model="dialogVisible"
      fullscreen
      :destroy-on-close="false"
      class="psd-template-fullscreen-dialog"
      @close="dialogClose"
    >
      <template #header>
        <div class="psd-dialog-header">
          <div class="psd-dialog-header__left">
            <span class="psd-dialog-header__title">{{ dialogTitle }}</span>
            <div
              v-if="form.id"
              class="table-cell-copyable dialog-id-copyable"
              :title="'点击复制模板 ID: ' + form.id"
              @click="copyId(form.id)"
            >
              <span class="table-cell-id">ID: {{ form.id }}</span>
              <el-icon class="copy-icon"><DocumentCopy /></el-icon>
            </div>
          </div>
        </div>
      </template>

      <div class="psd-template-dialog-layout">
        <el-form
          :model="form"
          :rules="rules"
          ref="formRef"
          label-position="top"
          class="psd-template-form"
        >
          <div class="psd-editor-split">
            <!-- 左栏：基础信息 + 缩略图 + PSD 源文件 -->
            <div class="psd-pane psd-pane--left">
              <!-- 基础信息 -->
              <section class="psd-pane-section">
                <div class="psd-pane-section__head">
                  <span class="psd-pane-section__title">{{ t('psdTemplate.basicInfo') }}</span>
                  <label class="editor-switch-inline">
                    <span>{{ t('psdTemplate.enabled') }}</span>
                    <el-switch
                      v-model="form.enabled"
                      size="small"
                      :active-value="true"
                      :inactive-value="false"
                    />
                  </label>
                </div>

                <div class="psd-pane-fields">
                  <el-form-item :label="t('psdTemplate.templateName')" prop="name">
                    <el-input
                      v-model="form.name"
                      :placeholder="t('psdTemplate.templateNamePlaceholder')"
                    />
                  </el-form-item>

                  <div class="editor-row-2">
                    <el-form-item :label="t('operation.keywords')" prop="keywords">
                      <el-input
                        v-model="form.keywords"
                        :placeholder="t('psdTemplate.keywordsPlaceholder')"
                      />
                    </el-form-item>
                    <el-form-item :label="t('psdTemplate.localPath')" prop="windowsLocalPath">
                      <el-input
                        v-model="form.windowsLocalPath"
                        :placeholder="t('psdTemplate.localPathPlaceholder')"
                      />
                    </el-form-item>
                  </div>

                  <div class="editor-row-2">
                    <el-form-item :label="t('psdTemplate.selectSizes')" prop="suitableSizes">
                      <el-select
                        v-model="form.suitableSizesArray"
                        multiple
                        clearable
                        :placeholder="t('psdTemplate.selectSizesPlaceholder')"
                        class="size-select"
                        popper-class="psd-size-select-dropdown"
                        teleported
                        :popper-append-to-body="true"
                        @change="handleSuitableSizesChange"
                      >
                        <el-option
                          v-for="config in sizeConfigs"
                          :key="config.key"
                          :value="config.key"
                          :label="getFullLabel(config)"
                        />
                      </el-select>
                    </el-form-item>

                    <el-form-item :label="t('psdTemplate.cutoutSupport')" prop="cutoutModes">
                      <el-select
                        v-model="form.cutoutModesArray"
                        multiple
                        clearable
                        :placeholder="t('psdTemplate.cutoutModesPlaceholder')"
                        class="size-select"
                        popper-class="psd-size-select-dropdown"
                        @change="handleCutoutModesChange"
                      >
                        <el-option
                          v-for="item in cutoutModeOptions"
                          :key="item.value"
                          :label="item.label"
                          :value="item.value"
                        />
                      </el-select>
                    </el-form-item>
                  </div>

                  <el-form-item :label="t('common.description')" prop="description">
                    <el-input
                      v-model="form.description"
                      type="textarea"
                      :rows="2"
                      :placeholder="t('psdTemplate.descriptionPlaceholder')"
                    />
                  </el-form-item>
                </div>
              </section>

              <!-- 缩略图 -->
              <section class="psd-pane-section">
                <div class="psd-pane-section__head">
                  <span class="psd-pane-section__title">
                    {{ t('psdTemplate.thumbnail') }}
                    <span class="variant-count-badge">{{ thumbnailItems.length }}</span>
                  </span>
                  <div class="psd-pane-section__actions">
                    <el-button
                      v-if="hasPsdSource"
                      size="small"
                      text
                      type="primary"
                      @click="openPreviewFromForm"
                    >
                      从 PSD 截取
                    </el-button>
                    <el-button
                      v-if="thumbnailItems.length > 1"
                      size="small"
                      text
                      type="danger"
                      @click="clearThumbnail"
                    >
                      清空全部
                    </el-button>
                  </div>
                </div>

                <input
                  ref="thumbnailInputRef"
                  type="file"
                  accept="image/*"
                  multiple
                  style="display: none"
                  @change="handleThumbnailFileSelect"
                />
                <div class="thumbnail-grid">
                  <div
                    v-for="(item, idx) in thumbnailItems"
                    :key="item.id"
                    class="thumbnail-card"
                  >
                    <el-image
                      :src="
                        item.isLocal
                          ? item.url
                          : getPreviewImageUrl(item.url, {
                              width: 180,
                              height: 180,
                              quality: 85,
                              format: 'webp',
                            })
                      "
                      :preview-src-list="formThumbnailPreviewList"
                      :initial-index="idx"
                      preview-teleported
                      hide-on-click-modal
                      fit="contain"
                      class="thumbnail-card__image"
                    />
                    <span v-if="idx === 0" class="thumbnail-cover-badge">封面</span>
                    <div class="thumbnail-card__actions">
                      <button
                        v-if="idx > 0"
                        type="button"
                        class="thumbnail-card__btn"
                        @click.stop="setThumbnailAsCover(idx)"
                      >
                        设封面
                      </button>
                      <button
                        type="button"
                        class="thumbnail-card__btn thumbnail-card__btn--danger"
                        @click.stop="removeThumbnailAt(idx)"
                      >
                        <el-icon><Delete /></el-icon>
                      </button>
                    </div>
                  </div>
                  <div class="thumbnail-add-card" @click="triggerThumbnailSelect">
                    <el-icon class="upload-icon"><Plus /></el-icon>
                    <span class="upload-text">
                      {{ thumbnailItems.length ? '添加' : t('psdTemplate.upload') }}
                    </span>
                  </div>
                </div>
              </section>

              <!-- PSD 源文件 -->
              <section class="psd-pane-section psd-pane-section--last">
                <div class="psd-pane-section__head">
                  <span class="psd-pane-section__title">{{ t('psdTemplate.psdFile') }}</span>
                  <div class="psd-pane-section__actions">
                    <el-button
                      v-if="hasPsdSource"
                      size="small"
                      text
                      type="primary"
                      @click="openPreviewFromForm"
                    >
                      在线预览
                    </el-button>
                    <el-button
                      v-if="form.url"
                      size="small"
                      text
                      type="primary"
                      @click="() => copySourceFileUrl(form.url)"
                    >
                      {{ t('psdTemplate.copySourceUrl') }}
                    </el-button>
                    <el-upload
                      class="psd-file-upload-inline"
                      action="#"
                      :limit="1"
                      :file-list="fileList"
                      :show-file-list="false"
                      :on-change="handleFileChange"
                      :before-upload="beforeUpload"
                      :auto-upload="false"
                      :on-remove="handleFileRemove"
                      accept=".psd"
                    >
                      <el-button size="small" plain>
                        {{ hasPsdSource ? '替换 PSD' : t('psdTemplate.selectFile') }}
                      </el-button>
                    </el-upload>
                  </div>
                </div>

                <div v-if="psdFileInfo" class="psd-file-kv">
                  <div class="psd-file-kv__item psd-file-kv__item--full">
                    <span class="psd-file-kv__label">{{ t('psdTemplate.fileName') }}</span>
                    <span class="psd-file-kv__value">{{ psdFileInfo.name }}</span>
                  </div>
                  <div class="psd-file-kv__item">
                    <span class="psd-file-kv__label">{{ t('psdTemplate.size') }}</span>
                    <span class="psd-file-kv__value">{{ psdFileInfo.sizeLabel }}</span>
                  </div>
                  <div class="psd-file-kv__item">
                    <span class="psd-file-kv__label">{{ t('psdTemplate.pixelDimensions') }}</span>
                    <span class="psd-file-kv__value">{{ psdFileInfo.dimensionsLabel }}</span>
                  </div>
                  <div class="psd-file-kv__item">
                    <span class="psd-file-kv__label">{{ t('psdTemplate.format') }}</span>
                    <span class="psd-file-kv__value">{{ psdFileInfo.formatLabel }}</span>
                  </div>
                  <div class="psd-file-kv__item">
                    <span class="psd-file-kv__label">{{ t('psdTemplate.colorMode') }}</span>
                    <span class="psd-file-kv__value">{{ psdFileInfo.colorModeLabel }}</span>
                  </div>
                  <div
                    v-if="psdFileInfo.depthLabel !== '—' || psdFileInfo.channelLabel !== '—'"
                    class="psd-file-kv__item"
                  >
                    <span class="psd-file-kv__label">{{ t('psdTemplate.depthAndChannel') }}</span>
                    <span class="psd-file-kv__value">
                      {{ psdFileInfo.depthLabel }} / {{ psdFileInfo.channelLabel }}
                    </span>
                  </div>
                  <div class="psd-file-kv__item">
                    <span class="psd-file-kv__label">{{ t('psdTemplate.modifiedAt') }}</span>
                    <span class="psd-file-kv__value">{{ psdFileInfo.modifiedAtLabel }}</span>
                  </div>
                </div>
                <div v-else class="variant-empty-hint">
                  {{ isEdit ? t('psdTemplate.optionalReplace') : t('psdTemplate.optional') }}
                </div>
              </section>
            </div>

            <!-- 右栏：全高工作区（预定义配置方案 / 配置内容 / PSD信息） -->
            <div class="psd-pane psd-pane--right">
              <section class="psd-pane-section psd-pane-section--code">
                <div class="psd-code-bar">
                  <div class="psd-code-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      class="psd-code-tab"
                      :class="{ 'is-active': activeJsonTab === 'variants' }"
                      @click="activeJsonTab = 'variants'"
                    >
                      预定义配置方案
                      <span class="variant-count-badge">{{ (form.configVariants || []).length }}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      class="psd-code-tab"
                      :class="{ 'is-active': activeJsonTab === 'config' }"
                      @click="activeJsonTab = 'config'"
                    >
                      {{ t('psdTemplate.configContent') }}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      class="psd-code-tab"
                      :class="{ 'is-active': activeJsonTab === 'fileInfo' }"
                      @click="activeJsonTab = 'fileInfo'"
                    >
                      {{ t('psdTemplate.psdInfo') }}
                    </button>
                  </div>

                  <div class="psd-code-bar__actions">
                    <template v-if="activeJsonTab === 'variants'">
                      <el-input
                        v-if="(form.configVariants || []).length > 6"
                        v-model="variantSearchQuery"
                        size="small"
                        clearable
                        placeholder="筛选方案"
                        class="variant-search-input"
                      />
                      <el-button
                        v-if="(form.configVariants || []).length > 0"
                        size="small"
                        text
                        type="danger"
                        @click="clearAllVariants"
                      >
                        清空
                      </el-button>
                      <el-button size="small" type="primary" plain @click="openAddVariantDialog">
                        + 新增方案
                      </el-button>
                    </template>
                    <el-button
                      v-else
                      size="small"
                      text
                      type="primary"
                      @click="psdTemplateConfigGuideVisible = true"
                    >
                      配置教程
                    </el-button>
                  </div>
                </div>

                <div class="psd-code-body">
                  <!-- 全高预定义配置方案工作区 -->
                  <div v-show="activeJsonTab === 'variants'" class="psd-variants-panel">
                    <div
                      v-if="!(form.configVariants && form.configVariants.length)"
                      class="variant-empty-state"
                    >
                      <span class="variant-empty-state__text">暂无预定义配置方案</span>
                      <el-button size="small" type="primary" plain @click="openAddVariantDialog">
                        + 新增方案
                      </el-button>
                    </div>
                    <div v-else-if="!filteredConfigVariants.length" class="variant-empty-state">
                      <span class="variant-empty-state__text">没有匹配的方案</span>
                    </div>
                    <div v-else class="variant-grid">
                      <div
                        v-for="item in filteredConfigVariants"
                        :key="item.variant.variantId || item.index"
                        class="variant-card"
                        @click="openEditVariantDialog(item.index)"
                      >
                        <div class="variant-card__head">
                          <div class="variant-card__title-wrap">
                            <span class="variant-card__index">
                              #{{ String(item.index + 1).padStart(2, '0') }}
                            </span>
                            <span class="variant-card__name">
                              {{ item.variant.name || '未命名方案' }}
                            </span>
                          </div>
                          <div class="variant-card__actions" @click.stop>
                            <el-button
                              size="small"
                              text
                              type="primary"
                              @click="openEditVariantDialog(item.index)"
                            >
                              编辑
                            </el-button>
                            <el-button size="small" text @click="duplicateVariant(item.index)">
                              复制
                            </el-button>
                            <el-button
                              size="small"
                              text
                              type="danger"
                              @click="removeVariant(item.index)"
                            >
                              删除
                            </el-button>
                          </div>
                        </div>

                        <div
                          v-if="getVariantPreviewItems(item.variant).length"
                          class="variant-card__thumbs"
                        >
                          <div
                            v-for="(thumb, tIdx) in getVariantPreviewItems(item.variant).slice(0, 4)"
                            :key="`${thumb.url}_${tIdx}`"
                            class="variant-thumb"
                          >
                            <img
                              :src="getPreviewImageUrl(thumb.url, { width: 120, height: 120, quality: 80, format: 'webp' })"
                              class="variant-thumb__img"
                              loading="lazy"
                            />
                            <span class="variant-thumb__badge">{{ thumb.badge }}</span>
                          </div>
                          <span
                            v-if="getVariantPreviewItems(item.variant).length > 4"
                            class="variant-thumb-more"
                          >
                            +{{ getVariantPreviewItems(item.variant).length - 4 }}
                          </span>
                        </div>

                        <div class="variant-card__foot">
                          <span class="variant-card__chip">
                            {{ getVariantOverlayCount(item.variant) }} 个装饰图
                          </span>
                          <span
                            v-if="getVariantArtboardSummary(item.variant)"
                            class="variant-card__chip"
                          >
                            {{ getVariantArtboardSummary(item.variant) }}
                          </span>
                          <span v-if="item.variant.description" class="variant-card__desc">
                            {{ item.variant.description }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <el-form-item
                    v-show="activeJsonTab === 'config'"
                    prop="psdTemplateConfig"
                    class="json-code-form-item"
                  >
                    <el-input
                      v-model="form.psdTemplateConfigText"
                      type="textarea"
                      resize="none"
                      :placeholder="t('psdTemplate.configContentPlaceholder')"
                      class="json-code-textarea"
                    />
                  </el-form-item>

                  <el-form-item
                    v-show="activeJsonTab === 'fileInfo'"
                    prop="psdFileInfo"
                    class="json-code-form-item"
                  >
                    <el-input
                      v-model="form.psdFileInfoText"
                      type="textarea"
                      resize="none"
                      :placeholder="t('psdTemplate.psdInfoPlaceholder')"
                      class="json-code-textarea"
                    />
                  </el-form-item>
                </div>
              </section>
            </div>
          </div>
        </el-form>
      </div>

      <template #footer>
        <div class="psd-template-dialog-footer">
          <div class="footer-right">
            <el-button @click="dialogVisible = false">{{ t('common.cancel') }}</el-button>
            <el-button type="primary" @click="submitForm" :loading="submitLoading">
              {{ isEdit ? t('psdTemplate.saveAndUpload') : t('psdTemplate.createAndUpload') }}
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="psdTemplateConfigGuideVisible"
      :title="t('psdTemplate.configTutorial')"
      fullscreen
      append-to-body
      destroy-on-close
      class="psd-config-guide-dialog"
    >
      <div class="psd-config-guide">
        <section class="psd-config-guide__section">
          <h3>{{ t('psdTemplate.matchMethod') }}</h3>
          <p>
            {{ t('psdTemplate.matchMethodDesc1') }} <code>smart_objects</code>{{ t('psdTemplate.matchMethodDesc2') }}
            <code>smart_object_name</code>{{ t('psdTemplate.matchMethodDesc3') }}
          </p>
          <div class="psd-config-guide__flow">
            <span>{{ t('psdTemplate.flowGroupImage') }}</span>
            <el-icon><DArrowRight /></el-icon>
            <span>{{ t('psdTemplate.flowConfigItem') }}</span>
            <el-icon><DArrowRight /></el-icon>
            <span>{{ t('psdTemplate.flowSmartObject') }}</span>
          </div>
        </section>

        <section class="psd-config-guide__section">
          <h3>{{ t('psdTemplate.orderExample') }}</h3>
          <p>{{ t('psdTemplate.orderExampleDesc1') }} <code>a</code>、<code>b</code>、<code>c</code>{{ t('psdTemplate.orderExampleDesc2') }}</p>
          <div class="psd-config-guide__mapping">
            <div><strong>{{ t('psdTemplate.imageOrder', { n: 1 }) }}</strong><span>{{ t('psdTemplate.smartObjectName', { name: 'b' }) }}</span></div>
            <div><strong>{{ t('psdTemplate.imageOrder', { n: 2 }) }}</strong><span>{{ t('psdTemplate.smartObjectName', { name: 'c' }) }}</span></div>
            <div><strong>{{ t('psdTemplate.imageOrder', { n: 3 }) }}</strong><span>{{ t('psdTemplate.smartObjectName', { name: 'a' }) }}</span></div>
          </div>
        </section>

        <section class="psd-config-guide__section">
          <h3>{{ t('psdTemplate.paramDocs') }}</h3>
          <div class="psd-config-guide__params">
            <div class="psd-config-guide__param">
              <h4><code>resize_mode</code></h4>
              <p>{{ t('psdTemplate.resizeModeDesc') }}</p>
              <ul>
                <li><code>contain</code> — {{ t('psdTemplate.resizeModeContain') }}</li>
                <li><code>cover</code> — {{ t('psdTemplate.resizeModeCover') }}</li>
                <li><code>stretch</code> — {{ t('psdTemplate.resizeModeStretch') }}</li>
                <li><code>custom</code> — {{ t('psdTemplate.resizeModeCustom') }}</li>
              </ul>
            </div>
            <div class="psd-config-guide__param">
              <h4><code>background_image_path</code></h4>
              <p>{{ t('psdTemplate.bgImagePathDesc') }}</p>
            </div>
            <div class="psd-config-guide__param">
              <h4><code>rotation</code></h4>
              <p>{{ t('psdTemplate.rotationDesc') }}</p>
            </div>
            <div class="psd-config-guide__param">
              <h4><code>tile_size</code></h4>
              <p>{{ t('psdTemplate.tileSizeDesc') }}</p>
            </div>
            <div class="psd-config-guide__param">
              <h4><code>smart_object_name</code></h4>
              <p>{{ t('psdTemplate.smartObjectNameDesc') }}</p>
            </div>
            <div class="psd-config-guide__param">
              <h4><code>defaults</code></h4>
              <p>{{ t('psdTemplate.defaultsDesc') }}</p>
            </div>
            <div class="psd-config-guide__param">
              <h4><code>overlays</code></h4>
              <p>{{ t('psdTemplate.overlaysDesc') }}</p>
              <ul>
                <li><code>artboard</code> — {{ t('psdTemplate.overlayArtboardDesc') }}</li>
                <li><code>images</code> — {{ t('psdTemplate.overlayImagesDesc') }}</li>
                <li><code>position</code> — {{ t('psdTemplate.overlayPositionDesc') }}</li>
                <li><code>size</code> — {{ t('psdTemplate.overlaySizeDesc') }}</li>
                <li><code>opacity</code> — {{ t('psdTemplate.overlayOpacityDesc') }}</li>
              </ul>
            </div>
          </div>
        </section>

        <section class="psd-config-guide__section">
          <h3>{{ t('psdTemplate.configExample') }}</h3>
          <pre class="psd-config-guide__code"><code>{{ psdTemplateConfigGuideExample }}</code></pre>
          <p class="psd-config-guide__note">
            {{ t('psdTemplate.guideNote1') }} <code>image_path</code>{{ t('psdTemplate.guideNote2') }}
          </p>
        </section>
      </div>

      <template #footer>
        <el-button :icon="DocumentCopy" @click="copyPsdTemplateConfigGuideExample">
          {{ t('psdTemplate.copyExample') }}
        </el-button>
        <el-button type="primary" @click="applyPsdTemplateConfigGuideExample">{{ t('psdTemplate.applyConfig') }}</el-button>
        <el-button @click="psdTemplateConfigGuideVisible = false">{{ t('psdTemplate.close') }}</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="psdFileInfoDialogVisible"
      :title="t('psdTemplate.psdFileInfo')"
      fullscreen
      :destroy-on-close="true"
    >
      <div class="psd-info-fullscreen-content">
        <div class="psd-info-header">
          <div class="psd-info-title">
            <span>{{ t('psdTemplate.templateNameColon') }}</span>
            <strong>{{ currentPsdFileInfoRow?.name || t('psdTemplate.unknown') }}</strong>
          </div>
        </div>
        <div class="psd-info-body">
          <pre class="psd-info-json-fullscreen">{{
            formatPsdInfo(currentPsdFileInfoRow?.psdFileInfo)
          }}</pre>
        </div>
      </div>
      <template #footer>
        <el-button type="primary" @click="psdFileInfoDialogVisible = false">{{ t('psdTemplate.close') }}</el-button>
      </template>
    </el-dialog>

    <!-- AI生成内容弹窗 -->
    <el-dialog
      v-model="aiGenDialogVisible"
      :title="t('psdTemplate.aiAutoGenerateContent')"
      width="500px"
      align-center
      :destroy-on-close="true"
    >
      <div style="margin-bottom: 16px; font-size: 15px; color: #888">
        <span style="font-size: 13px; color: #f56c6c"> {{ t('psdTemplate.aiThumbnailRequired') }} </span>
      </div>
      <el-input
        v-model="aiGenPrompt"
        type="textarea"
        :rows="6"
        :placeholder="t('psdTemplate.aiPromptPlaceholder')"
        :autosize="{ minRows: 6, maxRows: 10 }"
        style="width: 100%; min-height: 120px; font-size: 16px; resize: vertical"
      />
      <template #footer>
        <el-button @click="aiGenDialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" :loading="aiGenDialogLoading" @click="submitAiGenDialog"
          >{{ t('common.confirm') }}</el-button
        >
      </template>
    </el-dialog>

    <!-- psd模板配置全屏弹窗 -->
    <el-dialog
      v-model="psdInfoDialogVisible"
      :title="t('psdTemplate.psdTemplateConfig')"
      fullscreen
      :destroy-on-close="true"
    >
      <div class="psd-info-fullscreen-content">
        <div class="psd-info-header">
          <div class="psd-info-title">
            <span>{{ t('psdTemplate.templateNameColon') }}</span>
            <strong>{{ currentPsdInfoRow?.name || t('psdTemplate.unknown') }}</strong>
          </div>
        </div>
        <div class="psd-info-body">
          <pre class="psd-info-json-fullscreen">{{
            formatPsdInfo(currentPsdInfoRow?.psdTemplateConfig)
          }}</pre>
        </div>
      </div>
      <template #footer>
        <el-button type="primary" @click="psdInfoDialogVisible = false">{{ t('psdTemplate.close') }}</el-button>
      </template>
    </el-dialog>
    <!-- 查看分享记录弹窗 -->
    <el-dialog
      v-model="shareRecordsDialogVisible"
      :title="t('psdTemplate.shareRecordsWithName', { name: shareRecordsResourceName })"
      width="600px"
      destroy-on-close
    >
      <div v-loading="shareRecordsLoading">
        <el-empty v-if="!shareRecordsLoading && shareRecordsList.length === 0" :description="t('psdTemplate.noShareRecords')" />
        <el-table v-else :data="shareRecordsList" style="width: 100%">
          <el-table-column prop="userName" :label="t('psdTemplate.sharedTo')" min-width="120">
            <template #default="{ row }">
              <span>{{ row.userName || row.userId }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="shareType" :label="t('psdTemplate.shareType')" width="120">
            <template #default="{ row }">
              <el-tag v-if="row.shareType === 'shared'" type="warning" size="small" effect="light">{{ t('psdTemplate.quickShare') }}</el-tag>
              <el-tag v-else-if="row.shareType === 'copy'" type="success" size="small" effect="light">{{ t('psdTemplate.physicalCopy') }}</el-tag>
              <el-tag v-else type="info" size="small" effect="plain">{{ row.shareType || '-' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="createTime" :label="t('psdTemplate.shareTime')" width="180">
            <template #default="{ row }">
              {{ formatTimestamp(row.createTime) }}
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-dialog>

    <!-- PSD 在线预览弹窗 -->
    <PsdPreviewDialog
      v-model:visible="psdPreviewVisible"
      :file="psdPreviewFile"
      :url="psdPreviewUrl"
      :name="psdPreviewName"
      :can-set-thumbnail="psdPreviewCanSetThumbnail"
      @thumbnail="handlePsdPreviewThumbnail"
    />

    <!-- 预定义配置方案编辑弹窗 -->
    <PsdConfigVariantEditorDialog
      v-model="variantEditorVisible"
      :title="variantEditorTitle"
      :initial-value="editingVariantDraft"
      :template-thumbnail="primaryFormThumbnail"
      :template-file-info="form.psdFileInfo"
      @confirm="handleVariantEditorConfirm"
    />
  </ContentWrap>

  <el-dialog
    v-model="psdTemplateUserTransferDialogVisible"
    :title="psdTemplateUserTransferDialogTitle"
    width="560px"
    align-center
    :close-on-click-modal="false"
    @closed="resetPsdTemplateUserTransferDialog"
  >
    <div class="sticker-user-transfer-dialog">



      <el-form label-width="96px" class="sticker-user-transfer-form">
        <el-form-item :label="t('psdTemplate.targetUser')" required>
          <el-select
            v-model="psdTemplateUserTransferTargetUserId"
            class="sticker-user-transfer-form__select"
            filterable
            clearable
            :loading="psdTemplateUserTransferUsersLoading"
            :placeholder="t('psdTemplate.selectTargetUser')"
          >
            <el-option
              v-for="item in psdTemplateUserTransferUserOptions"
              :key="item.id"
              :label="item.label"
              :value="item.id"
            >
              <div class="sticker-user-transfer-option">
                <div class="sticker-user-transfer-option__main">
                  <span>{{ item.name || item.account || t('psdTemplate.userWithId', { id: item.id }) }}</span>
                  <el-tag v-if="item.isAdmin" size="small" type="warning">{{ t('psdTemplate.admin') }}</el-tag>
                </div>
                <span class="sticker-user-transfer-option__meta">
                  {{ item.account || t('psdTemplate.idWithValue', { id: item.id }) }}
                </span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>

        <el-form-item :label="t('psdTemplate.templateCount')">
          <el-tag type="info">{{ psdTemplateUserTransferIds.length }}</el-tag>
        </el-form-item>

        <el-form-item :label="t('psdTemplate.selectedTemplates')">
          <div class="sticker-user-transfer-preview">
            <el-tag
              v-for="item in psdTemplateUserTransferPreviewItems"
              :key="item.id"
              size="small"
              effect="plain"
            >
              {{ item.label }}
            </el-tag>
            <span
              v-if="psdTemplateUserTransferIds.length > psdTemplateUserTransferPreviewItems.length"
              class="sticker-user-transfer-preview__more"
            >
              {{ t('psdTemplate.moreItems', { count: psdTemplateUserTransferIds.length }) }}
            </span>
          </div>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="psdTemplateUserTransferDialogVisible = false">{{ t('common.cancel') }}</el-button>
      <el-button
        type="primary"
        :loading="psdTemplateUserTransferSubmitting"
        @click="submitPsdTemplateUserTransfer"
      >
        {{ psdTemplateUserTransferSubmitText }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="tsx">
import { ref, reactive, computed, watchEffect, nextTick } from "vue";
import {
  buildOperationColumn,
  buildTimeColumn,
  commonGridOptions,
} from "@/common/table";
import { formatTimestamp } from "@/common/date";
import { useUserStore } from "@/store/modules/user";
import { sortTypeOptions, defaultSortingValue } from "@/common/sort";
import { ElMessage, ElMessageBox, ElNotification } from "element-plus";
import FolderTree from "@/components/material/FolderTree.vue";
import TableRowDragHandle from "@/components/TableRowDragHandle/index.vue";
// import { getShopProductCategoryList, deleteShopProductCategory, editShopProductCategory, addShopProductCategory } from "@/api/shop";
import {
  Search,
  Plus,
  Delete,
  Edit,
  InfoFilled,
  DocumentCopy,
  DArrowLeft,
  DArrowRight,
  Share,
  ArrowDown,
  TopRight,
  Connection,
  View,
  MagicStick,
} from "@element-plus/icons-vue";
import { useWindowSize, useLocalStorage, useClipboard } from "@vueuse/core";
import type { VxeGridProps } from "vxe-table";
import { psdTemplateApi } from "@/api/psdTemplate";
import { ResourceLibraryApi } from "@/api/resource-library";
import { uploadToCOS } from "@/api/cos";
import { getUserList } from "@/api/user";
import ContentWrap from "@/components/ContentWrap/src/ContentWrap.vue";
import ListPageLayout from "@/components/ListPageLayout/index.vue";
import Pagination from "@/components/Pagination/index.vue";
import { getPreviewImageUrl } from "@/utils/image";
import { getPrimaryThumbnail, normalizeThumbnailList } from "@/utils/thumbnail";
import { downloadFileByElement } from "@/common/download";
import {
  SIZE_SHAPE_UI_CONFIGS as sizeConfigs,
  getFullLabel,
  getSizeShapeUiConfig,
} from "../index/sizeShapeConfig";
import { useFolderRowDrag } from "@/hooks/useFolderRowDrag";
import { FOLDER_FILTER, convertFolderIdToApiParam } from "@/constants/folder";
import { isQueuedAiTaskResult, notifyQueuedAiTask, unwrapAiTaskResult } from "@/utils/aiTask";
import {
  createGlobalUploadTask,
  updateGlobalUploadTask,
  type GlobalUploadTask,
} from "@/services/globalUploadTasks";
import { useI18n } from "@/hooks/web/useI18n";
import PsdPreviewDialog from "@/components/PsdPreview/PsdPreviewDialog.vue";
import PsdConfigVariantEditorDialog, {
  type PsdConfigVariantDraft,
} from "@/components/PsdTemplateConfigEditor/PsdConfigVariantEditorDialog.vue";

const { t } = useI18n();

const userStore = useUserStore();
const isAdmin = computed(() => userStore.user?.isAdmin ?? false);

const FOLDER_CATEGORY = "psdtemplate";
const cutoutModeOptions = [
  { label: t('psdTemplate.cutout'), value: "CUTOUT" },
  { label: t('psdTemplate.nonCutout'), value: "NON_CUTOUT" },
];
const psdTemplateConfigGuideExample = JSON.stringify(
  {
    defaults: {
      resize_mode: "contain",
      background_image_path: "",
      rotation: 0,
      tile_size: 512,
    },
    smart_objects: [
      { smart_object_name: "sticker", resize_mode: "cover", background_image_path: "", rotation: 0 },
      { smart_object_name: "background", resize_mode: "cover", fixed_image_url: "", disabled: false, rotation: 0 },
    ],
    overlays: [
      {
        artboard: 1,
        images: [
          {
            image_path: "D:\\badges\\sale.png",
            position: { x: 82, y: 4, unit: "%" },
            size: { width: 15, unit: "%" },
            opacity: 100,
          },
        ],
      },
      {
        artboard: 3,
        images: [
          {
            image_path: "D:\\badges\\sale.png",
            position: { x: 82, y: 4, unit: "%" },
            size: { width: 15, unit: "%" },
          },
        ],
      },
    ],
    verbose: true,
  },
  null,
  2,
);

const getCutoutModeLabel = (mode: string) => {
  const map = {
    CUTOUT: t('psdTemplate.cutout'),
    NON_CUTOUT: t('psdTemplate.nonCutout'),
  };
  return map[mode] || mode;
};

// 查询条件
const queryParams = reactive({
  currentPage: 1,
  pageSize: 20,
  sortingFields: defaultSortingValue(),
  name: "",
  id: "", // ID搜索
  searchKeyword: "", // 搜索关键字（支持名称、关键词、描述）
  enabled: undefined as boolean | undefined, // 是否可用筛选
  suitableSizesArray: [] as string[], // 适合尺寸筛选（多选）
  cutoutModesArray: [] as string[], // 抠图支持筛选（多选）
  folderId: FOLDER_FILTER.ALL as string | null, // 文件夹ID（默认显示全部）
});

const { height } = useWindowSize();

const gridOptions = ref<VxeGridProps<any>>({
  ...(commonGridOptions as VxeGridProps<any>),
  maxHeight: Math.max(height.value - 280, 360),
  columns: [
    {
      title: "",
      field: "dragHandle",
      width: 34,
      showOverflow: false,
      align: "center",
      slots: {
        default: "dragHandleSlot",
      },
    },
    { type: "checkbox", width: 42, showOverflow: true },
    {
      title: t('psdTemplate.thumbnail'),
      field: "thumbnail",
      width: 180,
      showOverflow: false,
      slots: {
        default: "thumbnailSlot",
      },
    },
    {
      title: t('psdTemplate.psdTemplateName'),
      field: "name",
      minWidth: 260,
      showOverflow: false,
      slots: {
        default: "nameSlot",
      },
    },
    {
      title: t('psdTemplate.pathStatus'),
      field: "pathStatus",
      width: 140,
      showOverflow: true,
      slots: {
        default: "pathStatusSlot",
      },
    },
    {
      title: t('psdTemplate.enabled'),
      field: "enabled",
      width: 100,
      showOverflow: true,
      slots: {
        default: "enabledSlot",
      },
    },
    buildTimeColumn(t('common.createTime'), "createTime"),
    buildOperationColumn("operationDefaultSlot", undefined, {
      showOverflow: false,
    }),
  ],
} as VxeGridProps<any>);

watchEffect(() => {
  gridOptions.value.maxHeight = Math.max(height.value - 280, 360);
});

const dataSource = ref([]);
const loading = ref(false);
const ids = ref([]);
const single = ref(false);
const total = ref(0);
const formRef = ref();
const dialogTitle = ref("");
const dialogVisible = ref(false);
const isEdit = ref(true);
const activeJsonTab = ref<"variants" | "config" | "fileInfo">("variants");
const variantSearchQuery = ref("");

const { copy } = useClipboard();
async function copyId(id: string) {
  const text = String(id || "").trim();
  if (!text) return;
  try {
    await copy(text);
    ElMessage.success(t("common.copySuccess") || "已复制模板 ID");
  } catch {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      ElMessage.success(t("common.copySuccess") || "已复制模板 ID");
    } catch {
      ElMessage.error(t("common.copyError") || "复制失败");
    }
  }
}

async function copySourceFileUrl(url?: string | null) {
  const sourceUrl = String(url || "").trim();
  if (!sourceUrl) {
    ElMessage.warning(t('psdTemplate.noSourceFileUrl'));
    return;
  }
  try {
    await copy(sourceUrl);
    ElMessage.success(t('common.copySuccess'));
  } catch {
    ElMessage.error(t('common.copyError'));
  }
}
const submitLoading = ref(false);
type PsdTemplateUserTransferAction = "share" | "copy" | "move";
type PsdTemplateUserTransferUserOption = {
  id: string;
  name?: string;
  account?: string;
  label: string;
  isAdmin?: boolean;
};
const psdTemplateUserTransferDialogVisible = ref(false);
const psdTemplateUserTransferSubmitting = ref(false);
const psdTemplateUserTransferUsersLoading = ref(false);
const psdTemplateUserTransferUsersLoaded = ref(false);
const psdTemplateUserTransferAction = ref<PsdTemplateUserTransferAction>("share");
const psdTemplateUserTransferIds = ref<string[]>([]);
const psdTemplateUserTransferTargetUserId = ref("");
const psdTemplateUserTransferUserOptions = ref<PsdTemplateUserTransferUserOption[]>([]);
const psdTemplateUserTransferDialogTitle = computed(() => {
  if (psdTemplateUserTransferAction.value === "share") return t('psdTemplate.quickShareTemplateTitle');
  if (psdTemplateUserTransferAction.value === "copy") return t('psdTemplate.copyTemplateTitle');
  return t('psdTemplate.transferTemplateTitle');
});
const psdTemplateUserTransferSubmitText = computed(() => {
  if (psdTemplateUserTransferAction.value === "share") return t('material.confirmQuickShare');
  if (psdTemplateUserTransferAction.value === "copy") return t('material.confirmCopy');
  return t('material.confirmTransfer');
});
const psdTemplateUserTransferPreviewItems = computed(() =>
  psdTemplateUserTransferIds.value.slice(0, 5).map((id) => {
    const row = dataSource.value.find((item: any) => String(item.id) === String(id));
    return {
      id: String(id),
      label: row?.name || t('psdTemplate.idWithValue', { id }),
    };
  }),
);

// 查看分享记录
const shareRecordsDialogVisible = ref(false);
const shareRecordsLoading = ref(false);
const shareRecordsList = ref<any[]>([]);
const shareRecordsTotal = ref(0);
const shareRecordsResourceName = ref('');

// 拖拽状态（拖模板 -> 文件夹）
const {
  dragState,
  setupRowDrag,
  handleFolderDragOver,
  handleFolderDragLeave,
  resetAfterDrop,
  markExternalFolderDropHandled,
} = useFolderRowDrag({
  gridClass: "psd-template-dnd-grid",
  dataSource,
  selectedIds: ids,
  onDropToFolder: handleFolderDrop,
});

async function getList() {
  loading.value = true;

  const { suitableSizesArray, cutoutModesArray, ...restQueryParams } = queryParams;

  let params = {
    ...restQueryParams,
    // 转换文件夹ID为后端API参数
    folderId: convertFolderIdToApiParam(queryParams.folderId),
    suitableSizes: suitableSizesArray?.length ? suitableSizesArray.join(",") : undefined,
    cutoutModes: cutoutModesArray?.length ? cutoutModesArray.join(",") : undefined,
  };

  let res = await psdTemplateApi
    .getPsdTemplatePage({
      ...params,
      // 列表精简字段，完整信息通过详情接口获取
      lite: true,
    })
    .catch(() => {})
    .finally(() => {
      loading.value = false;
    });
  // convert suitableSizes field to array for easier handling
  dataSource.value = (res.list || []).map((item) => {
    if (item && typeof item.suitableSizes === "string") {
      try {
        item.suitableSizes = item.suitableSizes ? item.suitableSizes.split(",") : [];
      } catch (e) {
        item.suitableSizes = [];
      }
    }
    if (item && typeof item.cutoutModes === "string") {
      try {
        item.cutoutModes = item.cutoutModes
          ? item.cutoutModes
              .split(",")
              .map((mode) => mode.trim())
              .filter(Boolean)
          : [];
      } catch (e) {
        item.cutoutModes = [];
      }
    }
    return item;
  });
  total.value = res.total;
  ids.value = [];

  // 列表渲染完成后挂载拖拽
  nextTick(setupRowDrag);
}

function ensurePsdTemplateAdminOperation() {
  if (!isAdmin.value) {
    ElMessage.warning(t('psdTemplate.adminOnlyOperation'));
    return false;
  }
  return true;
}

async function loadPsdTemplateTransferUserOptions() {
  if (psdTemplateUserTransferUsersLoaded.value || psdTemplateUserTransferUsersLoading.value) {
    return;
  }

  psdTemplateUserTransferUsersLoading.value = true;
  try {
    const res = await getUserList({
      currentPage: 1,
      pageSize: 1000,
    });
    const list = Array.isArray(res?.list) ? res.list : [];
    psdTemplateUserTransferUserOptions.value = list.map((item: any) => ({
      id: String(item.id),
      name: item.name || "",
      account: item.account || "",
      label: item.name || item.account || t('psdTemplate.userWithId', { id: item.id }),
      isAdmin: !!item.isAdmin,
    }));
    psdTemplateUserTransferUsersLoaded.value = true;
  } catch (error: any) {
    ElMessage.error(error?.message || t('material.userListLoadFailed'));
  } finally {
    psdTemplateUserTransferUsersLoading.value = false;
  }
}

function resetPsdTemplateUserTransferDialog() {
  psdTemplateUserTransferSubmitting.value = false;
  psdTemplateUserTransferAction.value = "copy";
  psdTemplateUserTransferIds.value = [];
  psdTemplateUserTransferTargetUserId.value = "";
}

async function openPsdTemplateUserTransferDialog(
  action: PsdTemplateUserTransferAction,
  row?: any,
) {
  if (action === "move" && !ensurePsdTemplateAdminOperation()) {
    return;
  }

  const targetIds = row
    ? [String(row.id)]
    : (Array.isArray(ids.value) ? ids.value : []).map((id) => String(id)).filter(Boolean);

  if (!targetIds.length) {
    ElMessage.warning(t('psdTemplate.selectTemplatesToOperate'));
    return;
  }

  psdTemplateUserTransferAction.value = action;
  psdTemplateUserTransferIds.value = Array.from(new Set(targetIds));
  psdTemplateUserTransferTargetUserId.value = "";
  await loadPsdTemplateTransferUserOptions();
  psdTemplateUserTransferDialogVisible.value = true;
}

async function submitPsdTemplateUserTransfer() {
  if (psdTemplateUserTransferAction.value === "move" && !ensurePsdTemplateAdminOperation()) {
    return;
  }

  if (!psdTemplateUserTransferIds.value.length) {
    ElMessage.warning(t('psdTemplate.selectTemplatesToOperate'));
    return;
  }

  if (!psdTemplateUserTransferTargetUserId.value) {
    ElMessage.warning(t('psdTemplate.selectTargetUser'));
    return;
  }

  psdTemplateUserTransferSubmitting.value = true;
  const actionLabel =
    psdTemplateUserTransferAction.value === "share"
      ? t('psdTemplate.quickShare')
      : psdTemplateUserTransferAction.value === "copy"
      ? t('psdTemplate.copyCopy')
      : t('material.transfer');

  try {
    const payload = {
      ids: psdTemplateUserTransferIds.value,
      targetUserId: psdTemplateUserTransferTargetUserId.value,
    };
    const res =
      psdTemplateUserTransferAction.value === "share"
        ? await psdTemplateApi.shareToUser(payload)
        : psdTemplateUserTransferAction.value === "copy"
        ? await psdTemplateApi.copyToUser(payload)
        : await psdTemplateApi.moveToUser(payload);
    const result = res || {};

    const successCount = Array.isArray(result?.list)
      ? result.list.length
      : Number(result?.total || 0);
    const failedCount = Array.isArray(result?.failed) ? result.failed.length : 0;
    const warningCount = Array.isArray(result?.warnings) ? result.warnings.length : 0;

    if (successCount > 0) {
      const failedText = failedCount ? t('material.failedCountText', { count: failedCount }) : '';
      const warningText = warningCount ? t('material.warningCountText', { count: warningCount }) : '';
      ElNotification.success(
        t('material.transferSuccessSummary', { actionLabel, successCount, failedText, warningText }),
      );
      psdTemplateUserTransferDialogVisible.value = false;
      ids.value = [];
      await getList();
    } else if (failedCount > 0) {
      ElMessage.error(t('material.transferFailedCount', { actionLabel, count: failedCount }));
    } else {
      ElMessage.warning(t('psdTemplate.nothingProcessed'));
    }

    if (failedCount > 0) {
      ElNotification.warning({
        title: t('material.failedDetailTitle', { actionLabel }),
        message: result.failed
          .slice(0, 3)
          .map((item: any) => `${item.id}: ${item.message}`)
          .join("；"),
        duration: 6000,
      });
    }

    if (warningCount > 0) {
      ElNotification.warning({
        title: t('material.completedWithWarning', { actionLabel }),
        message: result.warnings
          .slice(0, 3)
          .map((item: any) => `${item.id}: ${item.message}`)
          .join("；"),
        duration: 6000,
      });
    }
  } catch (error: any) {
    ElMessage.error(error?.message || t('material.actionFailed', { actionLabel }));
  } finally {
    psdTemplateUserTransferSubmitting.value = false;
  }
}

getList();

// ============= 文件夹相关 =============
const folderTreeCollapsed = useLocalStorage("psd_template_folder_collapsed", false);
const selectedFolderId = ref<string | null>(FOLDER_FILTER.ALL); // 默认选中"全部"

function handleFolderChange(payload: { folderId: string | null }) {
  // 直接使用传入的 folderId，现在使用明确的常量标识
  queryParams.folderId = payload.folderId || FOLDER_FILTER.ALL;
  queryParams.currentPage = 1;
  getList();
}

async function handleFolderDrop(payload: { data: any }) {
  markExternalFolderDropHandled();
  if (!dragState.draggingIds.length) return;

  // 使用新的常量标识处理目标文件夹ID
  let targetFolderId: string | null = null;
  if (payload.data.id === FOLDER_FILTER.NOT_GROUP) {
    targetFolderId = FOLDER_FILTER.NOT_GROUP; // 拖到未分组
  } else if (payload.data.id === FOLDER_FILTER.ALL) {
    // 不允许拖到"全部"
    ElMessage.warning(t('psdTemplate.cannotMoveToAll'));
    resetAfterDrop();
    return;
  } else {
    targetFolderId = payload.data.id; // 普通文件夹
  }

  const targetPath = payload.data.path || "";
  const movingIds = [...dragState.draggingIds];

  try {
    await psdTemplateApi.batchMove({
      ids: movingIds,
      folderId: convertFolderIdToApiParam(targetFolderId),
    });
    ElMessage.success(
      t('psdTemplate.movedToFolder', {
        count: movingIds.length,
        path: targetPath || t('psdTemplate.ungrouped'),
      }),
    );

    // Stay in the current folder, just refresh the list
    await getList();
    ids.value = [];
  } catch (error) {
    ElMessage.error((error as Error).message || t('material.moveFailed'));
  } finally {
    resetAfterDrop();
  }
}

function handleQuerySuitableSizesChange() {
  queryParams.currentPage = 1;
  getList();
}

function handleQueryCutoutModesChange() {
  queryParams.currentPage = 1;
  getList();
}

async function handleDelete(row?) {
  let delIds: any = null;
  if (row) {
    delIds = [row.id];
  } else if (!ids.value.length) {
    return ElMessage.warning(t('material.selectDataToDelete'));
  } else {
    delIds = [...ids.value];
  }

  const targetItems = delIds.map(
    (id: any) =>
      dataSource.value.find((item: any) => String(item.id) === String(id)) ||
      (row && String(row.id) === String(id) ? row : null),
  ).filter(Boolean);

  const sharedItems = targetItems.filter(
    (item: any) =>
      item.isShared ||
      item.resourceLibraryId ||
      item.shareType ||
      (item.sourceUserId && String(item.sourceUserId) !== String(item.userId)),
  );

  let confirmMsg = t('material.confirmDeleteData');
  if (sharedItems.length > 0) {
    const sampleNames = sharedItems
      .slice(0, 3)
      .map((i: any) => `「${i.name || i.id}」`)
      .join('、');
    const moreText = sharedItems.length > 3 ? ` 等共 ${sharedItems.length} 项` : '';
    confirmMsg = `选中的PSD模板中包含已发布到素材中心或已共享给其他用户的资源（如 ${sampleNames}${moreText}）。删除后相关记录将被移除，是否确认继续删除？`;
  }

  try {
    await ElMessageBox.confirm(confirmMsg, t('material.deleteTip'), {
      confirmButtonText: t('operation.confirm'),
      cancelButtonText: t('common.cancel'),
      type: sharedItems.length > 0 ? 'warning' : 'error',
    });

    await psdTemplateApi.deleteShopTemplate({ ids: delIds });
    ElMessage.success(t('common.deleteSuccess'));
    ids.value = ids.value.filter((id: any) => !delIds.includes(id));
    getList();
  } catch (error: any) {
    if (error === 'cancel' || error === 'close' || error?.action === 'cancel' || error?.action === 'close') {
      return;
    }
    console.error('删除失败:', error);
    ElMessage.error(error?.message || t('material.deleteFailed'));
  }
}

function handleAdd() {
  isEdit.value = false;
  activeJsonTab.value = "config";
  dialogVisible.value = true;
  dialogTitle.value = t('psdTemplate.createTemplate');
  originalPsdSize.value = 0;
  originalPsdFileInfo.value = null;
  form.value = {
    id: "",
    file: null,
    name: "",
    description: "",
    keywords: "",
    windowsLocalPath: "",
    thumbnail: [] as string[],
    psdFileInfo: createDefaultPsdFileInfo(),
    psdFileInfoText: stringifyPsdInfo(createDefaultPsdFileInfo()),
    psdTemplateConfig: createDefaultPsdTemplateConfig(),
    psdTemplateConfigText: stringifyPsdTemplateConfig(createDefaultPsdTemplateConfig()),
    configVariants: [],
    enabled: false, // 默认不可用
    size: 0,
    suitableSizesArray: [],
    cutoutModesArray: [],
  };
  resetSelectedFileState();
  resetThumbnailLocalState();
}

function applyRowToForm(row: any) {
  originalPsdSize.value = Number(row.size || 0);
  originalPsdFileInfo.value = row.psdFileInfo ?? null;
  const rawVariants = Array.isArray(row.configVariants)
    ? row.configVariants
    : Array.isArray(row.meta?.configVariants)
      ? row.meta.configVariants
      : [];

  const normalizedThumbnails = normalizeThumbnailList(row.thumbnail);
  form.value = {
    ...row,
    thumbnail: normalizedThumbnails,
    configVariants: JSON.parse(JSON.stringify(rawVariants)),
    enabled: row.enabled !== undefined ? row.enabled : false, // 确保enabled有默认值
    suitableSizesArray: Array.isArray(row.suitableSizes)
      ? row.suitableSizes
      : row.suitableSizes
        ? row.suitableSizes.split(",")
        : [],
    cutoutModesArray: Array.isArray(row.cutoutModes)
      ? row.cutoutModes
      : row.cutoutModes
        ? row.cutoutModes.split(",")
        : [],
  };
  resetSelectedFileState();
  // 详情/编辑场景没有重新选择本地文件，需用已落库数据还原「文件信息」展示，
  // 否则文件名、文件大小、尺寸等区块（v-if="psdFileInfo"）不会渲染
  psdFileInfo.value = buildPsdFileInfoFromRow(row);

  // 处理psdTemplateConfig：如果是对象，转换为JSON字符串显示
  form.value.psdFileInfoText = stringifyPsdInfo(form.value.psdFileInfo || createDefaultPsdFileInfo());

  if (form.value.psdTemplateConfig) {
    try {
      form.value.psdTemplateConfigText =
        typeof form.value.psdTemplateConfig === "string"
          ? form.value.psdTemplateConfig
          : JSON.stringify(form.value.psdTemplateConfig, null, 2);
    } catch (e) {
      form.value.psdTemplateConfigText = "";
    }
  } else {
    // 无配置时预填默认配置，与新建行为一致，避免编辑时显示空白
    form.value.psdTemplateConfigText = stringifyPsdTemplateConfig(createDefaultPsdTemplateConfig());
  }

  syncThumbnailItemsFromValue(normalizedThumbnails);
}

async function handleEdit(row) {
  isEdit.value = true;
  activeJsonTab.value = "variants";
  variantSearchQuery.value = "";
  dialogVisible.value = true;
  dialogTitle.value = row?.name || t('common.edit');
  // 先用行内数据立即打开，再拉取完整数据（列表为 lite 数据，缺 psdTemplateConfig/psdFileInfo/描述等字段）
  applyRowToForm(row);
  try {
    const detail: any = await psdTemplateApi.getPsdTemplateDetail(row.id);
    if (detail && detail.id && dialogVisible.value && form.value.id === row.id) {
      const pendingLocalThumbs = thumbnailItems.value.filter((item) => item.isLocal);
      applyRowToForm({ ...row, ...detail });
      if (pendingLocalThumbs.length) {
        thumbnailItems.value.push(...pendingLocalThumbs);
      }
    }
  } catch (error) {
    // 拉取失败时保持行内数据，不阻断编辑
  }
}

const form = ref<any>({
  id: "",
  file: null,
  name: "",
  description: "",
  keywords: "",
  windowsLocalPath: "",
  thumbnail: [] as string[],
  psdFileInfo: null,
  psdFileInfoText: "",
  psdTemplateConfig: null,
  psdTemplateConfigText: "", // 用于表单编辑的文本字段
  configVariants: [] as any[],
  enabled: false, // 是否可用，默认不可用
  size: 0,
  cutoutModesArray: [],
});

// 预定义配置方案（configVariants）编辑状态
const variantEditorVisible = ref(false);
const variantEditorTitle = ref("新增配置方案");
const editingVariantIndex = ref<number>(-1);
const editingVariantDraft = ref<PsdConfigVariantDraft | null>(null);

const filteredConfigVariants = computed(() => {
  const list = Array.isArray(form.value.configVariants) ? form.value.configVariants : [];
  const keyword = variantSearchQuery.value.trim().toLowerCase();
  return list
    .map((variant: any, index: number) => ({ variant, index }))
    .filter(({ variant }) => {
      if (!keyword) return true;
      const name = String(variant?.name || "").toLowerCase();
      const desc = String(variant?.description || "").toLowerCase();
      return name.includes(keyword) || desc.includes(keyword);
    });
});

function getVariantOverlayCount(variant: any): number {
  const overlays = variant?.config?.overlays;
  if (!Array.isArray(overlays)) return 0;
  return overlays.reduce((sum: number, item: any) => {
    if (item && typeof item === "object" && Array.isArray(item.images)) {
      return sum + item.images.length;
    }
    return sum + 1;
  }, 0);
}

function getVariantPreviewItems(variant: any): Array<{ url: string; badge: string }> {
  const cfg = variant?.config;
  if (!cfg || typeof cfg !== "object") return [];
  const items: Array<{ url: string; badge: string }> = [];
  const seen = new Set<string>();
  const pushItem = (rawUrl: unknown, badge: string) => {
    const url = String(rawUrl || "").trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    const key = `${badge}::${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ url, badge });
  };
  if (Array.isArray(cfg.overlays)) {
    for (const ov of cfg.overlays) {
      if (!ov || typeof ov !== "object") continue;
      const ab = ov.artboard !== undefined && ov.artboard !== null && String(ov.artboard).trim() !== ""
        ? `画板${ov.artboard}`
        : "装饰";
      if (Array.isArray(ov.images)) {
        for (const img of ov.images) {
          if (img && typeof img === "object") {
            pushItem(img.image_path || img.url || img.imageUrl, ab);
          }
        }
      } else {
        pushItem(ov.image_path || ov.url || ov.imageUrl, ab);
      }
    }
  }
  if (Array.isArray(cfg.smart_objects)) {
    for (const so of cfg.smart_objects) {
      if (!so || typeof so !== "object") continue;
      const label = String(so.smart_object_name || "背景").slice(0, 6);
      pushItem(so.fixed_image_url || so.background_image_path, label);
    }
  }
  return items;
}

function getVariantArtboardSummary(variant: any): string {
  const overlays = variant?.config?.overlays;
  if (!Array.isArray(overlays) || !overlays.length) return "";
  const boards = Array.from(
    new Set(
      overlays
        .map((ov: any) => (ov && ov.artboard !== undefined && ov.artboard !== null ? String(ov.artboard).trim() : ""))
        .filter(Boolean),
    ),
  );
  if (!boards.length) return "";
  if (boards.length <= 3) return `画板 ${boards.join(", ")}`;
  return `画板 ${boards.slice(0, 2).join(", ")} 等 ${boards.length} 个`;
}

async function clearAllVariants() {
  const count = Array.isArray(form.value.configVariants) ? form.value.configVariants.length : 0;
  if (!count) return;
  try {
    await ElMessageBox.confirm(`确认清空当前全部 ${count} 个预定义配置方案吗？保存后生效。`, "清空确认", {
      confirmButtonText: "确认清空",
      cancelButtonText: "取消",
      type: "warning",
    });
    form.value.configVariants = [];
    variantSearchQuery.value = "";
  } catch {
    // cancel
  }
}

function openAddVariantDialog() {
  editingVariantIndex.value = -1;
  variantEditorTitle.value = "新增预定义配置方案";
  let baseConfig: Record<string, any> = {};
  try {
    const parsed = parsePsdInfoText(form.value.psdTemplateConfigText || "");
    if (parsed && typeof parsed === "object") {
      baseConfig = JSON.parse(JSON.stringify(parsed));
    }
  } catch {
    baseConfig = {};
  }
  editingVariantDraft.value = {
    name: "",
    description: "",
    config: baseConfig,
  };
  variantEditorVisible.value = true;
}

function openEditVariantDialog(index: number) {
  const list = Array.isArray(form.value.configVariants) ? form.value.configVariants : [];
  const target = list[index];
  if (!target) return;
  editingVariantIndex.value = index;
  variantEditorTitle.value = "编辑预定义配置方案";
  editingVariantDraft.value = {
    variantId: target.variantId,
    name: target.name || "",
    description: target.description || "",
    previewUrl: target.previewUrl,
    tags: Array.isArray(target.tags) ? [...target.tags] : undefined,
    config: target.config ? JSON.parse(JSON.stringify(target.config)) : {},
  };
  variantEditorVisible.value = true;
}

function duplicateVariant(index: number) {
  const list = Array.isArray(form.value.configVariants) ? form.value.configVariants : [];
  const target = list[index];
  if (!target) return;
  const cloned = JSON.parse(JSON.stringify(target));
  cloned.variantId = `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  cloned.name = `${target.name || "方案"} - 副本`;
  form.value.configVariants = [...list.slice(0, index + 1), cloned, ...list.slice(index + 1)];
}

function removeVariant(index: number) {
  const list = Array.isArray(form.value.configVariants) ? form.value.configVariants : [];
  form.value.configVariants = list.filter((_: any, i: number) => i !== index);
}

function handleVariantEditorConfirm(draft: PsdConfigVariantDraft) {
  const list = Array.isArray(form.value.configVariants) ? [...form.value.configVariants] : [];
  const item: Record<string, any> = {
    variantId:
      draft.variantId ||
      `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: draft.name,
    description: draft.description,
    config: draft.config,
  };
  if (draft.previewUrl) item.previewUrl = draft.previewUrl;
  if (Array.isArray(draft.tags) && draft.tags.length) item.tags = draft.tags;
  if (editingVariantIndex.value >= 0 && editingVariantIndex.value < list.length) {
    list.splice(editingVariantIndex.value, 1, item);
  } else {
    list.push(item);
  }
  form.value.configVariants = list;
}

// AI生成内容相关
const aiGenDialogVisible = ref(false);
const aiGenPrompt = ref("");
const aiDefaultPrompt = `请描述这是什么商品/物品，以及相关的类别关键词。例如：【T恤、男装、短袖】或【儿童地毯、地垫、游戏垫、房间装饰】。重点是商品名称和兼容性关键词和相似商品的关联词，并且尽可能详细一些，方便用户搜索找到。`;
const aiGenDialogLoading = ref(false);
const aiGenRow = ref<any>(null);
const aiTableLoading = ref<Record<string, boolean>>({});

// psd模板配置全屏弹窗相关
const psdInfoDialogVisible = ref(false);
const currentPsdInfoRow = ref<any>(null);
const psdFileInfoDialogVisible = ref(false);
const currentPsdFileInfoRow = ref<any>(null);
const psdTemplateConfigGuideVisible = ref(false);

const hasPsdSource = computed(() => Boolean(form.value.file || form.value.url));

// PSD 在线预览弹窗
const psdPreviewVisible = ref(false);
const psdPreviewFile = ref<File | null>(null);
const psdPreviewUrl = ref<string | null>(null);
const psdPreviewName = ref("");
/** 预览来源：form = 上传/编辑弹窗（回写表单）；row = 列表行（上传后直接更新该模板） */
const psdPreviewSource = ref<"form" | "row">("form");
const psdPreviewRow = ref<any>(null);
/** 两种来源都支持「设为缩略图」，故恒为 true */
const psdPreviewCanSetThumbnail = ref(true);

const rules = {
  name: [{ required: true, message: t('psdTemplate.templateNamePlaceholder'), trigger: "blur" }],
  // 描述和关键词改为非必填
  // titleTemplateId: [{ required: true, message: "请选择标题模板", trigger: "blur" }],
  // file: [{ required: true, message: "请选择 PSD 文件", trigger: "blur" }], // PSD 文件改为非必填
};

const dialogClose = () => {
  dialogVisible.value = false;
  activeJsonTab.value = "variants";
  variantSearchQuery.value = "";
  psdTemplateConfigGuideVisible.value = false;
  resetSelectedFileState();
  resetThumbnailLocalState();
  submitLoading.value = false;
};

function checkboxChange(e) {
  ids.value = e.records.map((item) => item.id);
}

function checkboxAllChange(e) {
  ids.value = e.records.map((item) => item.id);
}

const buildPsdTemplateSubmitSnapshot = () => {
  let psdFileInfo = null;
  if (form.value.psdFileInfoText && form.value.psdFileInfoText.trim()) {
    psdFileInfo = parsePsdInfoText(form.value.psdFileInfoText);
  }

  let psdTemplateConfig = null;
  if (form.value.psdTemplateConfigText && form.value.psdTemplateConfigText.trim()) {
    psdTemplateConfig = parsePsdInfoText(form.value.psdTemplateConfigText);
  }

  return {
    isEdit: isEdit.value,
    id: form.value.id,
    file: form.value.file as File | null,
    thumbnailItems: thumbnailItems.value.map((item) => ({
      url: item.url,
      file: item.file || null,
      isLocal: item.isLocal,
    })),
    name: form.value.name,
    description: form.value.description || "",
    keywords: form.value.keywords || "",
    windowsLocalPath: form.value.windowsLocalPath || "",
    url: form.value.url || "",
    psdFileInfo,
    psdTemplateConfig,
    configVariants: Array.isArray(form.value.configVariants)
      ? JSON.parse(JSON.stringify(form.value.configVariants))
      : [],
    enabled: form.value.enabled !== undefined ? form.value.enabled : false,
    size: form.value.size,
    suitableSizes: form.value.suitableSizesArray ? form.value.suitableSizesArray.join(",") : "",
    cutoutModes: form.value.cutoutModesArray ? form.value.cutoutModesArray.join(",") : "",
    userId: userStore.user?.id,
    userAccount:
      (userStore.user as any)?.account ||
      userStore.user?.shortName ||
      userStore.user?.name ||
      "anonymous",
    uploadUserId: (userStore.user as any)?.id || (userStore as any).userInfo?.id,
  };
};

const runPsdTemplateSaveTask = async (
  task: GlobalUploadTask,
  snapshot: ReturnType<typeof buildPsdTemplateSubmitSnapshot>,
) => {
  try {
    let url = snapshot.url;

    if (snapshot.file) {
      updateGlobalUploadTask(task.id, { stage: t('psdTemplate.uploadingPsdFile'), progress: 30 });
      const cos = await uploadToCOS({
        file: snapshot.file,
        category: "psd-template",
        account: snapshot.userAccount,
        userId: snapshot.uploadUserId,
        entityId: snapshot.isEdit ? snapshot.id : undefined,
        isThumbnail: false,
      });
      url = cos.url;
    }

    const finalThumbnails: string[] = [];
    const localFilesCount = snapshot.thumbnailItems.filter((item) => item.file).length;
    let uploadedThumbnails = 0;
    for (const item of snapshot.thumbnailItems) {
      if (item.file) {
        uploadedThumbnails += 1;
        updateGlobalUploadTask(task.id, {
          stage: `${t('psdTemplate.uploadingThumbnail')} (${uploadedThumbnails}/${localFilesCount})`,
          progress: 40 + Math.round((uploadedThumbnails / Math.max(localFilesCount, 1)) * 35),
        });
        const thumbnailCos = await uploadToCOS({
          file: item.file,
          category: "psd-template",
          account: snapshot.userAccount,
          userId: snapshot.uploadUserId,
          entityId: snapshot.isEdit ? snapshot.id : undefined,
          isThumbnail: true,
        });
        if (thumbnailCos?.url && !finalThumbnails.includes(thumbnailCos.url)) {
          finalThumbnails.push(thumbnailCos.url);
        }
      } else if (item.url && !finalThumbnails.includes(item.url)) {
        finalThumbnails.push(item.url);
      }
    }

    updateGlobalUploadTask(task.id, {
      stage: snapshot.isEdit ? t('psdTemplate.savingTemplate') : t('psdTemplate.creatingTemplate'),
      progress: 85,
    });

    if (snapshot.isEdit) {
      await psdTemplateApi.updatePsdTemplate({
        id: snapshot.id,
        name: snapshot.name,
        description: snapshot.description,
        keywords: snapshot.keywords,
        windowsLocalPath: snapshot.windowsLocalPath,
        url: url || undefined,
        thumbnail: finalThumbnails,
        psdFileInfo: snapshot.psdFileInfo,
        psdTemplateConfig: snapshot.psdTemplateConfig,
        configVariants: snapshot.configVariants,
        enabled: snapshot.enabled,
        size: snapshot.size,
        suitableSizes: snapshot.suitableSizes,
        cutoutModes: snapshot.cutoutModes,
      });
    } else {
      await psdTemplateApi.createPsdTemplate({
        name: snapshot.name,
        description: snapshot.description,
        keywords: snapshot.keywords,
        windowsLocalPath: snapshot.windowsLocalPath,
        url: url || undefined,
        thumbnail: finalThumbnails,
        file: null,
        userId: snapshot.userId,
        psdFileInfo: snapshot.psdFileInfo,
        psdTemplateConfig: snapshot.psdTemplateConfig,
        configVariants: snapshot.configVariants,
        enabled: snapshot.enabled,
        size: snapshot.size,
        suitableSizes: snapshot.suitableSizes,
        cutoutModes: snapshot.cutoutModes,
      });
    }

    updateGlobalUploadTask(task.id, { status: "success", stage: t('psdTemplate.completed'), progress: 100 });
    ElNotification.success({
      title: snapshot.isEdit ? t('psdTemplate.psdTemplateUpdated') : t('psdTemplate.psdTemplateCreated'),
      message: snapshot.name || t('psdTemplate.unnamedTemplate'),
      duration: 3500,
    });
    await getList();
  } catch (error: any) {
    const message = error?.message || t('psdTemplate.operationFailedRetry');
    console.error("PSD模板后台保存失败:", error);
    updateGlobalUploadTask(task.id, { status: "error", stage: message, error: message, progress: 100 });
    ElNotification.error({
      title: t('psdTemplate.psdTemplateUploadFailed'),
      message,
      duration: 6000,
    });
  }
};

const submitForm = async () => {
  submitLoading.value = true;
  try {
    await formRef.value.validate();
    const snapshot = buildPsdTemplateSubmitSnapshot();
    const task = createGlobalUploadTask(snapshot.name, {
      source: t('material.psdTemplate'),
      stage: t('psdTemplate.waitingUploadPsdTemplate'),
      progress: 5,
    });

    dialogVisible.value = false;
    ElNotification.info({
      title: t('psdTemplate.backgroundUploadStarted'),
      message: t('psdTemplate.backgroundUploadNotice'),
      duration: 4500,
    });
    void runPsdTemplateSaveTask(task, snapshot);
  } catch (error: any) {
    if (error?.message) {
      ElMessage.error(error.message || t('psdTemplate.formValidationFailed'));
    }
  } finally {
    submitLoading.value = false;
  }
};

/**
 * @psd文件处理
 */

type ThumbnailItem = {
  id: string;
  url: string;
  file?: File;
  isLocal: boolean;
};

const fileList = ref([]);
const thumbnailInputRef = ref();
const thumbnailItems = ref<ThumbnailItem[]>([]);
let thumbnailItemSeq = 0;
const createThumbnailItemId = () => `thumb_${Date.now()}_${++thumbnailItemSeq}`;
const primaryFormThumbnail = computed(
  () => thumbnailItems.value[0]?.url || getPrimaryThumbnail(form.value.thumbnail),
);
const formThumbnailPreviewList = computed(() =>
  thumbnailItems.value.map((item) => item.url).filter(Boolean),
);
const originalPsdSize = ref(0);
/** 落库的原始 psdFileInfo，用于移除新选文件后回退展示 */
const originalPsdFileInfo = ref<any>(null);
const psdFileInfo = ref<PsdFileInfo | null>(null);

type PsdFileInfo = {
  name: string;
  size: number;
  width?: number;
  height?: number;
  format: string;
  colorMode?: string;
  depth?: number;
  channels?: number;
  modifiedAt?: number;
  sizeLabel: string;
  dimensionsLabel: string;
  formatLabel: string;
  colorModeLabel: string;
  depthLabel: string;
  channelLabel: string;
  modifiedAtLabel: string;
};

type ImageFileInfo = {
  name: string;
  typeLabel: string;
  sizeLabel: string;
  dimensionsLabel: string;
  modifiedAtLabel: string;
};

const PSD_COLOR_MODE_MAP: Record<number, string> = {
  0: t('psdTemplate.colorModeBitmap'),
  1: t('psdTemplate.colorModeGrayscale'),
  2: t('psdTemplate.colorModeIndexed'),
  3: "RGB",
  4: "CMYK",
  7: t('psdTemplate.colorModeMultichannel'),
  8: t('psdTemplate.colorModeDuotone'),
  9: "Lab",
};

const formatBytes = (size = 0) => {
  if (!size) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let currentSize = size;
  let unitIndex = 0;

  while (currentSize >= 1024 && unitIndex < units.length - 1) {
    currentSize /= 1024;
    unitIndex += 1;
  }

  return `${currentSize.toFixed(currentSize >= 10 || unitIndex === 0 ? 0 : 2)} ${units[unitIndex]}`;
};

const formatDateTime = (timestamp?: number) => {
  if (!timestamp) return "—";
  return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
};

const formatDimensions = (width?: number, height?: number) => {
  if (!width || !height) return "—";
  return `${width} × ${height} px`;
};

const getPsdFormatLabel = (file: File, version?: number) => {
  if (version === 2) return "PSB";
  if (version === 1) return "PSD";
  return file.name.toLowerCase().endsWith(".psb") ? "PSB" : "PSD";
};

const revokeThumbnailItems = (items: ThumbnailItem[]) => {
  for (const item of items) {
    if (item.isLocal && item.url.startsWith("blob:")) {
      URL.revokeObjectURL(item.url);
    }
  }
};

const syncThumbnailItemsFromValue = (rawThumbnail: unknown) => {
  revokeThumbnailItems(thumbnailItems.value);
  thumbnailItems.value = normalizeThumbnailList(rawThumbnail).map((url) => ({
    id: createThumbnailItemId(),
    url,
    isLocal: false,
  }));
  if (thumbnailInputRef.value) {
    thumbnailInputRef.value.value = "";
  }
};

const resetThumbnailLocalState = () => {
  revokeThumbnailItems(thumbnailItems.value);
  thumbnailItems.value = [];
  if (thumbnailInputRef.value) {
    thumbnailInputRef.value.value = "";
  }
};

const resetSelectedFileState = () => {
  fileList.value = [];
  form.value.file = null;
  form.value.size = originalPsdSize.value;
  psdFileInfo.value = null;
};

const readPsdHeader = async (file: File) => {
  const headerBuffer = await file.slice(0, 26).arrayBuffer();
  if (headerBuffer.byteLength < 26) {
    throw new Error("文件头不完整");
  }

  const view = new DataView(headerBuffer);
  const signature = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );

  if (signature !== "8BPS") {
    throw new Error("不是有效的 PSD 文件");
  }

  return {
    version: view.getUint16(4, false),
    channels: view.getUint16(12, false),
    height: view.getUint32(14, false),
    width: view.getUint32(18, false),
    depth: view.getUint16(22, false),
    colorMode: view.getUint16(24, false),
  };
};

const buildPsdFileInfo = async (file: File): Promise<PsdFileInfo> => {
  const baseInfo: PsdFileInfo = {
    name: file.name,
    size: file.size,
    format: getPsdFormatLabel(file),
    modifiedAt: file.lastModified,
    sizeLabel: formatBytes(file.size),
    dimensionsLabel: t('psdTemplate.parseFailed'),
    formatLabel: getPsdFormatLabel(file),
    colorModeLabel: t('psdTemplate.parseFailed'),
    depthLabel: t('psdTemplate.parseFailed'),
    channelLabel: t('psdTemplate.parseFailed'),
    modifiedAtLabel: formatDateTime(file.lastModified),
  };

  try {
    const header = await readPsdHeader(file);
    return {
      ...baseInfo,
      width: header.width,
      height: header.height,
      format: getPsdFormatLabel(file, header.version),
      colorMode: PSD_COLOR_MODE_MAP[header.colorMode] || t('psdTemplate.colorModePrefix', { mode: header.colorMode }),
      depth: header.depth,
      channels: header.channels,
      dimensionsLabel: formatDimensions(header.width, header.height),
      formatLabel: getPsdFormatLabel(file, header.version),
      colorModeLabel: PSD_COLOR_MODE_MAP[header.colorMode] || t('psdTemplate.colorModePrefix', { mode: header.colorMode }),
      depthLabel: `${header.depth} bit`,
      channelLabel: t('psdTemplate.channelsCount', { count: header.channels }),
    };
  } catch (error) {
    return baseInfo;
  }
};

function createDefaultPsdFileInfo(fileInfo?: PsdFileInfo | null) {
  return {
    fileName: fileInfo?.name || "",
    canvas: fileInfo?.width && fileInfo?.height ? `${fileInfo.width}x${fileInfo.height}px` : "",
    colorMode: fileInfo?.colorMode || "",
    smartObjects: [
      {
        name: "",
        size: "",
        notes: "",
      },
    ],
    notes: "",
  };
}

function stringifyPsdInfo(info: any) {
  return JSON.stringify(info, null, 2);
}

/**
 * 从已落库数据还原「文件信息」展示对象。
 * 详情/编辑时用户没有重新选择本地文件，psdFileInfo 这个 ref 不会被 handleFileChange 赋值，
 * 因此需要按 row.size + row.psdFileInfo(JSON) 组装，供模板里的文件信息区块展示。
 */
function buildPsdFileInfoFromRow(row: any): PsdFileInfo | null {
  if (!row) return null;

  let info: any = row.psdFileInfo ?? null;
  if (typeof info === "string") {
    try {
      info = JSON.parse(info);
    } catch {
      info = null;
    }
  }

  const size = Number(row.size || 0);
  const fileName = info?.fileName || row.name || "";
  // 文件名与大小都缺失时没有可展示的内容，保持区块隐藏
  if (!fileName && !size) return null;

  // canvas 形如 "1024x1024px"
  const canvas = String(info?.canvas || "");
  const dimMatch = canvas.match(/(\d+)\s*[x×]\s*(\d+)/i);
  const width = dimMatch ? Number(dimMatch[1]) : undefined;
  const height = dimMatch ? Number(dimMatch[2]) : undefined;

  const url = String(row.url || "");
  const formatLabel = /\.psb(\?|$)/i.test(url) ? "PSB" : "PSD";
  const colorMode = String(info?.colorMode || "");

  let modifiedAt: number | undefined;
  if (row.updateTime) {
    const ts = new Date(row.updateTime).getTime();
    modifiedAt = Number.isNaN(ts) ? undefined : ts;
  }

  return {
    name: fileName,
    size,
    width,
    height,
    format: formatLabel,
    colorMode,
    sizeLabel: formatBytes(size),
    dimensionsLabel: width && height ? formatDimensions(width, height) : canvas || "—",
    formatLabel,
    colorModeLabel: colorMode || "—",
    depthLabel: "—",
    channelLabel: "—",
    modifiedAtLabel: formatDateTime(modifiedAt),
  };
}

const readImageDimensions = (src: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    };
    img.onerror = () => reject(new Error("图片尺寸解析失败"));
    img.src = src;
  });

const buildImageFileInfo = async (file: File, previewUrl: string): Promise<ImageFileInfo> => {
  const baseInfo: ImageFileInfo = {
    name: file.name,
    typeLabel: file.type || t('psdTemplate.unknown'),
    sizeLabel: formatBytes(file.size),
    dimensionsLabel: t('psdTemplate.parseFailed'),
    modifiedAtLabel: formatDateTime(file.lastModified),
  };

  try {
    const dimensions = await readImageDimensions(previewUrl);
    return {
      ...baseInfo,
      dimensionsLabel: formatDimensions(dimensions.width, dimensions.height),
    };
  } catch (error) {
    return baseInfo;
  }
};

// 文件选择改变时的回调
const handleFileChange = async (file, files) => {
  const rawFile = file?.raw as File | undefined;
  fileList.value = files; // 更新文件列表

  if (!rawFile) {
    psdFileInfo.value = null;
    return;
  }

  // 选择文件不再自动把文件名填入「名称」，由用户自行填写，避免覆盖已有名称
  form.value.file = rawFile; // 将文件绑定到表单数据
  form.value.size = rawFile.size; // 记录文件大小

  const nextInfo = await buildPsdFileInfo(rawFile);
  if (form.value.file === rawFile) {
    psdFileInfo.value = nextInfo;
    form.value.psdFileInfo = createDefaultPsdFileInfo(nextInfo);
    form.value.psdFileInfoText = stringifyPsdInfo(form.value.psdFileInfo);
  }
};

// 文件移除时的回调
const handleFileRemove = () => {
  resetSelectedFileState();
  // 编辑场景移除新选文件后，回退展示已落库的原始文件信息
  if (isEdit.value && originalPsdSize.value > 0) {
    psdFileInfo.value = buildPsdFileInfoFromRow({
      ...form.value,
      size: originalPsdSize.value,
      psdFileInfo: originalPsdFileInfo.value,
    });
  }
};

// 文件上传前的校验
const beforeUpload = () => {};

// 触发缩略图文件选择
const triggerThumbnailSelect = () => {
  thumbnailInputRef.value?.click();
};

// 缩略图文件选择处理（支持一次选择多张）
const handleThumbnailFileSelect = async (event) => {
  const files: File[] = Array.from(event.target.files || []);
  if (!files.length) return;

  const maxSizeBytes = 10 * 1024 * 1024;
  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      ElMessage.error(t('psdTemplate.onlyImageAllowed'));
      continue;
    }
    if (file.size > maxSizeBytes) {
      ElMessage.error(t('psdTemplate.thumbnailSizeLimit'));
      continue;
    }
    const previewUrl = URL.createObjectURL(file);
    thumbnailItems.value.push({
      id: createThumbnailItemId(),
      url: previewUrl,
      file,
      isLocal: true,
    });
  }

  event.target.value = "";
};

const setThumbnailAsCover = (index: number) => {
  if (index <= 0 || index >= thumbnailItems.value.length) return;
  const [target] = thumbnailItems.value.splice(index, 1);
  thumbnailItems.value.unshift(target);
};

const removeThumbnailAt = (index: number) => {
  if (index < 0 || index >= thumbnailItems.value.length) return;
  const [removed] = thumbnailItems.value.splice(index, 1);
  if (removed?.isLocal && removed.url.startsWith("blob:")) {
    URL.revokeObjectURL(removed.url);
  }
};

// 清空全部缩略图
const clearThumbnail = () => {
  resetThumbnailLocalState();
  form.value.thumbnail = [];
};

// AI生成内容相关方法
function handleAiGenerate(row) {
  if (aiTableLoading.value[row.id]) return;
  if (!getPrimaryThumbnail(row.thumbnail)) {
    ElMessage.warning(t('psdTemplate.noThumbnailForAi'));
    return;
  }
  aiGenRow.value = row;
  aiGenPrompt.value = aiDefaultPrompt;
  aiGenDialogVisible.value = true;
}

async function submitAiGenDialog() {
  if (!aiGenRow.value) return;
  aiGenDialogLoading.value = true;
  aiTableLoading.value = { ...aiTableLoading.value, [aiGenRow.value.id]: true };
  try {
    await handleAiAutoGenerate(
      aiGenRow.value,
      () => {
        aiTableLoading.value = { ...aiTableLoading.value, [aiGenRow.value.id]: false };
        aiGenDialogLoading.value = false;
        aiGenDialogVisible.value = false;
        aiGenRow.value = null;
      },
      aiGenPrompt.value,
    );
  } catch (e) {
    aiTableLoading.value = { ...aiTableLoading.value, [aiGenRow.value.id]: false };
    aiGenDialogLoading.value = false;
    aiGenDialogVisible.value = false;
    aiGenRow.value = null;
  }
}

async function handleAiAutoGenerate(row, cb, prompt) {
  try {
    // 调用PSD模板的AI补全接口
    const res = await psdTemplateApi.aiCompleteContent(row.id, prompt || "");
    const resultData = unwrapAiTaskResult(res);

    if (isQueuedAiTaskResult(resultData)) {
      notifyQueuedAiTask(resultData);
      if (typeof cb === "function") cb();
      return;
    }

    // 更新行数据
    if (resultData) {
      row.name = resultData.name || row.name;
      row.description = resultData.description || row.description;
      row.keywords = resultData.keywords || row.keywords;
    }

    ElMessage.success(t('material.aiGenerateContentSuccess', { infringementText: '', suitableText: '' }));
    if (typeof cb === "function") cb();
    getList();
  } catch (e) {
    ElMessage.error(t('material.aiGenerateContentFailed'));
    if (typeof cb === "function") cb();
  }
}

// 解析psd模板配置文本（支持JSON和JS对象格式）
function parsePsdInfoText(text: string): any {
  if (!text || !text.trim()) return null;

  const trimmedText = text.trim();

  // 先尝试 JSON.parse（标准JSON格式）
  try {
    return JSON.parse(trimmedText);
  } catch (e) {
    // 如果 JSON.parse 失败，尝试解析 JavaScript 对象格式
    try {
      // 使用 new Function 安全地解析 JavaScript 对象格式
      // 例如：{images: [], description: ""} 或 {images:[],description:""}
      const func = new Function("return " + trimmedText);
      const result = func();
      // 验证返回的是对象
      if (typeof result === "object" && result !== null) {
        return result;
      }
      throw new Error("解析结果不是对象");
    } catch (e2) {
      throw new Error(
        '格式错误：请输入有效的JSON格式（如：{"images": []}）或JavaScript对象格式（如：{images: []}）',
      );
    }
  }
}

function createDefaultPsdTemplateConfig() {
  return {
    psd_path: "",
    smart_objects: [
      {
        image_path: "",
        resize_mode: "contain",
        background_image_path: "",
        rotation: 0,
        tile_size: 512,
      },
    ],
    overlays: [],
    verbose: true,
  };
}

function stringifyPsdTemplateConfig(config: any) {
  return JSON.stringify(config, null, 2);
}

async function copyPsdTemplateConfigGuideExample() {
  try {
    await navigator.clipboard.writeText(psdTemplateConfigGuideExample);
    ElMessage.success(t('psdTemplate.configExampleCopied'));
  } catch {
    ElMessage.error(t('material.copyFailed'));
  }
}

async function applyPsdTemplateConfigGuideExample() {
  const currentText = String(form.value.psdTemplateConfigText || "").trim();
  const defaultText = stringifyPsdTemplateConfig(createDefaultPsdTemplateConfig()).trim();
  if (
    currentText &&
    currentText !== defaultText &&
    currentText !== psdTemplateConfigGuideExample.trim()
  ) {
    try {
      await ElMessageBox.confirm(t('psdTemplate.overwriteConfigConfirm'), t('psdTemplate.overwriteConfigTitle'), {
        confirmButtonText: t('psdTemplate.continue'),
        cancelButtonText: t('common.cancel'),
        type: "warning",
      });
    } catch {
      return;
    }
  }

  form.value.psdTemplateConfigText = psdTemplateConfigGuideExample;
  psdTemplateConfigGuideVisible.value = false;
  ElMessage.success(t('psdTemplate.configExampleApplied'));
}

// 查看psd模板配置
function handleViewPsdInfo(row: any) {
  currentPsdInfoRow.value = row;
  psdInfoDialogVisible.value = true;
}

function handleViewPsdFileInfo(row: any) {
  currentPsdFileInfoRow.value = row;
  psdFileInfoDialogVisible.value = true;
}

function handlePreviewPsd(row: any) {
  if (!row.url) {
    ElMessage.warning("该模板没有 PSD 源文件，无法预览");
    return;
  }
  psdPreviewFile.value = null;
  psdPreviewUrl.value = row.url;
  psdPreviewName.value = row.name || "";
  psdPreviewSource.value = "row";
  psdPreviewRow.value = row;
  psdPreviewCanSetThumbnail.value = true;
  psdPreviewVisible.value = true;
}

/**
 * 上传/编辑弹窗内打开 PSD 预览
 * 优先使用新选择的本地文件；编辑已有模板且未替换文件时，回退到模板自带的远程 PSD URL
 */
function openPreviewFromForm() {
  const file = (form.value.file || null) as File | null;
  const url = (form.value.url || null) as string | null;
  if (!file && !url) {
    ElMessage.warning("请先选择 PSD 文件");
    return;
  }
  psdPreviewFile.value = file;
  psdPreviewUrl.value = file ? null : url;
  psdPreviewName.value = file ? file.name : form.value.name || "";
  psdPreviewSource.value = "form";
  psdPreviewRow.value = null;
  psdPreviewCanSetThumbnail.value = true;
  psdPreviewVisible.value = true;
}

/**
 * 预览弹窗「设为缩略图」
 * - 上传/编辑弹窗来源：把导出图写入表单缩略图，随保存提交
 * - 列表行来源：直接上传并调用更新接口，即时生效
 */
async function handlePsdPreviewThumbnail(payload: {
  blob: Blob;
  width: number;
  height: number;
  done: (success: boolean, message?: string) => void;
}) {
  // 外层兜底：任何未预料的异常也必须有回执，
  // 否则子组件的「设为缩略图」会一直卡在 loading 状态。
  try {
    await applyPsdPreviewThumbnail(payload);
  } catch (error: any) {
    console.error("设置模板缩略图失败:", error);
    const message = error?.message || "设置缩略图失败";
    ElMessage.error(message);
    payload.done(false, message);
  }
}

async function applyPsdPreviewThumbnail(payload: {
  blob: Blob;
  width: number;
  height: number;
  done: (success: boolean, message?: string) => void;
}) {
  const baseName = (psdPreviewName.value || "psd").replace(/\.psd$/i, "");
  const fileName = `${baseName}-thumb.png`;
  const file = new File([payload.blob], fileName, { type: "image/png" });

  if (psdPreviewSource.value === "form") {
    thumbnailItems.value.push({
      id: createThumbnailItemId(),
      url: URL.createObjectURL(payload.blob),
      file,
      isLocal: true,
    });
    ElMessage.success(`已添加到缩略图列表（${payload.width}×${payload.height}），保存后生效`);
    psdPreviewVisible.value = false;
    payload.done(true);
    return;
  }

  const row = psdPreviewRow.value;
  if (!row?.id) {
    ElMessage.warning("无法更新该模板的缩略图");
    payload.done(false, "无法更新该模板的缩略图");
    return;
  }
  const existingThumbnails = normalizeThumbnailList(row.thumbnail);

  try {
    const cos = await uploadToCOS({
      file,
      category: "psd-template",
      account:
        (userStore.user as any)?.account ||
        userStore.user?.shortName ||
        userStore.user?.name ||
        "anonymous",
      userId: (userStore.user as any)?.id || (userStore as any).userInfo?.id,
      entityId: String(row.id),
      isThumbnail: true,
    });
    const nextThumbnails = existingThumbnails.includes(cos.url)
      ? existingThumbnails
      : [...existingThumbnails, cos.url];
    await psdTemplateApi.updatePsdTemplate({ id: row.id, thumbnail: nextThumbnails });
    ElMessage.success("缩略图已添加");
    psdPreviewVisible.value = false;
    // 接口确认成功，才通知子组件结束 loading
    payload.done(true);
    await getList();
  } catch (error: any) {
    console.error("更新模板缩略图失败:", error);
    const message = error?.message || "更新缩略图失败";
    ElMessage.error(message);
    payload.done(false, message);
  }
}

async function handleBatchPublishToLibrary() {
  const targetIds = (Array.isArray(ids.value) ? ids.value : []).map(String).filter(Boolean);
  if (!targetIds.length) {
    return ElMessage.warning(t("material.selectMaterialsToOperate"));
  }
  try {
    await ElMessageBox.confirm(`确认将选中的 ${targetIds.length} 项 PSD 模板发布到公共资源广场吗？`, "发布提示", {
      confirmButtonText: "确认发布",
      cancelButtonText: "取消",
      type: "info",
    });
    await ResourceLibraryApi.batchPublish({
      resourceType: "psd_template",
      ids: targetIds,
    });
    ElMessage.success("已成功发布到公共 PSD 模板库");
  } catch {
    // cancel
  }
}

async function openShareRecordsDialog(row: any) {
  shareRecordsResourceName.value = row.name || t('psdTemplate.idWithValue', { id: row.id });
  shareRecordsDialogVisible.value = true;
  shareRecordsLoading.value = true;
  shareRecordsList.value = [];
  try {
    const res = await psdTemplateApi.getSharedRecords(String(row.id));
    shareRecordsList.value = res?.list || [];
    shareRecordsTotal.value = res?.total || 0;
  } catch (e: any) {
    ElMessage.error(e?.message || t('material.shareRecordsLoadFailed'));
  } finally {
    shareRecordsLoading.value = false;
  }
}

// 格式化psd模板配置显示（支持后端返回的新数据结构）
function formatPsdInfo(psdInfo: any): string {
  if (!psdInfo) return t('psdTemplate.none');

  try {
    // 如果是字符串，尝试解析
    let info = typeof psdInfo === "string" ? JSON.parse(psdInfo) : psdInfo;

    // 确保处理后端返回的新数据结构（包含 artboards, smart_objects 等）
    // 如果已经是对象，直接使用；如果是字符串，解析后使用
    if (typeof info === "object" && info !== null) {
      // 格式化为可读的JSON字符串
      return JSON.stringify(info, null, 2);
    }

    // 如果解析失败，直接返回字符串
    return String(psdInfo);
  } catch (e) {
    // 如果解析失败，直接返回字符串
    return String(psdInfo);
  }
}

// 获取行样式类名
function getRowClassName({ row }) {
  let className = row.enabled ? "row-enabled" : "row-disabled";
  if (dragState.dragging && dragState.draggingIds.includes(String(row.id))) {
    className += " is-dragging-row";
  }
  return className;
}

// 处理切换是否可用状态
async function handleToggleEnabled(row: any) {
  const newEnabled = !row.enabled;
  try {
    await psdTemplateApi.updatePsdTemplate({
      id: row.id,
      name: row.name,
      description: row.description || "",
      keywords: row.keywords || "",
      windowsLocalPath: row.windowsLocalPath || "",
      url: row.url || undefined,
      psdFileInfo: row.psdFileInfo,
      psdTemplateConfig: row.psdTemplateConfig,
      enabled: newEnabled,
    });
    row.enabled = newEnabled;
    ElMessage.success(newEnabled ? t('psdTemplate.enabledSuccess') : t('psdTemplate.disabledSuccess'));
  } catch (e) {
    ElMessage.error(t('psdTemplate.updateStatusFailed'));
  }
}

// ============= 适用尺寸相关 =============
// 处理适用尺寸变化
function handleSuitableSizesChange(values: string[]) {
  if (form.value) {
    form.value.suitableSizesArray = values;
  }
}

// 处理抠图支持类型变化
function handleCutoutModesChange(values: string[]) {
  if (form.value) {
    form.value.cutoutModesArray = values;
  }
}

</script>

<style lang="less" scoped>
.psd-template-page {
  gap: 10px;
  padding: 8px 0 0;
}

.psd-template-page .list-page-layout__main {
  gap: 10px;
}

.psd-template-page .list-page-filter--flat {
  gap: 10px;
  padding-bottom: 10px;
}

.psd-template-page .list-page-table-panel__pagination--flat {
  padding-top: 10px;
}

.psd-template-sidebar {
  min-height: 100%;
}

.search-form-container {
  padding: 12px 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
  width: 100%;
  box-sizing: border-box;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color-lighter);

  :deep(.form-item) {
    margin-bottom: 0;
    flex-shrink: 0;
  }

  .search-actions {
    display: flex;
    gap: 12px;
    align-items: center;
    margin-left: 0;
    flex-shrink: 0;

    .el-button {
      flex-shrink: 0;
    }
  }

  @media (max-width: 1200px) {
    gap: 10px;
    padding: 10px 16px;

    .search-actions {
      gap: 8px;

      .el-button {
        padding: 8px 12px;
        font-size: 13px;
      }
    }
  }

  @media (max-width: 768px) {
    gap: 8px;
    padding: 10px 12px;
    flex-direction: column;
    align-items: stretch;

    :deep(.form-item) {
      width: 100%;
    }

    .search-actions {
      margin-left: 0;
      width: 100%;
      justify-content: flex-start;
      gap: 8px;
    }
  }

  @media (max-width: 480px) {
    gap: 6px;
    padding: 8px 10px;

    :deep(.form-item) {
      width: 100%;
    }

    .search-actions {
      gap: 4px;

      .el-button {
        flex: 1;
        font-size: 12px;
        padding: 6px 8px;
      }
    }
  }
}

.thumbnail-cell {
  display: flex;
  align-items: center;
  padding: 4px;

  &__wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .thumbnail-image {
    width: 120px;
    height: auto;
    max-height: 120px;
    min-height: 60px;
    object-fit: contain;
    border: 1px solid var(--el-border-color-light);
    border-radius: 6px;
    cursor: pointer;
  }

  .thumbnail-count-badge {
    position: absolute;
    right: 4px;
    bottom: 4px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: rgba(15, 23, 42, 0.72);
    color: #fff;
    font-size: 11px;
    font-weight: 500;
    line-height: 18px;
    text-align: center;
    pointer-events: none;
  }

  .thumbnail-placeholder {
    color: var(--el-text-color-placeholder);
    font-size: 12px;
  }
}

.psd-template-fullscreen-dialog {
  :deep(.el-dialog) {
    display: flex;
    flex-direction: column;
    height: 100vh;
    margin: 0;
  }

  :deep(.el-dialog__header) {
    padding: 10px 20px;
    margin-right: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);
  }

  :deep(.el-dialog__headerbtn) {
    top: 10px;
    right: 14px;
    width: 32px;
    height: 32px;
  }

  :deep(.el-dialog__body) {
    flex: 1;
    min-height: 0;
    padding: 0;
    overflow: hidden;
  }

  :deep(.el-dialog__footer) {
    padding: 10px 20px;
    border-top: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color);
  }
}

.psd-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-right: 36px;
  min-height: 32px;
}

.psd-dialog-header__left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.psd-dialog-header__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.psd-template-dialog-layout {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
  box-sizing: border-box;
}

.psd-editor-split {
  flex: 1;
  min-height: 0;
  height: 100%;
  width: 100%;
  display: grid;
  grid-template-columns: minmax(420px, 0.78fr) minmax(0, 1.22fr);
}

.psd-pane {
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.psd-pane--left {
  overflow-y: auto;
  border-right: 1px solid var(--el-border-color-lighter);
}

.psd-pane--right {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.psd-pane-section {
  padding: 14px 20px;
  border-bottom: 1px solid var(--el-border-color-extra-light);

  &--last {
    border-bottom: 0;
  }

  &--code {
    flex: 1;
    min-height: 0;
    padding: 0;
    border-bottom: 0;
    display: flex;
    flex-direction: column;
  }
}

.psd-pane-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.psd-pane-section__title {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  letter-spacing: 0.01em;
}

.psd-pane-section__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.psd-pane-fields {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.editor-row-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.editor-switch-inline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}

.psd-file-upload-inline {
  display: inline-flex;
  align-items: center;
}

.psd-file-kv {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 16px;
}

.psd-file-kv__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  &--full {
    grid-column: 1 / -1;
  }
}

.psd-file-kv__label {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  line-height: 1.2;
}

.psd-file-kv__value {
  font-size: 12px;
  color: var(--el-text-color-primary);
  word-break: break-all;
  line-height: 1.4;
}

.psd-code-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 44px;
  padding: 0 16px 0 20px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
  flex-shrink: 0;
}

.psd-code-bar__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.variant-search-input {
  width: 160px !important;
}

.psd-code-tabs {
  display: inline-flex;
  align-items: center;
  gap: 16px;
  height: 100%;
}

.psd-code-tab {
  appearance: none;
  position: relative;
  border: 0;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 500;
  height: 100%;
  padding: 0;
  cursor: pointer;
  transition: color 0.15s ease;

  &:hover:not(.is-active) {
    color: var(--el-text-color-primary);
  }

  &.is-active {
    color: var(--el-text-color-primary);
    font-weight: 600;

    &::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background: var(--el-color-primary);
      border-radius: 1px;
    }
  }
}

.psd-code-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.json-code-form-item {
  flex: 1;
  min-height: 0;
  margin-bottom: 0 !important;
  display: flex;
  flex-direction: column;

  :deep(.el-form-item__content) {
    flex: 1;
    min-height: 0;
    height: 100%;
    display: flex;
  }
}

.json-code-textarea {
  height: 100%;

  :deep(.el-textarea__inner) {
    height: 100% !important;
    min-height: 240px;
    padding: 12px 20px;
    border: 0;
    border-radius: 0;
    box-shadow: none !important;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 1.55;
    background: var(--el-fill-color-blank);
    color: var(--el-text-color-primary);
  }
}

.psd-config-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.psd-config-help-button {
  width: 22px;
  height: 22px;
  padding: 0;
  font-size: 15px;
}

.psd-config-guide {
  color: var(--el-text-color-regular);
}

.psd-config-guide__section {
  padding: 0 0 18px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  &:last-child {
    padding-bottom: 0;
    margin-bottom: 0;
    border-bottom: 0;
  }

  h3 {
    margin: 0 0 8px;
    color: var(--el-text-color-primary);
    font-size: 15px;
    line-height: 1.4;
  }

  p {
    margin: 0 0 10px;
    line-height: 1.7;
  }

  code {
    padding: 1px 4px;
    border-radius: 3px;
    color: var(--el-color-primary);
    background: var(--el-fill-color-light);
    font-family: Monaco, Menlo, Consolas, monospace;
  }
}

.psd-config-guide__flow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--el-text-color-primary);
  font-weight: 500;

  .el-icon {
    color: var(--el-text-color-placeholder);
  }
}

.psd-config-guide__mapping {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 1px solid var(--el-border-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);

  > div {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: 10px 12px;
    border-right: 1px solid var(--el-border-color-lighter);

    &:last-child {
      border-right: 0;
    }
  }

  span {
    color: var(--el-text-color-secondary);
  }
}

.psd-config-guide__code {
  max-height: 360px;
  padding: 14px;
  margin: 0 0 10px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-extra-light);
  font-family: Monaco, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre;

  code {
    padding: 0;
    color: inherit;
    background: transparent;
  }
}

.psd-config-guide__note {
  margin-bottom: 0 !important;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.psd-config-guide__params {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.psd-config-guide__param {
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-extra-light);

  h4 {
    margin: 0 0 6px;
    font-size: 13px;
    line-height: 1.4;

    code {
      color: var(--el-color-primary);
    }
  }

  p {
    margin: 0 0 8px;
    line-height: 1.6;
  }

  ul {
    margin: 0;
    padding-left: 18px;

    li {
      margin-bottom: 4px;
      line-height: 1.6;

      code {
        color: var(--el-color-primary);
      }
    }
  }
}



.variant-count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin-left: 6px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 500;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
}

.variant-empty-hint {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  padding: 4px 0;
}

.psd-variants-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 20px;
  background: var(--el-fill-color-extra-light);
}

.variant-empty-state {
  height: 100%;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px dashed var(--el-border-color);
  border-radius: 9px;
  background: var(--el-bg-color);

  &__text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.variant-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 10px;
}

.variant-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 9px;
  background: var(--el-bg-color);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: var(--el-color-primary-light-5);
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  &__title-wrap {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  &__index {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    flex-shrink: 0;
  }

  &__name {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--el-text-color-primary);
    word-break: break-word;
  }

  &__actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
    margin: -4px -6px 0 0;
  }

  &__thumbs {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__foot {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__chip {
    font-size: 11px;
    line-height: 1.4;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    padding: 2px 7px;
    border-radius: 6px;
    white-space: nowrap;
  }

  &__desc {
    font-size: 12px;
    line-height: 1.4;
    color: var(--el-text-color-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }
}

.variant-thumb {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  background-color: var(--el-fill-color-light);
  background-image:
    linear-gradient(45deg, rgba(148, 163, 184, 0.16) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(148, 163, 184, 0.16) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(148, 163, 184, 0.16) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(148, 163, 184, 0.16) 75%);
  background-size: 10px 10px;
  background-position: 0 0, 0 5px, 5px -5px, -5px 0;
  flex-shrink: 0;

  &__img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  &__badge {
    position: absolute;
    left: 2px;
    bottom: 2px;
    padding: 0 4px;
    border-radius: 3px;
    background: rgba(15, 23, 42, 0.72);
    color: #fff;
    font-size: 9px;
    line-height: 14px;
  }
}

.variant-thumb-more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 52px;
  border-radius: 6px;
  border: 1px dashed var(--el-border-color);
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.psd-template-form {
  flex: 1;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 0;

  :deep(.el-form-item__label) {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.3;
    margin-bottom: 4px;
    padding-bottom: 0;
  }

  :deep(.el-form-item) {
    margin-bottom: 0;
  }

  /* 校验提示 .el-form-item__error 是绝对定位（相对 __content 的 top:100%）、不占据高度，
     默认依赖 el-form-item 的 margin-bottom 留白。此处为紧凑把留白清零后，
     提示会直接压到下一行元素上（表现为被遮挡/看不清）。出错时补出下方空间来承载提示。 */
  :deep(.el-form-item.is-error) {
    margin-bottom: 0;
    padding-bottom: 20px;
  }

  /* 全局把提示字号压到 9px，此处表单内提回可读字号；12px/1.35 行高约 16px，可容于 20px 留白 */
  :deep(.el-form-item__error) {
    padding-top: 2px;
    font-size: 12px;
    line-height: 1.35;
    white-space: normal;
    word-break: break-word;
    max-width: 100%;
  }

  :deep(.el-form-item__content) {
    min-width: 0;
  }

  :deep(.el-input),
  :deep(.el-select),
  :deep(.el-textarea) {
    width: 100%;
  }

  :deep(.el-row) {
    row-gap: 8px;
  }
}

.asset-layout {
  min-width: 0;
}

/* 文件区：宽度足够时 PSD 文件与缩略图并排，提升信息密度 */
.asset-form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 10px 14px;
}

.asset-form-item {
  margin-bottom: 0 !important;
}

.asset-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;

  .asset-file-meta {
    margin-top: 0;
  }
}

/* 隐藏上传文件列表，只保留自定义元信息，减少纵向占用 */
.asset-block :deep(.el-upload-list) {
  display: none;
}

.size-select {
  width: 100%;
}

/* list column tags wrap */

/* 修复支持尺寸插槽高度遮挡问题 */
.suitable-sizes-cell {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: flex-start;
  min-height: 28px;
  max-width: 100%;
  overflow: visible;
  line-height: 1.5;
}

.suitable-sizes-cell .size-tag-mini {
  white-space: normal;
  line-height: 1.4 !important;
  padding: 2px 6px !important;
}

.suitable-sizes-cell-compact {
  display: flex;
  align-items: center;
  min-height: 24px;
}

.size-summary-link {
  display: inline-block;
  max-width: 100%;
  font-size: 12px;
  color: var(--el-color-primary);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.suitable-sizes-popover {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}

/* ensure table rows and cells can grow with content, and fix cell clipping */
.psd-template-dnd-grid .vxe-body--row {
  height: auto !important;
  min-height: 32px !important;
}
.psd-template-dnd-grid {
  :deep(.vxe-body--column.table-operation-cell) {
    vertical-align: middle !important;
  }
  /* 操作列内容强制垂直居中：vxe 默认 .vxe-cell 为 flex 且无 align-items，会随行高拉伸/顶对齐 */
  :deep(.vxe-body--column.table-operation-cell > .vxe-cell) {
    display: flex !important;
    align-items: center !important;
    height: 100%;
  }
}

.size-option-simple {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 0;
  width: 100%;
}

.size-option-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  min-width: 100px;
}

.size-option-ratio {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 80px;
}

.size-option-key {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  font-family: "Courier New", monospace;
}

// 调整下拉项高度，避免内容被裁切
:deep(.psd-size-select-dropdown) {
  max-height: calc(100vh - 200px) !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
}

:deep(.el-select-dropdown__wrap) {
  max-height: calc(100vh - 200px) !important;
  overflow-y: auto !important;
}

:deep(.el-select-dropdown__list) {
  max-height: calc(100vh - 200px) !important;
  overflow-y: auto !important;
  padding: 4px 0;
}

:deep(.el-select-dropdown__item) {
  padding: 6px 12px;
  min-height: auto;
  height: auto;
  line-height: 1.4;
  display: flex;
  align-items: center;
  position: relative;
}

:deep(.el-select-dropdown__item:hover) {
  background-color: var(--el-fill-color-light);
}

.psd-template-dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.psd-template-dialog-footer .footer-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.psd-template-dialog-footer .footer-right {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

@media (max-width: 1080px) {
  .psd-editor-split {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }

  .psd-pane--left {
    height: auto;
    overflow: visible;
    border-right: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .psd-pane--right {
    height: auto;
    overflow: visible;
  }

  .psd-pane-section--variants {
    max-height: none;
  }
}

@media (max-width: 1200px) {

  .psd-config-guide__mapping {
    grid-template-columns: 1fr;

    > div {
      border-right: 0;
      border-bottom: 1px solid var(--el-border-color-lighter);

      &:last-child {
        border-bottom: 0;
      }
    }
  }
}

// 行样式区分是否可用
:deep(.row-disabled) {
  background-color: var(--el-fill-color-lighter) !important;
  opacity: 0.4;

  &:hover {
    background-color: var(--el-fill-color-light) !important;
    opacity: 0.55;
  }
}

.psd-info-cell {
  display: flex;
  align-items: center;

  .info-icon {
    font-size: 14px;
    margin-right: 4px;
  }

  .info-text {
    line-height: 1;
  }
}

.psd-info-fullscreen-content {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 120px);

  .psd-info-header {
    padding: 16px;
    border-bottom: 1px solid var(--el-border-color);
    background: var(--el-fill-color-lighter);

    .psd-info-title {
      font-size: 16px;
      color: var(--el-text-color-primary);

      strong {
        color: var(--el-color-primary);
        font-weight: 600;
      }
    }
  }

  .psd-info-body {
    flex: 1;
    overflow: auto;
    padding: 20px;
    background: var(--el-bg-color);
  }

  .psd-info-json-fullscreen {
    margin: 0;
    padding: 20px;
    background: var(--el-fill-color-lighter);
    border-radius: 8px;
    font-size: 14px;
    line-height: 1.8;
    color: var(--el-text-color-primary);
    white-space: pre-wrap;
    word-break: break-all;
    font-family: "Courier New", "Consolas", "Monaco", monospace;
    border: 1px solid var(--el-border-color);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
    max-width: 100%;
    overflow-x: auto;
  }
}

.asset-file-meta {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-extra-light);
  border-radius: 8px;

  &__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px;
  }

  &__item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  &__item--full {
    grid-column: 1 / -1;
  }

  &__label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__value {
    font-size: 13px;
    line-height: 1.5;
    color: var(--el-text-color-primary);
    word-break: break-word;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 8px;
  }
}

.source-url-copy-btn {
  flex-shrink: 0;
  padding: 2px;
  margin-left: 2px;
}

.thumbnail-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
}

.thumbnail-card {
  position: relative;
  width: 96px;
  height: 96px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
  overflow: hidden;
  background: var(--el-fill-color-lighter);
  display: flex;
  align-items: center;
  justify-content: center;

  &__image {
    width: 100%;
    height: 100%;
    cursor: pointer;
  }

  &__actions {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 3px 4px;
    background: rgba(15, 23, 42, 0.65);
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  &:hover &__actions {
    opacity: 1;
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    padding: 0 6px;
    border: 0;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
    font-size: 11px;
    line-height: 1;
    cursor: pointer;
    transition: background-color 0.15s ease;

    &:hover {
      background: rgba(255, 255, 255, 0.28);
    }

    &--danger:hover {
      background: rgba(239, 68, 68, 0.85);
    }
  }
}

.thumbnail-cover-badge {
  position: absolute;
  top: 4px;
  left: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-size: 10px;
  font-weight: 500;
  line-height: 1.4;
  pointer-events: none;
}

.thumbnail-add-card {
  width: 96px;
  height: 96px;
  border: 1px dashed var(--el-border-color);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  transition: border-color 0.15s ease, color 0.15s ease;

  &:hover {
    border-color: var(--el-color-primary);
    color: var(--el-color-primary);
  }

  .upload-icon {
    font-size: 20px;
  }

  .upload-text {
    font-size: 12px;
    line-height: 1.2;
  }
}

.thumbnail-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.thumbnail-gen-from-psd {
  height: 28px;
  padding: 0 10px;
  border: 1px dashed var(--el-color-primary);
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  color: var(--el-color-primary);
  font-size: 12px;
  background: var(--el-color-primary-light-9);
  transition: background-color 0.15s ease;

  &:hover {
    background: var(--el-color-primary-light-8);
  }
}

@media (max-width: 768px) {
  .asset-file-meta {
    &__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}

.table-cell-copyable {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  color: var(--el-color-primary, #409eff);
  font-family: monospace;
  font-size: 12px;
  max-width: 100%;
  padding: 2px 4px;
  border-radius: 4px;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    background-color: var(--el-color-primary-light-9, rgba(64, 158, 255, 0.1));
    opacity: 0.85;

    .copy-icon {
      transform: scale(1.15);
    }
  }

  .table-cell-id {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .copy-icon {
    font-size: 13px;
    flex-shrink: 0;
    transition: transform 0.2s ease;
  }
}

.name-cell-wrapper {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 2px 0;
}

.name-cell-title {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name-cell-id {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  width: fit-content;
  padding: 1px 4px;
  margin-left: -4px;
  border-radius: 4px;
  cursor: pointer;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.3;
  color: var(--el-text-color-secondary);
  transition: background-color 0.15s ease, color 0.15s ease;

  &:hover {
    color: var(--el-color-primary, #409eff);
    background-color: var(--el-color-primary-light-9, rgba(64, 158, 255, 0.1));
  }

  .name-cell-id-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .copy-icon {
    font-size: 12px;
    flex-shrink: 0;
  }
}

.dialog-id-copyable {
  flex-shrink: 0;
  max-width: 280px;
}
</style>
