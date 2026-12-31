import request from "@/config/axios";

export type CleanupBindingRuleKey =
  | "missingPublishConfig"
  | "missingSticker"
  | "failedOrEnded"
  | "stalePending"
  | "missingPsdSetNonSuccess"
  | "inactivePublishConfig";

export interface CleanupBindingPreviewResult {
  totalCount: number;
  matchedCount: number;
  selectedRules: CleanupBindingRuleKey[];
  counts: Record<CleanupBindingRuleKey, number>;
}

export const podPublishImageBindingApi = {
  // 分页查询图片发布绑定记录（POST）
  page: (data: {
    currentPage?: number;
    pageSize?: number;
    psdSetId?: string;
    stickerId?: string;
    publishConfigId?: string;
    status?: string;
  }) =>
    request.post({
      url: "/pod-publish-image-binding/page",
      data,
    }),
  // 查询发布配置可选列表
  getPublishConfigOptions: () =>
    request.get({ url: "/pod-publish-image-binding/publish-config-options" }),
  // 获取绑定记录详情
  getDetail: (id: string) =>
    request.get({ url: "/pod-publish-image-binding/" + id }),
  // 预览可清理的失效绑定记录统计
  previewCleanup: (rules?: CleanupBindingRuleKey[]) =>
    request.post<CleanupBindingPreviewResult>({
      url: "/pod-publish-image-binding/cleanup/preview",
      data: { rules },
    }),
  // 执行清理失效绑定记录
  executeCleanup: (rules: CleanupBindingRuleKey[]) =>
    request.post<{ deletedCount: number; selectedRules: CleanupBindingRuleKey[] }>({
      url: "/pod-publish-image-binding/cleanup/execute",
      data: { rules },
    }),
  // 批量删除绑定记录
  batchDelete: (ids: string[]) =>
    request.post<{ deletedCount: number }>({
      url: "/pod-publish-image-binding/batch-delete",
      data: { ids },
    }),
  // 删除单条绑定记录
  deleteOne: (id: string) =>
    request.delete<{ deletedCount: number }>({
      url: "/pod-publish-image-binding/" + id,
    }),
};
