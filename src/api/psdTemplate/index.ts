/*
 * @Author: chan-max jackieontheway666@gmail.com
 * @Date: 2025-05-19 05:55:18
 * @LastEditors: chan-max jackieontheway666@gmail.com
 * @LastEditTime: 2025-05-25 08:37:41
 * @FilePath: /yishe-admin/src/api/psdTemplate/index.ts
 * @Description: 这是默认设置,请设置`customMade`, 打开koroFileHeader查看配置 进行设置: https://github.com/OBKoro1/koro1FileHeader/wiki/%E9%85%8D%E7%BD%AE
 */
import request from "@/config/axios";

export const psdTemplateApi = {
  getPsdTemplateDetail: async (id: string) => {
    return await request.get({ url: `/psd-template/${id}` });
  },

  getPsdTemplatePage: async (data: any) => {
    return await request.post({ url: `/psd-template/page`, data });
  },

  // 查询YiShe 模板详情
  getShopTemplate: async (id: number) => {
    return await request.get({ url: `/shop/shop-template/get?id=` + id });
  },

  // 新增YiShe 模板
  createPsdTemplate: async (data) => {
    return await request.post({
      url: `/psd-template/create`,
      data,
    });
  },

  // 修改YiShe 模板
  updatePsdTemplate: async (data) => {
    return await request.post({ url: `/psd-template/update`, data });
  },

  // 新增或更新模板预定义配置方案
  upsertPsdTemplateConfigVariant: async (id: string, data: Record<string, any>) => {
    return await request.post({
      url: `/psd-template/${id}/config-variants`,
      data,
    });
  },

  // 上传模板专属素材（背景图/装饰图，直传 COS 不进文件资源）
  uploadTemplateAsset: async (
    id: string,
    file: File,
    kind: "background" | "overlay",
    name?: string,
  ) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", kind);
    if (name) formData.append("name", name);
    return await request.post({
      url: `/psd-template/${id}/assets/upload`,
      data: formData,
      headersType: "multipart/form-data",
    });
  },

  // 删除YiShe 模板
  deleteShopTemplate: async (data) => {
    return await request.post({ url: `/psd-template/delete`, data });
  },

  // AI补全PSD模板内容（根据缩略图分析）
  aiCompleteContent: async (id: string, prompt?: string) => {
    return await request.post({
      url: `/psd-template/ai-complete/${id}`,
      data: { prompt },
    });
  },

  // 批量移动PSD模板到文件夹
  batchMove: async (data: { ids: string[]; folderId: string | null }) => {
    return await request.post({
      url: `/psd-template/batch-move`,
      data,
    });
  },

  copyToUser: async (data: { ids: string[] | string; targetUserId: string }) => {
    return await request.post({
      url: `/psd-template/copy-to-user`,
      data,
    });
  },

  shareToUser: async (data: { ids: string[] | string; targetUserId: string }) => {
    return await request.post({
      url: `/psd-template/share-to-user`,
      data,
    });
  },

  getSharedRecords: async (id: string) => {
    return await request.get({
      url: `/psd-template/${id}/shared-records`,
    });
  },

  moveToUser: async (data: { ids: string[] | string; targetUserId: string }) => {
    return await request.post({
      url: `/psd-template/move-to-user`,
      data,
    });
  },
};
