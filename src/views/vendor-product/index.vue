<template>
  <ContentWrap :plain="true">
    <ListPageLayout class="vendor-product-page">
      <template #filter>
        <div class="list-page-filter list-page-filter--flat">
          <el-form :model="queryParams" label-position="top" class="list-page-search-form">
            <el-row :gutter="12" class="list-page-search-form__row">
              <el-col :xs="24" :sm="12" :md="6" :lg="5" :xl="4" class="list-page-search-form__col--base">
                <el-form-item label="所属厂家">
                  <el-select
                    v-model="queryParams.vendorId"
                    clearable
                    filterable
                    size="small"
                    placeholder="全部厂家"
                    style="width: 100%"
                    @change="handleSearch"
                  >
                    <el-option
                      v-for="vendor in vendors"
                      :key="vendor.id"
                      :label="vendor.name"
                      :value="vendor.id"
                    />
                  </el-select>
                </el-form-item>
              </el-col>

              <el-col :xs="24" :sm="12" :md="6" :lg="4" :xl="3" class="list-page-search-form__col--xs">
                <el-form-item label="供货状态">
                  <el-select
                    v-model="queryParams.status"
                    clearable
                    size="small"
                    placeholder="全部状态"
                    style="width: 100%"
                    @change="handleSearch"
                  >
                    <el-option label="全部状态" value="" />
                    <el-option label="正常供货" value="normal" />
                    <el-option label="库存紧张" value="low_stock" />
                    <el-option label="暂时缺货" value="out_of_stock" />
                    <el-option label="已停产" value="discontinued" />
                    <el-option label="打样开发中" value="sampling" />
                  </el-select>
                </el-form-item>
              </el-col>

              <el-col :xs="24" :sm="12" :md="6" :lg="6" :xl="5" class="list-page-search-form__col--wide">
                <el-form-item label="关键词">
                  <el-input
                    v-model="queryParams.search"
                    clearable
                    size="small"
                    placeholder="按编码(PRO)/名称/型号/规格搜索"
                    @keyup.enter="handleSearch"
                    @clear="handleSearch"
                  />
                </el-form-item>
              </el-col>

              <el-col :xs="24" :sm="12" :md="6" :lg="5" :xl="4" class="list-page-search-form__col--wide">
                <el-form-item label="参考价格区间 (¥)">
                  <div class="flex items-center gap-1">
                    <el-input-number
                      v-model="queryParams.minPrice"
                      :min="0"
                      :precision="2"
                      :controls="false"
                      placeholder="最低"
                      size="small"
                      style="width: 100%"
                    />
                    <span class="text-xs text-[var(--el-text-color-secondary)]">-</span>
                    <el-input-number
                      v-model="queryParams.maxPrice"
                      :min="0"
                      :precision="2"
                      :controls="false"
                      placeholder="最高"
                      size="small"
                      style="width: 100%"
                    />
                  </div>
                </el-form-item>
              </el-col>
            </el-row>

            <div class="list-page-search-form__actions">
              <el-button size="small" type="primary" :icon="Search" :loading="loading" @click="handleSearch">
                搜索
              </el-button>
              <el-button size="small" :icon="Refresh" :disabled="loading" @click="resetQuery">
                重置
              </el-button>
              <el-button size="small" type="primary" :icon="Plus" @click="openDialog()">
                新增供应商商品
              </el-button>
              <el-button
                size="small"
                type="danger"
                plain
                :disabled="!selectedIds.length"
                @click="handleBatchDelete"
              >
                批量删除
              </el-button>
            </div>
          </el-form>
        </div>
      </template>

      <template #table>
        <div
          class="list-page-panel list-page-panel--flat list-page-table-panel list-page-table-panel--flat"
        >
          <div class="list-page-table-panel__body">
            <div class="common-table">
              <vxe-grid
                v-bind="gridOptions"
                :data="list"
                :loading="loading"
                @checkbox-change="handleCheckboxChange"
                @checkbox-all="handleCheckboxAll"
              >
                <template #identitySlot="{ row }">
                  <div class="vendor-product-identity">
                    <button
                      v-if="row.id !== undefined && row.id !== null && row.id !== ''"
                      type="button"
                      class="vendor-product-copy-chip vendor-product-copy-chip--id"
                      title="点击复制 ID"
                      @click.stop="handleCopyText(row.id, 'ID')"
                    >
                      <span>#{{ row.id }}</span>
                      <el-icon class="vendor-product-copy-chip__icon"><CopyDocument /></el-icon>
                    </button>
                    <span v-else class="text-[var(--el-text-color-placeholder)]">-</span>

                    <button
                      v-if="row.code"
                      type="button"
                      class="vendor-product-copy-chip vendor-product-copy-chip--code"
                      title="点击复制编码"
                      @click.stop="handleCopyText(row.code, '编码')"
                    >
                      <span class="vendor-product-copy-chip__text">{{ row.code }}</span>
                      <el-icon class="vendor-product-copy-chip__icon"><CopyDocument /></el-icon>
                    </button>
                    <span v-else class="text-[var(--el-text-color-placeholder)]">-</span>
                  </div>
                </template>

                <template #vendorSlot="{ row }">
                  <span
                    class="cursor-pointer hover:text-[var(--el-color-primary)] font-medium"
                    @click="filterByVendor(row.vendorId)"
                  >
                    {{ row.vendor?.name || getVendorName(row.vendorId) }}
                  </span>
                </template>

                <template #statusSlot="{ row }">
                  <el-tag size="small" :type="getProductStatusTagType(row.status)">
                    {{ getProductStatusLabel(row.status) }}
                  </el-tag>
                </template>

                <template #priceSlot="{ row }">
                  <span class="font-semibold text-amber-500 text-xs">
                    {{
                      row.price === null || row.price === undefined || row.price === ""
                        ? "-"
                        : `¥${Number(row.price).toFixed(2)}`
                    }}
                  </span>
                </template>

                <template #imagesSlot="{ row }">
                  <div class="vendor-product-images" v-if="row.images?.length">
                    <el-image
                      lazy
                      v-for="(image, index) in row.images.slice(0, 3)"
                      :key="`${image}-${index}`"
                      :src="getFastPreviewImageUrl(image, { width: 240 }) || image"
                      fit="cover"
                      class="vendor-product-images__item"
                      :preview-src-list="row.images"
                      :initial-index="Number(index)"
                      preview-teleported
                      hide-on-click-modal
                    />
                    <span v-if="row.images.length > 3" class="vendor-product-images__more"
                      >+{{ row.images.length - 3 }}</span
                    >
                  </div>
                  <span v-else>-</span>
                </template>

                <template #remarkSlot="{ row }">
                  <el-tooltip
                    v-if="row.remark"
                    placement="top"
                    effect="dark"
                    :show-after="300"
                  >
                    <template #content>
                      <div class="vendor-product-remark-tooltip">{{ row.remark }}</div>
                    </template>
                    <span class="vendor-product-remark">{{ row.remark }}</span>
                  </el-tooltip>
                  <span v-else class="text-[var(--el-text-color-placeholder)]">-</span>
                </template>

                <template #createTimeSlot="{ row }">
                  <span class="table-time-text">{{ formatDate(row.createTime) }}</span>
                </template>

                <template #operationSlot="{ row }">
                  <el-dropdown :persistent="false"
                    placement="bottom-end"
                    @command="(command) => handleOperationCommand(String(command), row)"
                  >
                    <el-button type="primary" link size="small">操作</el-button>
                    <template #dropdown>
                      <el-dropdown-menu class="operation-menu-compact">
                        <el-dropdown-item command="edit">编辑</el-dropdown-item>
                        <el-dropdown-item
                          command="delete"
                          divided
                          class="operation-menu-item--danger"
                          >删除</el-dropdown-item
                        >
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </template>
              </vxe-grid>
            </div>
          </div>
        </div>
      </template>

      <template #pagination>
        <Pagination
          v-model:page="queryParams.currentPage"
          v-model:limit="queryParams.pageSize"
          :total="total"
          @pagination="loadData"
        />
      </template>
    </ListPageLayout>

    <!-- Fullscreen Product Add/Edit Dialog (Shared Component) -->
    <VendorProductDialog ref="productDialogRef" @success="loadData" />
  </ContentWrap>
