// 文件资源菜单权限 key
const FILE_RESOURCE_MENU_KEY = "resource.file-resource";

export interface MenuAccessOption {
  key: string;
  label: string;
  adminOnly?: boolean;
  legacyKeys?: string[];
}

export interface MenuAccessGroup {
  label: string;
  options: MenuAccessOption[];
}

export const ADMIN_ONLY_MENU_KEYS = new Set([
  "system.user",
  "system.company",
  "system.role",
  "system.websocket",
  "system.service-file-cache",
  "system.operatelog",
  "system.file-log",
  "system.service-status",
  "system.vector-search",
  "system.maintenance",
  "system.maintenance-overview",
  "system.maintenance-settings",
]);

export const ROUTE_MENU_KEY_MAP: Record<string, string> = {
  Index: "home.index",
  HotSearch: "home.hot-search",
  ToolsIndex: "home.tools",
  Statistics: "home.statistics",
  VectorSearch: "system.vector-search",
  DesignKnowledge: "home.design-knowledge",
  DesignPrompt: "home.design-prompt",
  CrawlerMaterial: "resource.crawler-material",
  Material: "resource.material",
  CustomSticker: "resource.custom-sticker",
  VideoMaterial: "resource.video-material",
  FileResource: FILE_RESOURCE_MENU_KEY,
  CollectFile: "resource.collect-file",
  Asset3d: "resource.asset-3d",
  Font: "resource.font",
  Psd: "resource.psd",
  StoryScript: "resource.story-script",
  Sentence: "resource.sentence",
  MindMapIndex: "mind-map.index",
  TextDocument: "resource.text-document",
  DesignInspiration: "resource.design-inspiration",
  CodeScript: "content.code-script",
  CodeScriptSchedule: "content.code-script-schedule",
  VideoRecord: "content.video-record",
  ImageProcessingRecord: "content.image-processing-record",
  OperationToolkitTemu: "external.toolkit.temu",
  OperationToolkitDoudian: "external.toolkit.doudian",
  OperationToolkitPdd: "external.toolkit.pdd",
  OperationToolkitKuaishouShop: "external.toolkit.kuaishou-shop",
  OperationToolkitQianniu: "external.toolkit.qianniu",
  OperationToolkitAlibaba1688: "external.toolkit.alibaba-1688",
  OperationToolkitAmazon: "external.toolkit.amazon",
  ExternalToolkitLegacy: "external.toolkit",
  ExternalTemuLegacy: "external.toolkit.temu",
  ExternalBrowserAutomation: "external.browser-automation",
  ExternalBrowserPlugin: "external.browser-plugin",
  DesignToolConnection: "design-tool.connection",
  ExternalPsAutomation: "external.ps-automation",
  ExternalGoogleArt: "external.google-art",
  ClientManagement: "client.management",
  AiAssistant: "ai.assistant",
  AiSkills: "ai.skills",
  AiTti: "ai.tti",
  AiTts: "ai.tts",
  AiAgentConsole: "ai.agent",
  AiModelService: "ai.model-service",
  AiImageAnalysis: "ai.image-analysis",
  Prompt: "ai.prompt",
  McpConsole: "ai.mcp",
  ProductCategory: "product.category",
  ProductIndex: "product.index",
  ProductGenerationTemplate: "product.generation-template",
  PsdSet: "product.psd-set",
  PublishBindingRecords: "product.binding-records",
  DesignRequest: "product.design-request",
  PublishConfig: "product.publish-config",
  SystemQueue: "product.queue",
  EcomPlatformCollectCapabilityPage: "operation.ecom-platform-collect.capabilities",
  EcomPlatformCollectTaskPage: "operation.ecom-platform-collect.tasks",
  EcomPlatformCollectRunPage: "operation.ecom-platform-collect.runs",
  EcomPlatformCollectRawPage: "operation.ecom-platform-collect.raw-records",
  EcomSelectionAnalysisTaskPage: "operation.ecom-selection-analysis.tasks",
  EcomSelectionAnalysisRunPage: "operation.ecom-selection-analysis.runs",
  EcomSelectionAnalysisResultPage: "operation.ecom-selection-analysis.results",
  EcomSelectionSupplyMatchTaskPage: "operation.ecom-selection-supply-match.tasks",
  EcomSelectionSupplyMatchRunPage: "operation.ecom-selection-supply-match.runs",
  EcomSelectionSupplyMatchItemPage: "operation.ecom-selection-supply-match.items",
  ExtensionCollectIndex: "operation.extension-collect",
  OperationLinkNavigation: "operation.link-navigation",
  ShopIndex: "operation.shop",
  VendorIndex: "operation.vendor",
  VendorProductIndex: "operation.vendor-product",
  CommonUrlIndex: "resource.common-url",
  SystemAiApiKeyIndex: "system.ai-api-key",
  SystemAiUsageLogIndex: "system.ai-usage-log",
  SystemDataCleanupIndex: "system.data-cleanup",
  MessagePushIndex: "system.message-push",
  User: "system.user",
  Company: "system.company",
  PublicUser: "system.public-user",
  Role: "system.role",
  // PublicUserBehaviorLog: "system.public-user-behavior-log",
  IndependentSiteDesignRequest: "independent-site.design-request",
  IndependentSiteOpenDocs: "independent-site.open-docs",
  IndependentSiteUserBehaviorLog: "independent-site.user-behavior-log",
  SystemWebsocketConnections: "system.websocket",
  SystemServiceFileCache: "system.service-file-cache",
  SystemOperateLog: "system.operatelog",
  SystemFileLog: "system.file-log",
  SystemServiceStatus: "system.service-status",
  SystemMaintenance: "system.maintenance",
  SystemMaintenanceOverview: "system.maintenance-overview",
  SystemMaintenanceSettings: "system.maintenance-settings",
  PersonalSettings: "personal.settings",
  MyOrganization: "personal.organization",

  // ── 补充：以下菜单此前没有登记 key，导致「分配权限」里看不到、
  // 且对所有角色永远可见（权限形同虚设）。逐个补齐，保证菜单可被分配。
  WorkflowIndex: "workflow.my",
  WorkflowLibrary: "workflow.library",
  WorkflowNodeExecution: "workflow.node-execution",
  ResourceLibrarySticker: "resource-library.sticker",
  ResourceLibraryCustomSticker: "resource-library.custom-sticker",
  ResourceLibraryPsd: "resource-library.psd-template",
  ResourceLibraryFont: "resource-library.font-template",
  ResourceLibraryAsset3d: "resource-library.asset-3d",
  ResourceLibraryFile: "resource-library.file-resource",
  ResourceLibrarySentence: "resource-library.sentence",
  ResourceLibraryAiSkill: "resource-library.ai-skill",
  ResourceLibraryPrompt: "resource-library.prompt",
  ResourceLibraryDesignPrompt: "resource-library.design-prompt",
  FileAsset: "resource.file-asset",
  AiAgent: "ai.agent",
  AgentRunTasks: "ai.agent-runs",
  AiRoles: "ai.roles",
  AiScheduledTask: "ai.scheduled-task",
  AiPromptTemplate: "ai.prompt-template",
  Sandbox: "content.sandbox",
  RemotionSkill: "content.remotion-skill",
  RemotionTemplate: "content.remotion-template",
  ExternalImageCollect: "external.image-collect",
  ExternalMediaCollect: "external.media-collect",
  ExternalNewsCollect: "external.news-collect",
  ExternalHotsearchCollect: "external.hotsearch-collect",
  ExternalDataToolsCollect: "external.data-tools-collect",
  OperationToolkitWeibo: "external.toolkit.weibo",
  OperationToolkitDouyin: "external.toolkit.douyin",
  OperationToolkitXiaohongshu: "external.toolkit.xiaohongshu",
  OperationToolkitKuaishou: "external.toolkit.kuaishou",
  IndependentSiteComment: "independent-site.comment",
  MyNotifyMessage: "personal.messages",
};

