import type { PlatformConfig } from './types'

export const kuaishouShopPlatformConfig: PlatformConfig = {
  platform: 'kuaishou_shop',
  label: '快手小店',
  description: '快手小店商品发布骨架配置',
  supportVideo: true,
  supportImage: true,
  titleMaxLength: 60,
  fields: [
    {
      key: 'sameId',
      label: '模板 sameId',
      type: 'input',
      placeholder: '请输入快手小店 add?sameId=... 中的 sameId',
      span: 24,
      tooltip: '发布端会基于这个 sameId 打开快手小店模板创建页'
    },
    {
      key: 'vendorId',
      label: '绑定厂家',
      type: 'select',
      placeholder: '请选择厂家',
      span: 24
    },
    {
      key: 'vendorProducts',
      label: '供应商商品',
      type: 'vendor-products',
      span: 24,
      tooltip: '选择厂家后可选商品。编码规则：有商品时"素材码-商品码"，无商品时"素材码"。'
    },
    {
      key: 'psdImageIndexes',
      label: '套图图片序号',
      type: 'input',
      placeholder: '留空使用全部，例如：1, 1-3, shuffle(1-5:4), random(1,3,5)',
      span: 24,
      tooltip: '支持点选快捷配置，或手填：单张 1、范围 2-5、打乱 shuffle(1-3)、随机取N张 shuffle(1-5:4)、抽1张 random(1,3,5)'
    },
    {
      key: 'appendImageUrls',
      label: '附加图片',
      type: 'url-list',
      placeholder: '请输入 http/https URL，多个用 | 分隔随机（如 urlA|urlB|urlC）',
      defaultValue: [],
      span: 24,
      tooltip: '适合材质图、说明图等固定复用图片，会在生成发布任务时追加到商品图片后面'
    }
  ]
}