</template>

<script setup lang="ts">
import { getFastPreviewImageUrl } from "@/utils/image";
import { onActivated, onMounted, reactive, ref, watch, watchEffect, shallowRef } from "vue";
import { useRoute } from "vue-router";
import {
  ElMessage,
  ElMessageBox,
} from "element-plus";
import { CopyDocument, Delete, Plus, Refresh, Search } from "@element-plus/icons-vue";
import { buildOperationColumn, buildTimeColumn, commonGridOptions, useSharedWindowSize } from "@/common/table";
import {
  batchDeleteVendorProduct,
  deleteVendorProduct,
  getVendorDetail,
  getVendorProductList,
  getVendorSelectOptions,
  type VendorProductItem,
  type VendorSelectOption,
} from "@/api/vendor";
import { formatDate } from "@/utils/formatTime";
import ListPageLayout from "@/components/ListPageLayout/index.vue";
import Pagination from "@/components/Pagination/index.vue";
import { createImageViewer } from "@/components/ImageViewer";
import VendorProductDialog from "./components/VendorProductDialog.vue";

const route = useRoute();
const loading = ref(false);
const productDialogRef = ref();
const list = shallowRef<VendorProductItem[]>([]);
const total = ref(0);
const vendors = ref<VendorSelectOption[]>([]);
const selectedIds = ref<number[]>([]);

