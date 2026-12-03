<template>
  <div class="dd-assoc">
    <!-- 自动运行状态条（实际执行在客户端） -->
    <DoudianAutoRunBar
      :client-id="props.clientId"
      :profile-id="props.profileId"
      @status-change="(s) => emit('runner-status-change', s)"
    />

    <!-- 顶部操作栏 -->
    <div class="dd-toolbar">
      <div class="dd-toolbar__left">
        <div class="dd-step-tabs">
          <button
            type="button"
            class="dd-step-tab"
            :class="{ 'is-active': activeStep === 'products' }"
            @click="activeStep = 'products'"
          >
            1. 本店选品
            <span v-if="selectedProductIds.length" class="dd-badge">{{ selectedProductIds.length }}</span>
          </button>
          <button
            type="button"
            class="dd-step-tab"
            :class="{ 'is-active': activeStep === 'preview' }"
            :disabled="plans.length === 0"
            @click="activeStep = 'preview'"
          >
            2. 关联方案预览
            <span v-if="plans.length" class="dd-badge">{{ plans.length }}</span>
          </button>
        </div>

        <template v-if="activeStep === 'products'">
          <el-input
            v-model="productKeyword"
            size="small"
            clearable
            placeholder="搜本店商品名称 / ID（留空拉全店）"
            class="dd-input dd-input--kw"
            @keyup.enter="loadProducts(1)"
          />
          <el-button
            size="small"
            class="dd-btn"
            :loading="loadingProducts"
            @click="loadProducts(1)"
          >
            拉取商品
          </el-button>
        </template>
      </div>

      <div class="dd-toolbar__right">
        <template v-if="activeStep === 'products'">
          <label class="dd-check-inline">
            <input v-model="includeBrand" type="checkbox" />
            <span>含品牌蹭热度词</span>
          </label>
          <div class="dd-inline-num">
            <span>每品推荐</span>
            <el-input-number
              v-model="maxCluesPerProduct"
              size="small"
              :min="1"
              :max="5"
              controls-position="right"
              class="dd-num"
            />
          </div>
          <el-button
            size="small"
            type="primary"
            class="dd-btn"
            :loading="planning"
            :disabled="selectedProductIds.length === 0"
            @click="handleGeneratePlan"
          >
            {{ planning && planningProgress ? `AI 规划中 (${planningProgress})` : `AI 生成关联方案 (${selectedProductIds.length})` }}
          </el-button>
        </template>

        <template v-else>
          <el-button
            size="small"
            class="dd-btn"
            :loading="executing && executingMode === 'dryRun'"
            :disabled="checkedExecuteItems.length === 0 || executing"
            @click="handleExecute(true)"
          >
            {{ executing && executingMode === 'dryRun' ? `模拟校验 (${executingProgress})` : `模拟校验 (${checkedExecuteItems.length})` }}
          </el-button>
          <el-button
            size="small"
            type="primary"
            class="dd-btn"
            :loading="executing && executingMode === 'submit'"
            :disabled="checkedExecuteItems.length === 0 || executing || hasInvalidChecked"
            @click="handleExecute(false)"
          >
            {{ executing && executingMode === 'submit' ? `保存并提交 (${executingProgress})` : `保存并提交 (${checkedExecuteItems.length})` }}
          </el-button>
        </template>
      </div>
    </div>

    <!-- Step 1: 本店在售商品列表 -->
    <div v-if="activeStep === 'products'" class="dd-section">
      <div class="dd-meta-bar">
        <span>
          <template v-if="hasLoadedOnce">共 {{ totalProducts }} 件在售商品，第 {{ productPage }} 页（每页 {{ productPageSize }} 条，单批最多选 10 件）</template>
          <template v-else>按需分页查询本店商品（默认不自动拉取，每页 {{ productPageSize }} 条）</template>
        </span>
        <div class="dd-meta-bar__actions">
          <button
            v-if="products.length"
            type="button"
            class="dd-link-btn"
            @click="selectTopProducts(3)"
          >
            快选前 3 件
          </button>
          <button
            v-if="selectedProductIds.length"
            type="button"
            class="dd-link-btn"
            @click="selectedProductIds = []"
          >
            清空已选
          </button>
          <el-pagination
            v-if="hasLoadedOnce"
            v-model:current-page="productPage"
            v-model:page-size="productPageSize"
            size="small"
            background
            layout="sizes, prev, pager, next, jumper"
            :page-sizes="[10, 20, 30, 50]"
            :total="totalProducts"
            :disabled="loadingProducts"
            @current-change="(p: number) => loadProducts(p)"
            @size-change="() => loadProducts(1)"
          />
        </div>
      </div>

      <div v-if="!products.length && !loadingProducts" class="dd-empty">
        输入关键词后点击上方「拉取商品」可手动单品精修；全店自动关联无需在此选品
      </div>

      <div v-else class="dd-prod-list">
        <div
          v-for="prod in products"
          :key="prod.productId"
          class="dd-prod-row"
          :class="{ 'is-selected': selectedProductIds.includes(prod.productId) }"
          @click="toggleProduct(prod.productId)"
        >
          <input
            type="checkbox"
            class="dd-checkbox"
            :checked="selectedProductIds.includes(prod.productId)"
            @click.stop="toggleProduct(prod.productId)"
          />
          <img v-if="prod.picUrl" :src="prod.picUrl" class="dd-thumb" alt="" />
          <div class="dd-prod-main">
            <div class="dd-prod-title">{{ prod.productTitle }}</div>
            <div class="dd-prod-sub">
              <span>ID: {{ prod.productId }}</span>
              <span>权重: {{ calcWeight(prod.productTitle) }}/60</span>
              <span>{{ prod.categoryPath }}</span>
              <span v-if="prod.associatedRecords?.length" class="dd-tag dd-tag--done">
                本地已关联 {{ prod.associatedRecords.length }} 次
              </span>
            </div>
            <div v-if="prod.suggestSeoTitleWords?.length" class="dd-chips">
              <span class="dd-chips__label">热搜词</span>
              <span
                v-for="w in prod.suggestSeoTitleWords.slice(0, 12)"
                :key="w"
                class="dd-chip"
              >
                {{ w }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Step 2: 商机关联预览确认 -->
    <div v-else class="dd-section">
      <div class="dd-meta-bar">
        <div class="dd-meta-bar__info">
          <span>方案由客户端本地生成</span>
          <span class="dd-tag" :class="planMeta.aiUsed ? 'dd-tag--ok' : 'dd-tag--warn'">
            {{ planMeta.aiUsed ? `AI: ${planMeta.aiModel || '客户端模型'}` : '规则兜底' }}
          </span>
          <span>搜词 {{ planMeta.totalKeywordsSearched }} 个 · 扫描商机 {{ planMeta.totalCluesFetched }} 条</span>
          <span v-if="planMeta.aiNote" class="dd-meta-warn">{{ planMeta.aiNote }}</span>
        </div>
        <div class="dd-meta-bar__actions">
          <span class="dd-hint">每品单选 1 个商机提交，避免标题互相覆盖；支持直接微调新标题</span>
        </div>
      </div>

      <div class="dd-plan-list">
        <div v-for="plan in plans" :key="plan.productId" class="dd-plan-card">
          <div class="dd-plan-card__head">
            <div class="dd-plan-card__prod">
              <input
                type="checkbox"
                class="dd-checkbox"
                :checked="enabledProducts[plan.productId] === true"
                :disabled="!selectedClueByProduct[plan.productId]"
                @change="toggleEnableProduct(plan.productId)"
              />
              <img v-if="plan.picUrl" :src="plan.picUrl" class="dd-thumb dd-thumb--sm" alt="" />
              <div class="dd-plan-card__prod-info">
                <div class="dd-prod-title">{{ plan.productTitle }}</div>
                <div class="dd-prod-sub">
                  <span>ID: {{ plan.productId }}</span>
                  <span>原权重: {{ calcWeight(plan.productTitle) }}/60</span>
                  <span>提取词: {{ plan.extractedKeywords.join(" / ") }}</span>
                </div>
              </div>
            </div>
          </div>

          <div v-if="!plan.picks.length" class="dd-plan-empty">
            未匹配到合适商机（可调整提取词或开启「含品牌蹭热度词」重试）
          </div>

          <div v-else class="dd-picks">
            <div
              v-for="pick in plan.picks"
              :key="pick.clueId"
              class="dd-pick"
              :class="{ 'is-chosen': selectedClueByProduct[plan.productId] === pick.clueId }"
              @click="selectPickForProduct(plan.productId, pick.clueId)"
            >
              <div class="dd-pick__top">
                <div class="dd-pick__left">
                  <input
                    type="radio"
                    :name="`pick-${plan.productId}`"
                    :checked="selectedClueByProduct[plan.productId] === pick.clueId"
                    @click.stop="selectPickForProduct(plan.productId, pick.clueId)"
                  />
                  <span class="dd-pick__name">{{ pick.clueName }}</span>
                  <span v-if="pick.isBrandClue" class="dd-tag dd-tag--brand">
                    品牌词: {{ pick.brandLabel || '含商标' }}
                  </span>
                  <span v-else class="dd-tag dd-tag--safe">通用词</span>
                  <span v-if="pick.searchHeatRange" class="dd-tag">热度 {{ pick.searchHeatRange }}</span>
                  <span v-for="pf in pick.profitNames" :key="pf" class="dd-tag dd-tag--profit">
                    {{ pf }}
                  </span>
                  <span v-if="pick.alreadyAssociated" class="dd-tag dd-tag--done">已关联过</span>
                </div>
                <div class="dd-pick__reason">{{ pick.reason }}</div>
              </div>

              <div class="dd-pick__editor" @click.stop>
                <div class="dd-pick__words">
                  <span class="dd-chips__label">必填商机词</span>
                  <span
                    v-for="w in pick.requiredWords"
                    :key="w"
                    class="dd-chip"
                    :class="isWordHit(pick.newTitle, w) ? 'dd-chip--hit' : 'dd-chip--miss'"
                  >
                    {{ w }}
                  </span>
                  <span
                    class="dd-weight"
                    :class="getValidation(pick).ok ? 'is-ok' : 'is-err'"
                  >
                    {{ getValidation(pick).weight }}/60
                    {{ getValidation(pick).ok ? '合规' : getValidation(pick).errors.join('，') }}
                  </span>
                </div>
                <el-input
                  v-model="pick.newTitle"
                  size="small"
                  class="dd-title-input"
                  placeholder="输入合规的新商品标题（≤60 权重且包含全部商机词）"
                />
                <div
                  v-if="execResults[`${plan.productId}:${pick.clueId}`]"
                  class="dd-exec-res"
                  :class="execResults[`${plan.productId}:${pick.clueId}`].success ? 'is-ok' : 'is-err'"
                >
                  <span>
                    [{{ execResults[`${plan.productId}:${pick.clueId}`].status === 'verified' ? '模拟通过' : execResults[`${plan.productId}:${pick.clueId}`].status === 'submitted' ? '已提交' : '失败' }}]
                    {{ execResults[`${plan.productId}:${pick.clueId}`].message }}
                  </span>
                  <span v-if="execResults[`${plan.productId}:${pick.clueId}`].liveCounter">
                    · 页面实测 {{ execResults[`${plan.productId}:${pick.clueId}`].liveCounter }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { ElButton, ElInput, ElInputNumber, ElMessage, ElMessageBox, ElPagination } from "element-plus";
import {
  executeDoudianAssociate,
  getDoudianStoreProducts,
  planDoudianAssociate,
  type DoudianAssociateCandidateVO,
  type DoudianProductAssociatePlanVO,
  type DoudianStoreProductVO,
} from "@/api/external/toolkit";
import DoudianAutoRunBar, { type DoudianRunnerSummary } from "./AutoRunBar.vue";

const props = defineProps<{
  clientId: string;
  profileId?: string;
}>();

const emit = defineEmits<{
  (e: "runner-status-change", summary: DoudianRunnerSummary): void;
}>();

const activeStep = ref<"products" | "preview">("products");

// Step 1: 本店商品（按需分页加载，不自动拉全量）
const productKeyword = ref("");
const productPage = ref(1);
const productPageSize = ref(10);
const totalProducts = ref(0);
const hasLoadedOnce = ref(false);
const loadingProducts = ref(false);
const products = ref<DoudianStoreProductVO[]>([]);
const selectedProductIds = ref<string[]>([]);

// 规划参数
const includeBrand = ref(true);
const maxCluesPerProduct = ref(3);
const planning = ref(false);
const planningProgress = ref("");
const plans = ref<DoudianProductAssociatePlanVO[]>([]);
const planMeta = reactive({
  aiUsed: false,
  aiModel: "",
  aiNote: "",
  totalKeywordsSearched: 0,
  totalCluesFetched: 0,
});

// 每品单选商机 + 是否参与本次执行
const selectedClueByProduct = reactive<Record<string, number>>({});
const enabledProducts = reactive<Record<string, boolean>>({});

// 执行状态
const executing = ref(false);
const executingMode = ref<"dryRun" | "submit">("dryRun");
const executingProgress = ref("");
const execResults = reactive<
  Record<string, { success: boolean; status: string; message: string; liveCounter?: string }>
>({});

function calcWeight(text: string): number {
  let w = 0;
  for (const ch of String(text || "")) {
    w += ch.charCodeAt(0) <= 127 ? 1 : 2;
  }
  return w;
}

function isWordHit(title: string, word: string): boolean {
  if (!word) return true;
  return String(title || "").toLowerCase().includes(word.toLowerCase());
}

function getValidation(pick: DoudianAssociateCandidateVO) {
  const title = String(pick.newTitle || "").trim();
  const weight = calcWeight(title);
  const missing = (pick.requiredWords || []).filter((w) => !isWordHit(title, w));
  const errors: string[] = [];
  if (!title) errors.push("标题为空");
  if (weight > 60) errors.push("超60权重");
  if (missing.length) errors.push(`缺:${missing.join("/")}`);
  return { ok: errors.length === 0, weight, missing, errors };
}

async function loadProducts(page = 1) {
  if (!props.clientId) return;
  loadingProducts.value = true;
  try {
    const res: any = await getDoudianStoreProducts(props.clientId, {
      keyword: productKeyword.value.trim() || undefined,
      page,
      pageSize: productPageSize.value,
      profileId: props.profileId || undefined,
    });
    const data = res?.data || res || {};
    products.value = Array.isArray(data.products) ? data.products : [];
    totalProducts.value = Number(data.total || products.value.length);
    productPage.value = page;
    hasLoadedOnce.value = true;
  } catch (err: any) {
    ElMessage.error(err?.message || "拉取本店商品失败");
  } finally {
    loadingProducts.value = false;
  }
}

function toggleProduct(productId: string) {
  const idx = selectedProductIds.value.indexOf(productId);
  if (idx >= 0) {
    selectedProductIds.value.splice(idx, 1);
  } else {
    if (selectedProductIds.value.length >= 10) {
      ElMessage.warning("单批最多选择 10 件商品");
      return;
    }
    selectedProductIds.value.push(productId);
  }
}

function selectTopProducts(count: number) {
  selectedProductIds.value = products.value.slice(0, count).map((p) => p.productId);
}

async function handleGeneratePlan() {
  const selected = products.value.filter((p) => selectedProductIds.value.includes(p.productId));
  if (!selected.length) return;
  planning.value = true;
  planningProgress.value = `0/${selected.length}`;

  const collectedPlans: DoudianProductAssociatePlanVO[] = [];
  let anyAiUsed = false;
  let lastAiModel = "";
  const aiNotes: string[] = [];
  let totalKw = 0;
  let totalClues = 0;
  let failedCount = 0;

  try {
    // 按单品顺序请求：避免多品批量 AI 规划叠加超过 60s 网关超时，并实时展示进度
    for (let i = 0; i < selected.length; i++) {
      planningProgress.value = `${i + 1}/${selected.length}`;
      try {
        const res: any = await planDoudianAssociate(props.clientId, {
          profileId: props.profileId || undefined,
          products: [selected[i]],
          maxCluesPerProduct: maxCluesPerProduct.value,
          includeBrand: includeBrand.value,
        });
        const data = res?.data || res || {};
        const batchPlans = Array.isArray(data.plans) ? data.plans : [];
        collectedPlans.push(...batchPlans);
        if (data.aiUsed) anyAiUsed = true;
        if (data.aiModel) lastAiModel = String(data.aiModel);
        if (data.aiNote) aiNotes.push(String(data.aiNote));
        totalKw += Number(data.totalKeywordsSearched || 0);
        totalClues += Number(data.totalCluesFetched || 0);
      } catch {
        failedCount++;
      }
    }

    if (!collectedPlans.length) {
      ElMessage.error("生成关联方案失败，请重试");
      return;
    }

    plans.value = collectedPlans;
    planMeta.aiUsed = anyAiUsed;
    planMeta.aiModel = lastAiModel;
    planMeta.aiNote = Array.from(new Set(aiNotes)).join("；");
    planMeta.totalKeywordsSearched = totalKw;
    planMeta.totalCluesFetched = totalClues;

    // 默认选中每个品第 1 个未关联过的商机
    Object.keys(selectedClueByProduct).forEach((k) => delete selectedClueByProduct[k]);
    Object.keys(enabledProducts).forEach((k) => delete enabledProducts[k]);
    Object.keys(execResults).forEach((k) => delete execResults[k]);

    for (const plan of plans.value) {
      const firstPick = plan.picks.find((p) => !p.alreadyAssociated) || plan.picks[0];
      if (firstPick) {
        selectedClueByProduct[plan.productId] = firstPick.clueId;
        enabledProducts[plan.productId] = true;
      }
    }
    activeStep.value = "preview";
    if (failedCount > 0) {
      ElMessage.warning(`已完成 ${collectedPlans.length}/${selected.length} 件商品规划，${failedCount} 件失败`);
    }
  } catch (err: any) {
    ElMessage.error(err?.message || "生成关联方案失败");
  } finally {
    planning.value = false;
    planningProgress.value = "";
  }
}

function selectPickForProduct(productId: string, clueId: number) {
  selectedClueByProduct[productId] = clueId;
  enabledProducts[productId] = true;
}

function toggleEnableProduct(productId: string) {
  enabledProducts[productId] = !enabledProducts[productId];
}

const checkedExecuteItems = computed(() => {
  const out: Array<{
    productId: string;
    productTitle: string;
    clueId: number;
    clueName: string;
    newTitle: string;
    requiredWords: string[];
    valid: boolean;
  }> = [];
  for (const plan of plans.value) {
    if (!enabledProducts[plan.productId]) continue;
    const clueId = selectedClueByProduct[plan.productId];
    const pick = plan.picks.find((p) => p.clueId === clueId);
    if (!pick) continue;
    out.push({
      productId: plan.productId,
      productTitle: plan.productTitle,
      clueId: pick.clueId,
      clueName: pick.clueName,
      newTitle: pick.newTitle.trim(),
      requiredWords: pick.requiredWords || [],
      valid: getValidation(pick).ok,
    });
  }
  return out;
});

const hasInvalidChecked = computed(() => checkedExecuteItems.value.some((i) => !i.valid));

async function handleExecute(dryRun: boolean) {
  const items = checkedExecuteItems.value;
  if (!items.length) return;

  if (!dryRun) {
    try {
      await ElMessageBox.confirm(
        `即将对 ${items.length} 件商品在抖店后台执行「修改标题并保存提交」，审核通过后新标题将生效。确认继续吗？`,
        "确认正式提交商机关联",
        { type: "warning", confirmButtonText: "确认提交", cancelButtonText: "取消" },
      );
    } catch {
      return;
    }
  }

  executing.value = true;
  executingMode.value = dryRun ? "dryRun" : "submit";
  executingProgress.value = `0/${items.length}`;
  let okCnt = 0;
  try {
    // 逐条顺序执行：单条抽屉交互约 8~15s，逐条发送可彻底避免多条批量超过 60s 网关超时并实时展示进度
    for (let i = 0; i < items.length; i++) {
      const { valid: _v, ...payloadItem } = items[i];
      executingProgress.value = `${i + 1}/${items.length}`;
      try {
        const res: any = await executeDoudianAssociate(props.clientId, {
          profileId: props.profileId || undefined,
          dryRun,
          items: [payloadItem],
        });
        const data = res?.data || res || {};
        const first = Array.isArray(data.results) ? data.results[0] : null;
        if (first) {
          execResults[`${payloadItem.productId}:${payloadItem.clueId}`] = {
            success: !!first.success,
            status: String(first.status || ""),
            message: String(first.message || ""),
            liveCounter: first.liveCounter,
          };
          if (first.success) okCnt++;
        } else {
          execResults[`${payloadItem.productId}:${payloadItem.clueId}`] = {
            success: false,
            status: "failed",
            message: "未返回执行结果",
          };
        }
      } catch (itemErr: any) {
        execResults[`${payloadItem.productId}:${payloadItem.clueId}`] = {
          success: false,
          status: "failed",
          message: itemErr?.message || "执行请求异常",
        };
      }
    }
    const total = items.length;
    if (okCnt === total) {
      ElMessage.success(dryRun ? `模拟校验全部通过 (${okCnt}/${total})` : `提交完成 (${okCnt}/${total})`);
    } else {
      ElMessage.warning(`执行完成：成功 ${okCnt}/${total}，请查看失败原因`);
    }
  } finally {
    executing.value = false;
    executingProgress.value = "";
  }
}


</script>

<style scoped lang="scss">
.dd-assoc {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dd-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.dd-toolbar__left,
.dd-toolbar__right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dd-step-tabs {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-light);
  gap: 2px;
}

.dd-step-tab {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--el-text-color-regular);
  font-size: 12px;
  height: 24px;
  padding: 0 10px;
  border-radius: 4px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;

  &.is-active {
    background: var(--el-bg-color);
    color: var(--el-text-color-primary);
    border-color: var(--el-border-color-light);
    font-weight: 500;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.dd-badge {
  font-size: 11px;
  padding: 0 5px;
  border-radius: 99px;
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

.dd-input--kw {
  width: 240px;
}

.dd-btn {
  height: 28px;
  border-radius: 6px;
  font-size: 12px;

  &--mini {
    height: 24px;
    padding: 0 8px;
    font-size: 11px;
  }
}

.dd-check-inline {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
}

.dd-inline-num {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dd-num {
  width: 72px;
}

.dd-meta-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
}

.dd-meta-bar__info,
.dd-meta-bar__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dd-meta-warn {
  color: var(--el-color-warning);
}

.dd-hint {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}

.dd-link-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--el-color-primary);
  font-size: 12px;
  cursor: pointer;
  padding: 0 4px;
}

.dd-empty {
  padding: 40px 16px;
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
}

.dd-prod-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow: hidden;
}

.dd-prod-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  cursor: pointer;
  transition: background-color 0.12s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: var(--el-fill-color-light);
  }

  &.is-selected {
    background: var(--el-color-primary-light-9);
  }
}