export const ROUTE_MENU_LEGACY_KEY_MAP: Record<string, string[]> = {
  VectorSearch: ["home.vector-search"],
  OperationToolkitTemu: ["external.toolkit"],
  OperationToolkitDoudian: ["external.toolkit"],
  OperationToolkitPdd: ["external.toolkit"],
  OperationToolkitKuaishouShop: ["external.toolkit"],
  OperationToolkitQianniu: ["external.toolkit"],
  OperationToolkitAlibaba1688: ["external.toolkit"],
  OperationToolkitAmazon: ["external.toolkit"],
  EcomPlatformCollectCapabilityPage: ["operation.ecom-platform-collect"],
  EcomPlatformCollectTaskPage: ["operation.ecom-platform-collect"],
  EcomPlatformCollectRunPage: ["operation.ecom-platform-collect"],
  EcomPlatformCollectRawPage: ["operation.ecom-platform-collect"],
  EcomSelectionAnalysisTaskPage: ["operation.ecom-platform-collect"],
  EcomSelectionAnalysisRunPage: ["operation.ecom-platform-collect"],
  EcomSelectionAnalysisResultPage: ["operation.ecom-platform-collect"],
  EcomSelectionSupplyMatchTaskPage: ["operation.ecom-platform-collect"],
  EcomSelectionSupplyMatchRunPage: ["operation.ecom-platform-collect"],
  EcomSelectionSupplyMatchItemPage: ["operation.ecom-platform-collect"],
  ExtensionCollectIndex: ["operation.ecom-platform-collect"],
};

/**
 * 现行菜单 key 全集。
 *
 * 兼容 key（legacyMenuKeys）的语义是「旧版本存的 key 等价于现在的哪些 key」。
 * 但有些「旧 key」本身就是现行 key（例如 `resource.material` 同时是「图片素材」
 * 的现行 key，又被登记成「自定义贴纸」的兼容 key）。这类 key 不能当别名展开：
 * 否则只要勾了「图片素材」，「自定义贴纸」就会被自动带回来，永远取消不掉。
 */
const CURRENT_MENU_KEY_SET = new Set(
  Object.values(ROUTE_MENU_KEY_MAP)
    .map((key) => String(key || "").trim())
    .filter(Boolean),
);

/** 只保留真正的历史别名，剔除与现行 key 冲突的伪兼容 key */
export function resolveLegacyMenuKeys(keys: readonly string[] = []): string[] {
  return keys
    .map((key) => String(key || "").trim())
    .filter((key) => key && !CURRENT_MENU_KEY_SET.has(key));
}