const queryParams = reactive({
  currentPage: 1,
  pageSize: 10,
  vendorId: undefined as number | undefined,
  status: "",
  search: "",
  minPrice: undefined as number | undefined,
  maxPrice: undefined as number | undefined,
});

const getProductStatusLabel = (status?: string) => {
  const map: Record<string, string> = {
    normal: "正常供货",
    low_stock: "库存紧张",
    out_of_stock: "暂时缺货",
    discontinued: "已停产",
    sampling: "打样中",
  };
  return (status && map[status]) || status || "正常供货";
};

const getProductStatusTagType = (status?: string): "success" | "warning" | "info" | "danger" => {
  const map: Record<string, "success" | "warning" | "info" | "danger"> = {
    normal: "success",
    low_stock: "warning",
    out_of_stock: "danger",
    discontinued: "info",
    sampling: "warning",
  };
  return (status && map[status]) || "success";
};

const { height } = useSharedWindowSize();

const gridOptions = ref({
  ...commonGridOptions,
  maxHeight: Math.max(height.value - 280, 360),
  rowConfig: { keyField: "id" },
  checkboxConfig: { reserve: true },
  columns: [
    { type: "checkbox", width: 48 },
    { title: "商品名称", field: "name", minWidth: 260 },
    { title: "供应商", field: "vendorId", minWidth: 200, slots: { default: "vendorSlot" } },
    { title: "产品图", field: "images", width: 276, slots: { default: "imagesSlot" } },
    { title: "供货状态", field: "status", width: 95, slots: { default: "statusSlot" } },
    { title: "参考单价", field: "price", width: 110, slots: { default: "priceSlot" } },
    { title: "备注说明", field: "remark", minWidth: 220, slots: { default: "remarkSlot" } },
    { title: "ID / 编码", field: "code", width: 168, slots: { default: "identitySlot" } },
    { ...buildTimeColumn("创建时间", "createTime", 170), slots: { default: "createTimeSlot" } },
    buildOperationColumn("operationSlot"),
  ],
});

watchEffect(() => {
  gridOptions.value.maxHeight = Math.max(height.value - 280, 360);
});

const handleCopyText = async (val: string | number | undefined | null, label: string) => {
  const text = String(val ?? "").trim();
  if (!text) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    ElMessage.success(`已复制${label}：${text}`);
  } catch {
    ElMessage.error(`复制${label}失败`);
  }
};

const getVendorName = (vendorId?: number) =>
  vendors.value.find((item) => Number(item.id) === Number(vendorId))?.name || "-";

const filterByVendor = (vendorId?: number) => {
  queryParams.vendorId = vendorId;
  handleSearch();
};

const updateSelectedIds = (records: VendorProductItem[] = []) => {
  selectedIds.value = (records || [])
    .map((item) => Number(item.id))
    .filter((id) => Number.isInteger(id) && id > 0);
};

const loadVendors = async (ensureVendorId?: number) => {
  try {
    vendors.value = await getVendorSelectOptions();
    // 如果路由携带的 vendorId 不在列表中，单独拉取补入，确保下拉和商品行能显示厂家名称
    if (ensureVendorId && !vendors.value.some((v) => Number(v.id) === Number(ensureVendorId))) {
      try {
        const vendor = await getVendorDetail(ensureVendorId);
        if (vendor) vendors.value.unshift({ id: vendor.id!, name: vendor.name });
      } catch {}
    }
  } catch {}
};