.dd-checkbox {
  margin-top: 3px;
  cursor: pointer;
}

.dd-thumb {
  width: 44px;
  height: 44px;
  border-radius: 4px;
  object-fit: cover;
  border: 1px solid var(--el-border-color-lighter);
  flex-shrink: 0;

  &--sm {
    width: 34px;
    height: 34px;
  }
}

.dd-prod-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dd-prod-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  line-height: 1.4;
  word-break: break-all;
}

.dd-prod-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.dd-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.dd-chips__label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-right: 2px;
}

.dd-chip {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  border: 1px solid var(--el-border-color-lighter);

  &--hit {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
    border-color: var(--el-color-success-light-5);
  }

  &--miss {
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
    border-color: var(--el-color-danger-light-5);
  }
}

.dd-tag {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);

  &--ok {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
    border-color: var(--el-color-success-light-5);
  }
  &--warn {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
    border-color: var(--el-color-warning-light-5);
  }
  &--brand {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning-dark-2);
    border-color: var(--el-color-warning-light-5);
  }
  &--safe {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
    border-color: var(--el-color-success-light-5);
  }
  &--profit {
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    border-color: var(--el-color-primary-light-7);
  }
  &--done {
    background: var(--el-fill-color);
    color: var(--el-text-color-regular);
  }
}

.dd-plan-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dd-plan-card {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
  overflow: hidden;
}

.dd-plan-card__head {
  padding: 10px 12px;
  background: var(--el-fill-color-blank);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.dd-plan-card__prod {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.dd-plan-card__prod-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dd-plan-empty {
  padding: 16px 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dd-picks {
  display: flex;
  flex-direction: column;
}

.dd-pick {
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  display: flex;
  flex-direction: column;
  gap: 6px;
  cursor: pointer;

  &:last-child {
    border-bottom: none;
  }

  &.is-chosen {
    background: var(--el-color-primary-light-9);
  }
}

.dd-pick__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}

.dd-pick__left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.dd-pick__name {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.dd-pick__reason {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.dd-pick__editor {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-left: 20px;
}

.dd-pick__words {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.dd-weight {
  margin-left: auto;
  font-size: 11px;
  font-weight: 500;

  &.is-ok {
    color: var(--el-color-success);
  }
  &.is-err {
    color: var(--el-color-danger);
  }
}

.dd-exec-res {
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 4px;

  &.is-ok {
    background: var(--el-color-success-light-9);
    color: var(--el-color-success);
  }
  &.is-err {
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
  }
}
</style>
