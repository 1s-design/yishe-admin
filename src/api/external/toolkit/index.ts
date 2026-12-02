import request from "@/config/axios";
import type {
  BrowserAutomationClientVO,
  BrowserAutomationCommandResponse,
  BrowserAutomationProfilesPayload,
  BrowserAutomationSmallFeatureItem,
} from "@/api/external/browserAutomation";

export type ToolkitClientVO = BrowserAutomationClientVO;
export type ToolkitProfilesPayload = BrowserAutomationProfilesPayload;
export type ToolkitToolItem = BrowserAutomationSmallFeatureItem;

export const getToolkitClients = () => {
  return request.get<ToolkitClientVO[]>({
    url: "/external/toolkit/clients",
  });
};

export const getToolkitProfiles = (clientId: string) => {
  return request.get<BrowserAutomationCommandResponse>({
    url: `/external/toolkit/${clientId}/profiles`,
  });
};

export const getToolkitTools = (clientId: string) => {
  return request.get<BrowserAutomationCommandResponse>({
    url: `/external/toolkit/${clientId}/tools`,
  });
};

export const runToolkitTool = (clientId: string, data: Record<string, any>) => {
  return request.post<BrowserAutomationCommandResponse>({
    url: `/external/toolkit/${clientId}/tools/run`,
    data,
  });
};

// ============ 抖店商机搜索（搜索词） ============

export interface DoudianSearchParams {
  keyword: string;
  page?: number;
  pageSize?: number;
  profileId?: string;
}

export const collectDoudianSearch = (clientId: string, params: DoudianSearchParams) => {
  return request.get({
    url: `/external/toolkit/${clientId}/doudian/search`,
    params,
  });
};

// ============ 抖店商机采集（双通道 + 类目关键词） ============

export interface DoudianOpportunityParams {
  channel?: "all_product" | "all_word";
  keyword: string;
  page?: number;
  pageSize?: number;
  profileId?: string;
}

export const collectDoudianOpportunity = (clientId: string, params: DoudianOpportunityParams) => {
  return request.get({
    url: `/external/toolkit/${clientId}/doudian/opportunity`,
    params,
  });
};

// ============ 抖店商机关联（客户端本地执行 + AI 改标题 + 预览确认） ============

export interface DoudianStoreProductVO {
  productId: string;
  productTitle: string;
  price: number;
  picUrl: string;
  categoryPath: string;
  categoryId: number;
  stockNum: number;
  sellNum: number;
  suggestSeoTitleWords: string[];
  associatedRecords?: Array<{
    clueId: number;
    clueName: string;
    newTitle: string;
    status: string;
    at: string;
  }>;
}

export interface DoudianAssociateCandidateVO {
  clueId: number;
  clueName: string;
  isBrandClue: boolean;
  brandLabel: string;
  categoryPath: string;
  searchHeatRange: string;
  profitNames: string[];
  requiredWords: string[];
  missingBeforeWords: string[];
  newTitle: string;
  usedHotWords: string[];
  reason: string;
  validation: {
    ok: boolean;
    weight: number;
    maxWeight: number;
    missingWords: string[];
    errors: string[];
  };
  alreadyAssociated: boolean;
}

export interface DoudianProductAssociatePlanVO {
  productId: string;
  productTitle: string;
  picUrl: string;
  categoryPath: string;
  categoryId: number;
  suggestSeoTitleWords: string[];
  extractedKeywords: string[];
  totalCandidatesScanned: number;
  picks: DoudianAssociateCandidateVO[];
}

export const getDoudianStoreProducts = (
  clientId: string,
  params: { keyword?: string; page?: number; pageSize?: number; profileId?: string },
) => {
  return request.get({
    url: `/external/toolkit/${clientId}/doudian/products`,
    params,
  });
};

export const planDoudianAssociate = (
  clientId: string,
  data: {
    profileId?: string;
    products: DoudianStoreProductVO[];
    maxCluesPerProduct?: number;
    includeBrand?: boolean;
    cluesPerKeyword?: number;
  },
) => {
  return request.post({
    url: `/external/toolkit/${clientId}/doudian/associate/plan`,
    data,
    timeout: 180_000,
  });
};

export const executeDoudianAssociate = (
  clientId: string,
  data: {
    profileId?: string;
    dryRun?: boolean;
    items: Array<{
      productId: string;
      productTitle?: string;
      clueId: number;
      clueName: string;
      newTitle: string;
      requiredWords?: string[];
    }>;
  },
) => {
  return request.post({
    url: `/external/toolkit/${clientId}/doudian/associate/execute`,
    data,
    timeout: 300_000,
  });
};

// ============ 抖店商品自动关联（admin 开关 + 状态观测，实际执行在客户端） ============

export interface DoudianRunnerStartParams {
  profileId?: string;
  mode?: "clue-batch" | "product-scan";
  /** 留空即自动从本店商品提炼 POD 卖点词 */
  categoryKeywords?: string[];
  autoFromStore?: boolean;
  maxCluesPerCategory?: number;
  maxItemsPerClue?: number;
  batchSize?: number;
  /** 同一商品最多挂几个不同商机，0 = 不限 */
  maxCluesPerProduct?: number;
  /** 宽松模式：商机只挡必驳硬坑，默认 true */
  relaxed?: boolean;
  /** 0 = 不限 */
  maxItemsPerRun?: number;
  delayMs?: number;
  auditEveryN?: number;
  maxConsecutiveFailures?: number;
  aiMode?: "smart" | "off" | "always";
  dryRun?: boolean;
  resetCursor?: boolean;
}

export const getDoudianRunnerStatus = (
  clientId: string,
  params: { profileId?: string } = {},
) => {
  return request.get({
    url: `/external/toolkit/${clientId}/doudian/runner/status`,
    params,
    timeout: 30_000,
  });
};

export const startDoudianRunner = (
  clientId: string,
  data: DoudianRunnerStartParams,
) => {
  return request.post({
    url: `/external/toolkit/${clientId}/doudian/runner/start`,
    data,
    timeout: 90_000,
  });
};

export const stopDoudianRunner = (
  clientId: string,
  data: { profileId?: string } = {},
) => {
  return request.post({
    url: `/external/toolkit/${clientId}/doudian/runner/stop`,
    data,
    timeout: 90_000,
  });
};

export const auditDoudianRunner = (
  clientId: string,
  data: { profileId?: string; limit?: number } = {},
) => {
  return request.post({
    url: `/external/toolkit/${clientId}/doudian/runner/audit`,
    data,
    timeout: 240_000,
  });
};