const loadData = async () => {
  loading.value = true;
  try {
    const res = await getVendorProductList({
      page: queryParams.currentPage,
      pageSize: queryParams.pageSize,
      vendorId: queryParams.vendorId || undefined,
      status: queryParams.status || undefined,
      search: queryParams.search.trim() || undefined,
      minPrice: queryParams.minPrice,
      maxPrice: queryParams.maxPrice,
    });

    if (res && typeof res === "object" && "list" in res && "total" in res) {
      const paged = res as PageResult<VendorProductItem>;
      list.value = Array.isArray(paged.list) ? paged.list : [];
      total.value = Number(paged.total) || 0;
    } else if (Array.isArray(res)) {
      list.value = res;
      total.value = res.length;
    } else {
      list.value = [];
      total.value = 0;
    }

    selectedIds.value = [];
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  queryParams.currentPage = 1;
  loadData();
};

const resetQuery = () => {
  queryParams.vendorId = undefined;
  queryParams.status = "";
  queryParams.search = "";
  queryParams.minPrice = undefined;
  queryParams.maxPrice = undefined;
  handleSearch();
};

const openDialog = (row?: VendorProductItem) => {
  productDialogRef.value?.open(row, queryParams.vendorId);
};

const handleOperationCommand = (command: string, row: VendorProductItem) => {
  if (command === "edit") {
    openDialog(row);
    return;
  }
  if (command === "delete") {
    handleDelete(row.id);
  }
};

const handleDelete = async (id?: number) => {
  if (!id) return;
  try {
    await ElMessageBox.confirm("确认删除该供应商商品吗？", "提示", {
      type: "warning",
    });
    await deleteVendorProduct(id);
    ElMessage.success("删除成功");
    await loadData();
  } catch {}
};

const handleCheckboxChange = ({ records }: any) => {
  updateSelectedIds(records);
};

const handleCheckboxAll = ({ records }: any) => {
  updateSelectedIds(records);
};

const handleBatchDelete = async () => {
  if (!selectedIds.value.length) return;
  try {
    await ElMessageBox.confirm(
      `确认批量删除 ${selectedIds.value.length} 个供应商商品吗？`,
      "提示",
      { type: "warning" },
    );
    await batchDeleteVendorProduct(selectedIds.value);
    ElMessage.success("批量删除成功");
    await loadData();
  } catch {}
};

watch(
  () => route.query.vendorId,
  (vendorId) => {
    const numericVendorId = Number(vendorId);
    queryParams.vendorId =
      Number.isInteger(numericVendorId) && numericVendorId > 0 ? numericVendorId : undefined;
    handleSearch();
  },
  { immediate: true },
);

const initData = async () => {
  if (loading.value) return; // 防止 onMounted + onActivated 首次挂载时并发重复请求
  await loadData();
};

// 在 setup 层面预载厂家列表（含路由 vendorId 对应的厂家），
// 确保后续 watch immediate / initData 触发时 vendors 已有数据
const initialVendorId = route.query.vendorId ? Number(route.query.vendorId) : undefined;
loadVendors(initialVendorId);

onMounted(initData);

// 当页面被 keep-alive 缓存后再次进入时，onMounted 不会触发，
// 需要通过 onActivated 来确保数据加载
onActivated(initData);
</script>

<style scoped lang="scss">
:deep(.vendor-product-page) {
  gap: 10px;
  padding: 8px 0 0;
}

:deep(.vendor-product-page .list-page-layout__main) {
  gap: 10px;
}

:deep(.vendor-product-page .list-page-filter--flat) {
  gap: 10px;
  padding-bottom: 10px;
}

.vendor-product-fullscreen-dialog :deep(.el-dialog__body) {
  padding: 16px 24px;
}

.dialog-section {
  padding: 16px 18px 10px;
  margin-bottom: 16px;
  background: var(--app-content-surface-color);
  border: 1px solid var(--app-content-border-color);
  border-radius: 12px;
}

.dialog-section-title {
  margin-bottom: 16px;
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.vendor-product-form__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 6px;
}

.vendor-product-image-upload :deep(.el-upload--picture-card),
.vendor-product-image-upload :deep(.el-upload-list__item) {
  width: 110px;
  height: 110px;
  border-radius: 10px;
}

.vendor-product-identity {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 2px 0;
}

.vendor-product-copy-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.45;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease;

  &--id {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border-color: var(--el-border-color-lighter);

    &:hover {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary-light-5);
      background: var(--el-color-primary-light-9);
    }
  }

  &--code {
    font-weight: 600;
    color: var(--el-color-primary);

    &:hover {
      border-color: var(--el-color-primary-light-5);
      background: var(--el-color-primary-light-9);
    }
  }

  &__text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__icon {
    font-size: 12px;
    opacity: 0.45;
    flex-shrink: 0;
    transition: opacity 0.15s ease;
  }

  &:hover &__icon {
    opacity: 1;
  }
}

.vendor-product-images {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
}

.vendor-product-images__item {
  width: 76px;
  height: 76px;
  flex-shrink: 0;
  border-radius: 6px;
  border: 1px solid var(--el-border-color-lighter);
  cursor: zoom-in;
}

.vendor-product-images__more {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.vendor-product-remark {
  display: -webkit-box;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
  word-break: break-word;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.vendor-product-remark-tooltip {
  max-width: 380px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
