<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="ai-prompt-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col class="list-page-search-form__col--wide" :xs="24" :sm="12" :md="8" :lg="6" :xl="5">
                <el-form-item label="关键词">
                  <el-input
                    v-model="queryParams.keyword"
                    size="small"
                    placeholder="标题 / 内容"
                    clearable
                    @keyup.enter="load(1)"
                    @change="(val: string) => { if (!val) load(1); }"
                  />
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="5" :xl="4">
                <el-form-item label="类型">
                  <el-select v-model="queryParams.kind" size="small" clearable placeholder="全部" @change="load(1)">
                    <el-option label="常用片段" value="snippet" />
                    <el-option label="界面示例" value="example" />
                    <el-option label="测试用例" value="test" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col class="list-page-search-form__col--narrow" :xs="24" :sm="12" :md="8" :lg="5" :xl="4">
                <el-form-item label="分类">
                  <el-input
                    v-model="queryParams.category"
                    size="small"
                    placeholder="如 创作 / 办公"
                    clearable
                    @change="(val: string) => { if (!val) load(1); }"
                  />
                </el-form-item>
              </el-col>
            </el-row>
            <div class="list-page-search-form__actions">
              <el-button size="small" type="primary" :icon="Search" :loading="loading" @click="load(1)">搜索</el-button>
              <el-button size="small" type="primary" :icon="Plus" @click="openCreate">新建模板</el-button>
              <el-button size="small" @click="load(1)">刷新</el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #table>
        <div class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat">
          <div class="list-page-table-panel__body">
            <div class="common-table">
              <vxe-grid v-bind="gridOptions" :max-height="tableMaxHeight" :data="list" :loading="loading">
                <template #titleSlot="{ row }">
                  <div class="prompt-title-cell">
                    <div class="prompt-title-row">
                      <span class="prompt-title">{{ row.title }}</span>
                      <el-tag v-if="row.isExample" size="small" type="warning">示例</el-tag>
                    </div>
                    <span class="prompt-content">{{ row.content }}</span>
                  </div>
                </template>

                <template #kindSlot="{ row }">
                  <el-tag size="small" :type="kindTagType(row.kind)">{{ kindLabel(row.kind) }}</el-tag>
                </template>

                <template #tagsSlot="{ row }">
                  <div class="prompt-tags">
                    <el-tag v-for="t in (row.tags || []).slice(0, 3)" :key="t" size="small" effect="plain">
                      {{ t }}
                    </el-tag>
                  </div>
                </template>

                <template #operationSlot="{ row }">
                  <div class="flex items-center">
                    <el-dropdown placement="bottom-end" @command="(cmd: string) => handleCommand(cmd, row)">
                      <el-button type="primary" link size="small">
                        操作
                        <el-icon class="el-icon--right"><ArrowDown /></el-icon>
                      </el-button>
                      <template #dropdown>
                        <el-dropdown-menu class="operation-menu-compact">
                          <el-dropdown-item command="edit">编辑</el-dropdown-item>
                          <el-dropdown-item command="copy">复制内容</el-dropdown-item>
                          <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
                        </el-dropdown-menu>
                      </template>
                    </el-dropdown>
                  </div>
                </template>
              </vxe-grid>
            </div>
          </div>
          <div class="list-page-panel list-page-panel--flat list-page-table-panel__pagination list-page-table-panel__pagination--flat">
            <el-pagination
              background
              layout="total, prev, pager, next, sizes"
              :total="total"
              :current-page="page"
              :page-size="pageSize"
              :page-sizes="[10, 20, 50]"
              @current-change="(p: number) => load(p)"
              @size-change="(s: number) => { pageSize = s; load(1); }"
            />
          </div>
        </div>
      </template>
    </ListPageLayout>

    <!-- 新建 / 编辑 -->
    <el-dialog
      v-model="editVisible"
      width="680px"
      align-center
      destroy-on-close
      :close-on-click-modal="false"
      class="prompt-editor-dialog"
    >
      <template #header>
        <div class="prompt-dialog-header">
          <div class="prompt-dialog-header__left">
            <span class="prompt-dialog-header__title">
              {{ editingId ? '编辑提示词模板' : '新建提示词模板' }}
            </span>
            <span class="prompt-dialog-header__badge">{{ kindLabel(form.kind) }}</span>
          </div>
          <span class="prompt-dialog-header__sub">支持快捷复用与分类管理</span>
        </div>
      </template>

      <div class="prompt-editor" @keydown.meta.enter.prevent="submit" @keydown.ctrl.enter.prevent="submit">
        <!-- 标题 -->
        <div class="prompt-field">
          <div class="prompt-field__head">
            <label>标题 <em>*</em></label>
            <span class="prompt-field__meta">{{ form.title.length }}/80</span>
          </div>
          <el-input
            v-model="form.title"
            placeholder="例如：英文催款邮件、商品卖点提炼"
            maxlength="80"
          />
        </div>

        <!-- 类型（分段选择） + 分类 -->
        <div class="prompt-meta-row">
          <div class="prompt-field prompt-field--kind">
            <label>类型</label>
            <div class="prompt-segmented" role="radiogroup">
              <button
                v-for="opt in kindOptions"
                :key="opt.value"
                type="button"
                class="prompt-segmented__item"
                :class="{ 'is-active': form.kind === opt.value }"
                @click="form.kind = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
          <div class="prompt-field prompt-field--category">
            <label>分类</label>
            <el-input v-model="form.category" placeholder="如：创作 / 办公 / 开发" clearable />
          </div>
        </div>

        <!-- 提示词内容（主编辑区） -->
        <div class="prompt-field">
          <div class="prompt-field__head">
            <label>提示词内容 <em>*</em></label>
            <span class="prompt-field__meta">{{ form.content.trim().length }} 字</span>
          </div>
          <el-input
            v-model="form.content"
            type="textarea"
            :autosize="{ minRows: 7, maxRows: 14 }"
            placeholder="输入可一键复用的提示词正文…"
            class="prompt-content-textarea"
          />
        </div>

        <!-- 标签 -->
        <div class="prompt-field">
          <div class="prompt-field__head">
            <label>标签</label>
            <span class="prompt-field__meta">中英文逗号分隔</span>
          </div>
          <el-input v-model="form.tagsText" placeholder="如：总结, 效率, 电商" clearable />
          <div v-if="parsedTags.length" class="prompt-tag-preview">
            <span v-for="t in parsedTags" :key="t" class="prompt-tag-chip">{{ t }}</span>
          </div>
        </div>

        <!-- 使用说明 -->
        <div class="prompt-field">
          <label>使用说明</label>
          <el-input
            v-model="form.description"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 4 }"
            placeholder="可选，补充适用场景或填写备注"
          />
        </div>

        <!-- 界面示例开关行 -->
        <div class="prompt-toggle-row">
          <div class="prompt-toggle-row__info">
            <span class="prompt-toggle-row__label">展示为界面示例</span>
            <span class="prompt-toggle-row__desc">开启后将在快捷提示词示例中优先推荐展示</span>
          </div>
          <el-switch v-model="form.isExample" size="small" />
        </div>

        <!-- 测试期望（仅 kind=test 显示） -->
        <div v-if="form.kind === 'test'" class="prompt-test-card">
          <div class="prompt-test-card__header">
            <span>测试期望</span>
            <span class="prompt-test-card__hint">用于 Agent 自动化验证（可选）</span>
          </div>
          <div class="prompt-test-card__grid">
            <div class="prompt-field">
              <label>期望调用的工具</label>
              <el-input v-model="form.expectToolsText" placeholder="task.create, prompt_template.list" />
            </div>
            <div class="prompt-field">
              <label>期望输出包含</label>
              <el-input v-model="form.expectContainsText" placeholder="已创建, 定时任务" />
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="prompt-dialog-footer">
          <span class="prompt-dialog-footer__hint">⌘ + Enter 快速保存</span>
          <div class="prompt-dialog-footer__actions">
            <el-button size="small" @click="editVisible = false">取消</el-button>
            <el-button size="small" type="primary" :loading="saving" @click="submit">
              {{ editingId ? '保存修改' : '创建模板' }}
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>
  </ContentWrap>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ArrowDown, Plus, Search } from '@element-plus/icons-vue';
import ContentWrap from '@/components/ContentWrap/src/ContentWrap.vue';
import ListPageLayout from '@/components/ListPageLayout/index.vue';
import {
  buildOperationColumn,
  buildTimeColumn,
  commonGridOptions,
  useTableMaxHeight,
} from '@/common/table';
import {
  createAiPromptTemplate,
  deleteAiPromptTemplate,
  getAiPromptTemplate,
  getAiPromptTemplateList,
  updateAiPromptTemplate,
  type AiPromptTemplateItem,
} from '@/api/aiPromptTemplate';

const loading = ref(false);
const list = ref<AiPromptTemplateItem[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
const tableMaxHeight = useTableMaxHeight(240, 360);

const queryParams = reactive({
  keyword: '',
  kind: '',
  category: '',
});

const gridOptions = computed(() => ({
  ...commonGridOptions,
  rowConfig: { keyField: 'id' },
  columns: [
    { title: '提示词', field: 'title', minWidth: 300, slots: { default: 'titleSlot' } },
    { title: '类型', field: 'kind', width: 100, slots: { default: 'kindSlot' } },
    { title: '分类', field: 'category', width: 110 },
    { title: '标签', field: 'tags', minWidth: 140, slots: { default: 'tagsSlot' } },
    { title: '使用次数', field: 'useCount', width: 90, align: 'center' },
    buildTimeColumn('创建时间', 'createTime', 150),
    buildOperationColumn('operationSlot', 90),
  ],
}));

function kindLabel(k?: string) {
  return k === 'example' ? '界面示例' : k === 'test' ? '测试用例' : '常用片段';
}
function kindTagType(k?: string) {
  return k === 'example' ? 'warning' : k === 'test' ? 'danger' : 'success';
}

async function load(p = 1) {
  page.value = p;
  loading.value = true;
  try {
    const data = await getAiPromptTemplateList({
      page: p,
      pageSize: pageSize.value,
      keyword: queryParams.keyword || undefined,
      kind: queryParams.kind || undefined,
      category: queryParams.category || undefined,
    });
    const result: any = data;
    list.value = result?.items || result?.list || [];
    total.value = Number(result?.total || list.value.length);
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败');
  } finally {
    loading.value = false;
  }
}

// ── 编辑 ────────────────────────────────────────────────────
const kindOptions: Array<{ label: string; value: 'snippet' | 'example' | 'test' }> = [
  { label: '常用片段', value: 'snippet' },
  { label: '界面示例', value: 'example' },
  { label: '测试用例', value: 'test' },
];

const editVisible = ref(false);
const saving = ref(false);
const editingId = ref('');
const form = reactive({
  title: '',
  content: '',
  description: '',
  kind: 'snippet' as 'snippet' | 'example' | 'test',
  isExample: false,
  category: '',
  tagsText: '',
  expectToolsText: '',
  expectContainsText: '',
});

const parsedTags = computed(() => splitList(form.tagsText));

function openCreate() {
  editingId.value = '';
  form.title = '';
  form.content = '';
  form.description = '';
  form.kind = 'snippet';
  form.isExample = false;
  form.category = '';
  form.tagsText = '';
  form.expectToolsText = '';
  form.expectContainsText = '';
  editVisible.value = true;
}

async function openEdit(row: AiPromptTemplateItem) {
  try {
    const t = await getAiPromptTemplate(row.id);
    editingId.value = t.id;
    form.title = t.title || '';
    form.content = t.content || '';
    form.description = t.description || '';
    form.kind = (t.kind as any) || 'snippet';
    form.isExample = Boolean(t.isExample);
    form.category = t.category || '';
    form.tagsText = (t.tags || []).join(', ');
    form.expectToolsText = ((t.testExpect as any)?.expectTools || []).join(', ');
    form.expectContainsText = ((t.testExpect as any)?.expectContains || []).join(', ');
    editVisible.value = true;
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败');
  }
}

function splitList(s: string) {
  return s
    .split(/[,，]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

async function submit() {
  if (!form.title.trim() || !form.content.trim()) {
    ElMessage.warning('请填写标题与提示词内容');
    return;
  }
  saving.value = true;
  try {
    const payload: any = {
      title: form.title.trim(),
      content: form.content.trim(),
      description: form.description.trim(),
      kind: form.kind,
      isExample: form.isExample,
      category: form.category.trim() || undefined,
      tags: splitList(form.tagsText),
    };
    if (form.kind === 'test') {
      payload.testExpect = {
        expectTools: splitList(form.expectToolsText),
        expectContains: splitList(form.expectContainsText),
      };
    }
    if (editingId.value) {
      await updateAiPromptTemplate(editingId.value, payload);
      ElMessage.success('已保存');
    } else {
      await createAiPromptTemplate(payload);
      ElMessage.success('模板已创建');
    }
    editVisible.value = false;
    load(editingId.value ? page.value : 1);
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败');
  } finally {
    saving.value = false;
  }
}

function handleCommand(cmd: string, row: AiPromptTemplateItem) {
  switch (cmd) {
    case 'edit':
      openEdit(row);
      break;
    case 'copy':
      navigator.clipboard
        ?.writeText(row.content)
        .then(() => ElMessage.success('内容已复制'))
        .catch(() => ElMessage.error('复制失败'));
      break;
    case 'delete':
      ElMessageBox.confirm(`确认删除提示词「${row.title}」？`, '提示', { type: 'warning' })
        .then(async () => {
          await deleteAiPromptTemplate(row.id);
          ElMessage.success('已删除');
          load(page.value);
        })
        .catch(() => undefined);
      break;
  }
}

onMounted(() => load(1));
</script>

<style scoped lang="scss">
:deep(.ai-prompt-page) {
  gap: 10px;
  padding: 8px 0 0;
}
:deep(.ai-prompt-page .list-page-layout__main) {
  gap: 10px;
}
:deep(.ai-prompt-page .list-page-filter--flat) {
  gap: 10px;
  padding-bottom: 10px;
}
:deep(.ai-prompt-page .list-page-table-panel__body) {
  padding: 0;
}
:deep(.ai-prompt-page .list-page-table-panel__pagination--flat) {
  padding: 14px 0 0;
  justify-content: flex-end;
  border-top: 1px solid var(--list-page-panel-border, var(--el-border-color-lighter));
}

.prompt-title-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.prompt-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.prompt-title {
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prompt-content {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.prompt-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
</style>

<style lang="scss">
.prompt-editor-dialog.el-dialog {
  max-width: calc(100vw - 32px);
  max-height: 88vh;
  display: flex !important;
  flex-direction: column !important;
  padding: 0 !important;
  border-radius: 10px !important;
  border: 1px solid var(--el-border-color-lighter);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08) !important;
  overflow: hidden !important;
  background: var(--el-bg-color-overlay) !important;

  .el-dialog__header {
    padding: 14px 20px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    margin-right: 0;
  }

  .el-dialog__headerbtn {
    top: 14px;
    right: 14px;
    width: 28px;
    height: 28px;
    border-radius: 6px;
    transition: background-color 0.15s ease;

    &:hover {
      background: var(--el-fill-color-light);
    }
  }

  .el-dialog__body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 0;
  }

  .el-dialog__footer {
    padding: 12px 20px;
    border-top: 1px solid var(--el-border-color-lighter);
    background: var(--el-bg-color-overlay);
  }
}

.prompt-dialog-header {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 28px;

  &__left {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__title {
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--el-text-color-primary);
  }

  &__badge {
    font-size: 11px;
    font-weight: 500;
    line-height: 1;
    padding: 3px 7px;
    border-radius: 4px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
  }

  &__sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.prompt-editor {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px 20px;

  .el-input__wrapper {
    border-radius: 6px;
    box-shadow: 0 0 0 1px var(--el-border-color) inset;
  }

  .el-textarea__inner {
    border-radius: 6px;
    font-size: 13px;
    line-height: 1.6;
    padding: 8px 11px;
  }
}

.prompt-meta-row {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.prompt-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  label {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-regular);

    em {
      color: var(--el-color-danger);
      font-style: normal;
    }
  }

  &__meta {
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    font-variant-numeric: tabular-nums;
  }
}

.prompt-segmented {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: 7px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);

  &__item {
    height: 26px;
    border: 1px solid transparent;
    border-radius: 5px;
    background: transparent;
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;

    &:hover {
      color: var(--el-text-color-primary);
    }

    &.is-active {
      background: var(--el-bg-color);
      color: var(--el-text-color-primary);
      border-color: var(--el-border-color-lighter);
    }
  }
}

.prompt-content-textarea {
  .el-textarea__inner {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "PingFang SC", sans-serif;
    background: var(--el-fill-color-blank);
  }
}

.prompt-tag-preview {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}

.prompt-tag-chip {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
}

.prompt-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);

  &__info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &__label {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-primary);
  }

  &__desc {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
}

.prompt-test-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-extra-light);

  &__header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__hint {
    font-size: 11px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
}

.prompt-dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  &__hint {
    font-size: 11px;
    color: var(--el-text-color-placeholder);
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

@media (max-width: 640px) {
  .prompt-meta-row,
  .prompt-test-card__grid {
    grid-template-columns: 1fr;
  }
}
</style>
