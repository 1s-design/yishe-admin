<script lang="tsx">
import type { VNode } from "vue";
import { watch } from "vue";
import { Icon } from "@/components/Icon";
import { ElInput, ElTooltip } from "element-plus";
import { Search } from "@element-plus/icons-vue";
import { useDesign } from "@/hooks/web/useDesign";
import { usePermissionStore } from "@/store/modules/permission";
import { useAppStore } from "@/store/modules/app";
import { isUrl } from "@/utils/is";
import { pathResolve } from "@/utils/routerHelper";
import { Logo } from "@/layout/components/Logo";
import { usePsdSetRuntimeState } from "@/services/psdSetRuntimeState";
import { usePublishTaskRuntimeState } from "@/services/publishTaskRuntimeState";
import { isClientServiceRuntimeBusy } from "@/services/clientServiceRuntime";
import { aiConfigState, refreshAiConfigState } from "@/services/aiConfigState";
import {
  crawlerMaterialState,
  markCrawlerMaterialVisited,
  startCrawlerMaterialPolling,
  stopCrawlerMaterialPolling,
} from "@/services/crawlerMaterialState";
import { messagePushMenuState, refreshMessagePushMenuState } from "@/services/messagePushState";
import { getBrowserAutomationRuntimeHint } from "@/services/browserAutomationRuntime";
import {
  ensureServiceHealthInitialized,
  isServiceHealthKey,
  resolveServiceHealthMenuTooltip,
  resolveServiceHealthTone,
  serviceHealthStates,
} from "@/services/serviceHealthState";
import {
  ensureAiAssistantRuntimeInitialized,
  resolveAiAssistantRuntimeTone,
  resolveAiAssistantRuntimeTooltip,
  aiAssistantRuntimeState,
} from "@/services/aiAssistantRuntimeState";
import {
  agentRunState,
  ensureAgentRunStateInitialized,
  resolveAgentRunTooltip,
} from "@/services/agentRunState";
import {
  designToolRuntimeState,
  ensureDesignToolRuntimeInitialized,
  resolveDesignToolRuntimeTone,
  resolveDesignToolRuntimeTooltip,
} from "@/services/designToolRuntimeState";
import {
  browserPluginRuntimeState,
  ensureBrowserPluginRuntimeInitialized,
  resolveBrowserPluginRuntimeTone,
  resolveBrowserPluginRuntimeTooltip,
} from "@/services/browserPluginRuntimeState";
import {
  getClientServiceRuntime,
  type ClientPluginKey,
  useClientNodeStore,
} from "@/store/modules/clientNode";
import { getWorkflowMenuSummaryApi } from "@/api/workflow";
import { getDoudianRunnerStatus } from "@/api/external/toolkit";
import { useResourceLibraryMenuUpdate } from "@/hooks/web/useResourceLibraryMenuUpdate";

const { getPrefixCls } = useDesign();
const prefixCls = getPrefixCls("menu");

export default defineComponent({
  name: "Menu",
  setup() {
    const appStore = useAppStore();
    const permissionStore = usePermissionStore();
    const { push, currentRoute } = useRouter();
    const closeMobileMenu = inject<() => void>("closeMobileMenu", () => {});
    const logo = computed(() => appStore.logo);
    const mobile = computed(() => appStore.getMobile);
    const menuKeyword = ref("");
    const { t } = useI18n();

    const collapseMenu = () => {
      appStore.setCollapse(true);
    };

    /**
     * 侧边栏只渲染「有内容」的分组：
     * 子路由全都不可见（本身 hidden，或被权限过滤掉只剩详情页）时，
     * 这个父级就是一个点开也没有任何菜单项的空壳，直接不显示。
     */
    const hasVisibleChild = (route: AppRouteRecordRaw) => {
      const children = route.children ?? [];
      if (!children.length) {
        return true;
      }
      return children.some((child) => !child.meta?.hidden);
    };

    const routers = computed(() =>
      permissionStore.getRouters.filter(
        (route) => !route.meta?.hidden && hasVisibleChild(route),
      ),
    );
    const normalizeMenuText = (value: unknown) =>
      String(value ?? "")
        .trim()
        .toLowerCase();
    const menuSearchText = computed(() => normalizeMenuText(menuKeyword.value));
    const getRouteSearchText = (route: AppRouteRecordRaw, routePath: string) => {
      const rawTitle = (route.meta?.title as string) || '';
      const translatedTitle = t(rawTitle);
      return normalizeMenuText(
        [translatedTitle, rawTitle, route.name, route.path, routePath].filter(Boolean).join(" "),
      );
    };
    const filterMenuRoutes = (
      routeList: AppRouteRecordRaw[],
      keyword: string,
      parentPath = "/",
    ): AppRouteRecordRaw[] => {
      if (!keyword) {
        return routeList;
      }

      return routeList
        .map((route) => {
          const routePath = getRoutePath(route, parentPath);
          const children = getVisibleChildren(route);
          const matched = getRouteSearchText(route, routePath).includes(keyword);
          const filteredChildren = filterMenuRoutes(children, keyword, routePath);

          if (!matched && !filteredChildren.length) {
            return null;
          }

          return {
            ...route,
            children: matched ? children : filteredChildren,
          };
        })
        .filter(Boolean) as AppRouteRecordRaw[];
    };
    const visibleRouters = computed(() => filterMenuRoutes(routers.value, menuSearchText.value));
    const activeMenu = computed(
      () => (currentRoute.value.meta.activeMenu as string) || currentRoute.value.path,
    );
    const expandedMenus = ref<Record<string, boolean>>({});
    const {
      userAutoSchedulingEnabled,
      isAnyPsdSetProcessing,
      processingTooltipText,
      refresh: refreshPsdSetRuntime,
    } = usePsdSetRuntimeState();
    const {
      isAnyPublishTaskRunning,
      autoSchedulingEnabled: publishTaskAutoSchedulingEnabled,
      menuStatusTone: publishTaskMenuStatusTone,
      tooltipText: publishTaskTooltipText,
      refresh: refreshPublishTaskRuntime,
    } = usePublishTaskRuntimeState();
    const clientNodeStore = useClientNodeStore();
    clientNodeStore.ensureInitialized({ summary: true });

    // 资源广场"新"标签状态
    const {
      hasNewContentByRoute,
      getNewContentIntensityByRoute,
      markVisited: markResourceLibraryVisited,
    } = useResourceLibraryMenuUpdate();

    const renderResourceLibraryNewTag = (routePath: string) => {
      if (!hasNewContentByRoute(routePath)) return undefined;
      const intensity = getNewContentIntensityByRoute(routePath);
      // 颜色深度：越近越深。intensity 1 → 深红 #dc2626, intensity 0 → 浅红 #fca5a5
      const r = Math.round(220 + (252 - 220) * (1 - intensity));
      const g = Math.round(38 + (165 - 38) * (1 - intensity));
      const b = Math.round(38 + (165 - 38) * (1 - intensity));
      const bg = `rgb(${r}, ${g}, ${b})`;
      return (
        <span class={`${prefixCls}__new-tag`} style={{ background: bg }}>
          新
        </span>
      );
    };

    /**
     * 采集素材徽标：一眼看出「有没有新」和「有多少」。
     * - 今日有新增 → 显示 +N（颜色随数量加深）
     * - 仅有较早未读 → 显示「新」
     * - 否则不显示
     */
    const renderCrawlerMaterialBadge = (routePath: string) => {
      if (routePath !== "/resource/crawler-material") return undefined;
      if (!crawlerMaterialState.initialized) return undefined;

      const today = crawlerMaterialState.todayCount;
      const hasNew = crawlerMaterialState.hasNew;

      if (today <= 0 && !hasNew) return undefined;

      // 数量越多颜色越深：1 条 → 浅红，10 条以上 → 深红
      const magnitude = Math.min(1, Math.log10(today + 1) / 1.2);
      const intensity = today > 0 ? magnitude : Math.min(0.45, crawlerMaterialState.intensity);
      const r = Math.round(220 + (252 - 220) * (1 - intensity));
      const g = Math.round(38 + (165 - 38) * (1 - intensity));
      const b = Math.round(38 + (165 - 38) * (1 - intensity));
      const bg = `rgb(${r}, ${g}, ${b})`;

      const label = today > 0 ? `+${today > 999 ? "999+" : today}` : "新";
      const title =
        today > 0
          ? `今日新增 ${today} 条采集素材（近7天 ${crawlerMaterialState.d7Count} 条）`
          : "有未查看的采集素材";

      return (
        <span class={`${prefixCls}__new-tag`} style={{ background: bg }} title={title}>
          {label}
        </span>
      );
    };

    const runningWorkflowCount = ref(0);
    const scheduledWorkflowCount = ref(0);
    const nextScheduledRunTime = ref("");
    const workflowRuntimeLoading = ref(false);
    const workflowRuntimeLoaded = ref(false);
    let workflowRuntimeTimer: ReturnType<typeof setTimeout> | null = null;

    const WORKFLOW_RUNTIME_FAST_INTERVAL = 30_000;
    const WORKFLOW_RUNTIME_IDLE_INTERVAL = 60_000;

    const refreshWorkflowRuntime = async () => {
      if (workflowRuntimeLoading.value || document.hidden) return;
      workflowRuntimeLoading.value = true;
      try {
        // 菜单角标只取 3 个聚合字段（运行中数/定时数/下次运行时间），不再拉整页工作流列表。
        const response: any = await getWorkflowMenuSummaryApi();
        const summary = response?.data || response || {};
        runningWorkflowCount.value = Number(summary.runningCount || 0);
        scheduledWorkflowCount.value = Number(summary.scheduledCount || 0);
        nextScheduledRunTime.value = String(summary.nextScheduledRunTime || "");
        workflowRuntimeLoaded.value = true;
      } catch {
        // 菜单状态是辅助信息，查询失败不影响路由和工作流执行。
      } finally {
        workflowRuntimeLoading.value = false;
      }
    };

    const scheduleWorkflowRuntimeRefresh = (delay: number) => {
      if (workflowRuntimeTimer) clearTimeout(workflowRuntimeTimer);
      workflowRuntimeTimer = setTimeout(async () => {
        workflowRuntimeTimer = null;
        await refreshWorkflowRuntime();
        // 有任务在跑或停留在工作流页面时加快刷新，其余页面放慢以降低列表查询频率。
        const fast =
          runningWorkflowCount.value > 0 || currentRoute.value.path.startsWith("/workflow");
        scheduleWorkflowRuntimeRefresh(
          fast ? WORKFLOW_RUNTIME_FAST_INTERVAL : WORKFLOW_RUNTIME_IDLE_INTERVAL,
        );
      }, delay);
    };

    // 菜单角标需要在任意页面都能反映运行/定时状态，所以全局轮询；标签页隐藏时不发请求。
    scheduleWorkflowRuntimeRefresh(0);
    const handleWorkflowRuntimeVisibility = () => {
      if (!document.hidden) void refreshWorkflowRuntime();
    };
    document.addEventListener("visibilitychange", handleWorkflowRuntimeVisibility);
    // 进入工作流相关页面时立即刷新，避免角标滞后一轮。
    watch(
      () => currentRoute.value.path,
      (path) => {
        if (path.startsWith("/workflow")) void refreshWorkflowRuntime();
      },
      { immediate: true }
    );
    // 抖店后台任务运行态（支持商品关联及未来更多抖店任务）：切后台 0 请求，抖店页内复用实时事件免重复轮询
    const doudianRunningCount = ref(0);
    let doudianRuntimeLoading = false;
    let doudianRuntimeTimer: ReturnType<typeof setTimeout> | null = null;

    const refreshDoudianRuntime = async () => {
      if (doudianRuntimeLoading || document.hidden) return;
      // 已在抖店页时由 AutoRunBar 通过事件实时同步，避免重复轮询
      if (currentRoute.value.path.startsWith("/operation/toolkit/doudian")) return;
      const onlineClient = clientNodeStore.clients.find(
        (c) =>
          c.isOnline &&
          (getClientServiceRuntime(c, "browser-automation")?.available ||
            getClientServiceRuntime(c, "browser-automation")?.connected),
      );
      if (!onlineClient?.clientId) {
        doudianRunningCount.value = 0;
        return;
      }
      doudianRuntimeLoading = true;
      try {
        const res: any = await getDoudianRunnerStatus(onlineClient.clientId);
        const client = (res?.data || res)?.client || null;
        const activeList = Array.isArray(client?.activeRunners) ? client.activeRunners : [];
        const runnerCnt = activeList.filter((r: any) => !!r?.running).length;
        const extraTasks = Array.isArray(client?.runningTasks) ? client.runningTasks.length : 0;
        doudianRunningCount.value = Math.max(runnerCnt, client?.running ? 1 : 0) + extraTasks;
      } catch {
        // 菜单状态为辅助信息，失败静默忽略
      } finally {
        doudianRuntimeLoading = false;
      }
    };

    const scheduleDoudianRuntimeRefresh = (delay: number) => {
      if (doudianRuntimeTimer) clearTimeout(doudianRuntimeTimer);
      doudianRuntimeTimer = setTimeout(async () => {
        doudianRuntimeTimer = null;
        await refreshDoudianRuntime();
        scheduleDoudianRuntimeRefresh(doudianRunningCount.value > 0 ? 30_000 : 60_000);
      }, delay);
    };

    const handleDoudianRuntimeEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ runningCount?: number }>)?.detail;
      if (detail && typeof detail.runningCount === "number") {
        doudianRunningCount.value = Math.max(0, detail.runningCount);
      }
    };

    const handleDoudianVisibility = () => {
      if (!document.hidden) {
        void refreshDoudianRuntime();
      }
    };

    watch(
      () => clientNodeStore.clients.length,
      (len) => {
        if (len > 0 && doudianRunningCount.value === 0) {
          void refreshDoudianRuntime();
        }
      },
    );

    window.addEventListener("yishe:doudian-runtime", handleDoudianRuntimeEvent as EventListener);
    document.addEventListener("visibilitychange", handleDoudianVisibility);
    scheduleDoudianRuntimeRefresh(4_000);

    onBeforeUnmount(() => {
      if (workflowRuntimeTimer) {
        clearTimeout(workflowRuntimeTimer);
        workflowRuntimeTimer = null;
      }
      if (doudianRuntimeTimer) {
        clearTimeout(doudianRuntimeTimer);
        doudianRuntimeTimer = null;
      }
      window.removeEventListener("yishe:doudian-runtime", handleDoudianRuntimeEvent as EventListener);
      document.removeEventListener("visibilitychange", handleDoudianVisibility);
      document.removeEventListener("visibilitychange", handleWorkflowRuntimeVisibility);
    });

    const menuStatusRouteMap: Record<string, string> = {
      "/operation/toolkit": "browser-automation",
      "/external/toolkit": "browser-automation",
      "/external/browser-automation": "browser-automation",
      "/external/ps-automation": "ps-automation",
      "/external/google-art": "google-art",
      "/content/image-processing-record": "image-processing",
      "/content/video-record": "video-template",
      "/video/video-record": "video-template",
    };
    const busyIndicatorDisabledRoutes = new Set([
      "/operation/toolkit",
      "/external/toolkit",
      "/external/browser-automation",
    ]);

    const routeStatusMap = computed<Record<string, "available" | "offline">>(() => {
      const result: Record<string, "available" | "offline"> = {};
      Object.entries(menuStatusRouteMap).forEach(([routePath, pluginKey]) => {
        result[routePath] =
          clientNodeStore.pluginStatusMap[
            pluginKey as keyof typeof clientNodeStore.pluginStatusMap
          ] || "offline";
      });
      result["/publish-center/queue"] = publishTaskMenuStatusTone.value;
      return result;
    });

    const routeRunningMap = computed<Record<string, boolean>>(() => {
      const result: Record<string, boolean> = {};

      Object.entries(menuStatusRouteMap).forEach(([routePath, pluginKey]) => {
        if (busyIndicatorDisabledRoutes.has(routePath)) {
          result[routePath] = false;
          return;
        }
        result[routePath] = clientNodeStore.clients.some((client) => {
          if (!client.isOnline) return false;
          const serviceRuntime = getClientServiceRuntime(client, pluginKey as ClientPluginKey);
          return isClientServiceRuntimeBusy(serviceRuntime);
        });
      });
      result["/publish-center/queue"] = isAnyPublishTaskRunning.value;

      return result;
    });

    const renderMenuStatusHint = (dotNode: VNode, title: string) => {
      return (
        <ElTooltip
          content={title}
          placement="right"
          effect="light"
          showAfter={0}
          hideAfter={0}
          popperClass={`${prefixCls}__status-tooltip-popper`}
        >
          {{
            default: () => (
              <span class={`${prefixCls}__status-indicator`} aria-label={title}>
                {dotNode}
              </span>
            ),
          }}
        </ElTooltip>
      );
    };

    const renderRunningStatusDot = (title: string, variant?: "queue" | "psd" | "video") => {
      return renderMenuStatusHint(
        <span
          class={[
            `${prefixCls}__status-dot`,
            `${prefixCls}__status-dot--running`,
            variant ? `${prefixCls}__status-dot--running-${variant}` : undefined,
          ]}
        />,
        title,
      );
    };

    const renderAutoModeBadge = (
      title: string,
      options?: {
        enabled?: boolean;
        variant?: "queue" | "psd" | "message" | "ai";
        label?: string;
        showDot?: boolean;
        warning?: boolean;
      },
    ) => {
      return renderMenuStatusHint(
        <span
          class={[
            `${prefixCls}__auto-badge`,
            options?.enabled === false
              ? `${prefixCls}__auto-badge--muted`
              : `${prefixCls}__auto-badge--enabled`,
            options?.warning ? `${prefixCls}__auto-badge--warning` : undefined,
            options?.showDot ? `${prefixCls}__auto-badge--with-dot` : undefined,
            options?.variant ? `${prefixCls}__auto-badge--${options.variant}` : undefined,
          ]}
        >
          {options?.showDot ? <span class={`${prefixCls}__auto-badge-dot`} /> : undefined}
          <span class={`${prefixCls}__auto-badge-label`}>
            {options?.label || (options?.enabled === false ? t("layout.menu.manual") : t("layout.menu.auto"))}
          </span>
        </span>,
        title,
      );
    };

    const resolveBrowserAutomationStatusTitle = (
      status: "available" | "offline",
      running: boolean,
      routePath: string,
    ) => {
      if (running) {
        return routePath === "/operation/toolkit" || routePath === "/external/toolkit"
          ? t("layout.menu.toolTaskRunning")
          : t("layout.menu.taskRunning");
      }

      if (status === "available") {
        return routePath === "/operation/toolkit" || routePath === "/external/toolkit"
          ? t("layout.menu.toolkitAvailable")
          : t("layout.menu.browserAutomationAvailable");
      }

      if (status === "offline") {
        return routePath === "/operation/toolkit" || routePath === "/external/toolkit"
          ? t("layout.menu.toolkitUnavailable")
          : t("layout.menu.browserAutomationUnavailable");
      }

      const browserRuntimes = clientNodeStore.clients
        .filter((client) => client.isOnline)
        .map((client) => getClientServiceRuntime(client, "browser-automation"))
        .filter(Boolean);

      const runtimePriority = (runtime: Record<string, any>) => {
        if (runtime.lastError || runtime.status === "error" || runtime.state === "error") {
          return 4;
        }
        if (runtime.details?.hasInstance) {
          return 3;
        }
        if (runtime.connected) {
          return 2;
        }
        return 1;
      };

      const targetRuntime = browserRuntimes
        .slice()
        .sort((left, right) => runtimePriority(right) - runtimePriority(left))[0];

      if (!targetRuntime) {
        return t("layout.menu.clientConnectedButServiceNotStarted");
      }

      const hint = getBrowserAutomationRuntimeHint(targetRuntime);
      if (hint === t("layout.menu.automationServiceNotStarted")) {
        return t("layout.menu.clientConnectedButServiceNotStarted");
      }
      if (hint === t("layout.menu.automationServiceError")) {
        return t("layout.menu.clientConnectedButServiceError");
      }

      return hint;
    };

    const renderStatusDot = (routePath: string) => {
      const rawStatus = routeStatusMap.value[routePath];
      const status = rawStatus;
      if (!status) {
        return undefined;
      }
      const supportsRunningIndicator =
        routePath !== "/external/ps-automation" && !busyIndicatorDisabledRoutes.has(routePath);
      const running = supportsRunningIndicator ? routeRunningMap.value[routePath] : false;

      const titleMap: Record<string, Record<"available" | "offline", string>> = {
        "/operation/toolkit": {
          available: t("layout.menu.toolkitAvailable"),
          offline: t("layout.menu.toolkitUnavailable"),
        },
        "/external/toolkit": {
          available: t("layout.menu.toolkitAvailable"),
          offline: t("layout.menu.toolkitUnavailable"),
        },
        "/external/browser-automation": {
          available: t("layout.menu.browserAutomationAvailable"),
          offline: t("layout.menu.browserAutomationUnavailable"),
        },
        "/external/ps-automation": {
          available: t("layout.menu.psAutomationAvailable"),
          offline: t("layout.menu.psAutomationUnavailable"),
        },
        "/external/google-art": {
          available: t("layout.menu.googleArtAvailable"),
          offline: t("layout.menu.googleArtUnavailable"),
        },
        "/content/image-processing-record": {
          available: t("layout.menu.imageProcessingAvailable"),
          offline: t("layout.menu.imageProcessingUnavailable"),
        },
        "/content/video-record": {
          available: t("layout.menu.videoTemplateAvailable"),
          offline: t("layout.menu.videoTemplateUnavailable"),
        },
        "/video/video-record": {
          available: t("layout.menu.videoTemplateAvailable"),
          offline: t("layout.menu.videoTemplateUnavailable"),
        },
        "/publish-center/queue": {
          available: t("layout.menu.publishTaskAvailable"),
          offline: t("layout.menu.publishTaskUnavailable"),
        },
      };

      const title =
        routePath === "/publish-center/queue"
          ? publishTaskTooltipText.value
          : routePath === "/external/browser-automation" ||
              routePath === "/operation/toolkit" ||
              routePath === "/external/toolkit"
            ? resolveBrowserAutomationStatusTitle(status, running, routePath)
            : routePath === "/content/image-processing-record" && running
              ? t("layout.menu.imageTaskRunning")
              : running
                ? t("layout.menu.taskRunning")
                : titleMap[routePath]?.[status];

      if (running) {
        return renderRunningStatusDot(
          title || t("layout.menu.taskRunning"),
          routePath === "/publish-center/queue"
            ? "queue"
            : isVideoTemplateRoute(routePath)
              ? "video"
              : undefined,
        );
      }

      return renderMenuStatusHint(
        <span class={[`${prefixCls}__status-dot`, `${prefixCls}__status-dot--${status}`]} />,
        title || t("layout.menu.currentlyUnavailable"),
      );
    };

    const renderServiceHealthDot = (route: AppRouteRecordRaw, routePath: string) => {
      if (menuStatusRouteMap[routePath]) {
        return undefined;
      }

      const statusKey = route.meta?.serviceStatusKey;
      if (!isServiceHealthKey(statusKey)) {
        return undefined;
      }

      if (!!routeRunningMap.value[routePath]) {
        return renderRunningStatusDot(t("layout.menu.videoTaskRunning"));
      }

      ensureServiceHealthInitialized(statusKey);
      const snapshot = serviceHealthStates[statusKey];
      const tone = resolveServiceHealthTone(snapshot);
      const title = resolveServiceHealthMenuTooltip(snapshot);

      return renderMenuStatusHint(
        <span class={[`${prefixCls}__status-dot`, `${prefixCls}__status-dot--${tone}`]} />,
        title,
      );
    };

    const isPsdSetRoute = (routePath: string) => routePath === "/publish-center/psd-set";
    const isQueueRoute = (routePath: string) => routePath === "/publish-center/queue";
    const isImageProcessingRoute = (routePath: string) =>
      routePath === "/content/image-processing-record";
    const isVideoTemplateRoute = (routePath: string) =>
      routePath === "/video/video-record" || routePath === "/content/video-record";

    const renderPsdSetAutoDot = (routePath: string) => {
      if (!isPsdSetRoute(routePath)) {
        return undefined;
      }

      if (isAnyPsdSetProcessing.value) {
        return renderRunningStatusDot(processingTooltipText.value, "psd");
      }

      return renderAutoModeBadge(
        userAutoSchedulingEnabled.value ? t("layout.menu.autoProcessingEnabled") : t("layout.menu.autoProcessingDisabled"),
        {
          enabled: userAutoSchedulingEnabled.value,
          variant: "psd",
          showDot: true,
        },
      );
    };

    const renderPublishTaskAutoBadge = (routePath: string) => {
      if (!isQueueRoute(routePath)) {
        return undefined;
      }

      if (routeRunningMap.value[routePath]) {
        return renderRunningStatusDot(publishTaskTooltipText.value, "queue");
      }

      if (!publishTaskAutoSchedulingEnabled.value) {
        return renderAutoModeBadge(
          publishTaskTooltipText.value || t("layout.menu.manual"),
          {
            enabled: false,
            variant: "queue",
            showDot: true,
          },
        );
      }

      const isOffline = publishTaskMenuStatusTone.value === "offline";
      return renderAutoModeBadge(
        isOffline
          ? t("layout.menu.autoExecuteEnabledButTaskUnavailable")
          : t("layout.menu.autoExecuteEnabled"),
        {
          enabled: true,
          variant: "queue",
          showDot: true,
          warning: isOffline,
        },
      );
    };

    const renderAiConfigBadge = (routePath: string) => {
      if (
        routePath !== "/system/ai-api-key" ||
        !aiConfigState.initialized ||
        aiConfigState.loading ||
        aiConfigState.totalFeatureCount <= 0
      ) {
        return undefined;
      }

      const label = `${aiConfigState.boundFeatureCount}/${aiConfigState.totalFeatureCount}`;
      const title = aiConfigState.missing
        ? t("layout.menu.aiConfigIncomplete", { reason: aiConfigState.reason, label })
        : t("layout.menu.aiConfigComplete", { label });

      return renderAutoModeBadge(title, {
        enabled: !aiConfigState.missing,
        variant: "ai",
        label,
      });
    };

    const renderMessagePushBadge = (routePath: string) => {
      if (routePath !== "/system/message-push" || !messagePushMenuState.initialized) {
        return undefined;
      }

      const enabledCount = messagePushMenuState.enabledSceneCount;
      const configuredCount = messagePushMenuState.configuredSceneCount;

      if (enabledCount === 0) {
        return renderAutoModeBadge(t("layout.menu.notificationDisabled"), {
          enabled: false,
          variant: "message",
          label: t("layout.menu.off"),
        });
      }

      const label = `${configuredCount}/${enabledCount}`;
      const tip = t("layout.menu.notificationEnabledTip", { enabledCount, configuredCount });

      return renderAutoModeBadge(tip, {
        enabled: true,
        variant: "message",
        label,
      });
    };

    const formatWorkflowNextRun = (iso: string) => {
      if (!iso) return "";
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return "";
      return date.toLocaleString("zh-CN", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    };

    const resolveWorkflowRuntimeTitle = () => {
      const parts: string[] = [];
      if (runningWorkflowCount.value > 0) {
        parts.push(`当前有 ${runningWorkflowCount.value} 个工作流正在运行`);
      }
      if (scheduledWorkflowCount.value > 0) {
        const next = formatWorkflowNextRun(nextScheduledRunTime.value);
        parts.push(
          `${scheduledWorkflowCount.value} 个定时工作流已启用${next ? `，下次 ${next}` : ""}`,
        );
      }
      return parts.join("；");
    };

    const renderWorkflowRuntimeBadge = (
      routePath: string,
      options?: { groupCollapsed?: boolean },
    ) => {
      const isGroup = routePath === "/workflow";
      const isEntry = routePath === "/workflow/index";
      if (!isGroup && !isEntry) return undefined;
      // 分组展开时子菜单已经带角标，标题行不再重复占位。
      if (isGroup && !options?.groupCollapsed) return undefined;
      if (workflowRuntimeLoading.value && !workflowRuntimeLoaded.value) {
        return renderMenuStatusHint(
          <span class={`${prefixCls}__status-loader`} />,
          "正在获取工作流运行状态",
        );
      }
      if (runningWorkflowCount.value > 0) {
        return renderMenuStatusHint(
          <span class={`${prefixCls}__workflow-running-badge`}>
            <span class={`${prefixCls}__workflow-running-loader`}>
              {runningWorkflowCount.value}
            </span>
          </span>,
          resolveWorkflowRuntimeTitle(),
        );
      }
      if (scheduledWorkflowCount.value > 0) {
        return renderMenuStatusHint(
          <span class={`${prefixCls}__workflow-scheduled-badge`}>
            <Icon icon="ep:timer" size={10} />
            {scheduledWorkflowCount.value}
          </span>,
          resolveWorkflowRuntimeTitle(),
        );
      }
      return undefined;
    };

    const renderDoudianRuntimeBadge = (
      routePath: string,
      options?: { groupCollapsed?: boolean },
    ) => {
      const isEntry = routePath === "/operation/toolkit/doudian";
      const isGroup = routePath === "/operation/toolkit" || routePath === "/operation";
      if (!isEntry && !isGroup) return undefined;
      // 分组展开时由「抖店」子菜单直接展示，不重复占位
      if (isGroup && !options?.groupCollapsed) return undefined;
      if (doudianRunningCount.value <= 0) return undefined;
      return renderMenuStatusHint(
        <span class={`${prefixCls}__workflow-running-badge`}>
          <span class={`${prefixCls}__workflow-running-loader`}>
            {doudianRunningCount.value}
          </span>
        </span>,
        `抖店当前有 ${doudianRunningCount.value} 个后台任务正在运行`,
      );
    };

    const renderAiAssistantRuntimeBadge = (routePath: string) => {
      if (routePath !== "/ai/assistant") {
        return undefined;
      }

      const tone = resolveAiAssistantRuntimeTone();
      const title = resolveAiAssistantRuntimeTooltip();
      const runningCount = aiAssistantRuntimeState.runningCount;

      if (tone === "running" && runningCount > 0) {
        // 显示运行中的 Agent 数量 - 使用与状态点相同大小的圆点
        return renderMenuStatusHint(
          <span class={`${prefixCls}__status-count`} />,
          t("layout.menu.agentRunningCount", { runningCount }),
        );
      }

      if (tone === "checking") {
        return renderMenuStatusHint(<span class={`${prefixCls}__status-loader`} />, title);
      }

      return renderMenuStatusHint(
        <span
          class={[
            `${prefixCls}__status-dot`,
            tone === "available"
              ? `${prefixCls}__status-dot--available`
              : `${prefixCls}__status-dot--offline`,
          ]}
        />,
        title,
      );
    };

    /** 智能体菜单：运行数量角标 + hover 详情（显示工作中的智能体个数） */
    const renderAgentRunBadge = (routePath: string) => {
      if (routePath !== "/ai/agent") {
        return undefined;
      }
      // 注意：这里是渲染函数，每次重渲染都会执行，绝不能发请求。
      // 只做一次初始化（内部有幂等守卫），数据刷新交给 services/agentRunState 的单一定时器。
      ensureAgentRunStateInitialized();
      // 工作中智能体数：按任务归属智能体去重（同一智能体并发多任务不重复计数）
      const busyAgentNames = new Set(
        (agentRunState.tasks || []).map((t) => t.agentName).filter(Boolean),
      );
      const busyCount = busyAgentNames.size || (agentRunState.running > 0 ? 1 : 0);
      const n = Math.max(busyCount, agentRunState.dutyOn);
      const active = n > 0;
      const label = n > 99 ? "99+" : String(n);

      const activeTasks = agentRunState.running + agentRunState.waiting;
      const tooltip =
        n > 0 && activeTasks > n
          ? `智能体状态：${n} 个智能体工作中（共 ${activeTasks} 个任务执行中）\n` +
            (agentRunState.tasks || [])
              .slice(0, 5)
              .map((t) => `• ${t.agentName}（${t.statusLabel}）${t.title ? " · " + t.title : ""}`)
              .join("\n")
          : resolveAgentRunTooltip();

      return renderMenuStatusHint(
        <span
          class={[
            `${prefixCls}__agent-run-badge`,
            active ? `${prefixCls}__agent-run-badge--active` : undefined,
          ]}
        >
          {label}
        </span>,
        tooltip,
      );
    };

    const renderDesignToolRuntimeBadge = (routePath: string) => {
      if (routePath !== "/design-tool/design-tool") {
        return undefined;
      }

      ensureDesignToolRuntimeInitialized();
      const tone = resolveDesignToolRuntimeTone();
      const title = resolveDesignToolRuntimeTooltip();

      if (tone === "checking") {
        return renderMenuStatusHint(<span class={`${prefixCls}__status-loader`} />, title);
      }

      return renderMenuStatusHint(
        <span
          class={[
            `${prefixCls}__design-tool-badge`,
            `${prefixCls}__design-tool-badge--${tone}`,
          ]}
        >
          <span class={`${prefixCls}__design-tool-badge-dot`} />
          <span>{designToolRuntimeState.onlineCount}</span>
        </span>,
        title,
      );
    };

    const renderBrowserPluginRuntimeBadge = (routePath: string) => {
      if (routePath !== "/external/browser-plugin") {
        return undefined;
      }

      ensureBrowserPluginRuntimeInitialized();
      const tone = resolveBrowserPluginRuntimeTone();
      const title = resolveBrowserPluginRuntimeTooltip();

      if (tone === "checking") {
        return renderMenuStatusHint(<span class={`${prefixCls}__status-loader`} />, title);
      }

      return renderMenuStatusHint(
        <span
          class={[
            `${prefixCls}__design-tool-badge`,
            `${prefixCls}__design-tool-badge--${tone}`,
          ]}
        >
          <span class={`${prefixCls}__design-tool-badge-dot`} />
          <span>{browserPluginRuntimeState.onlineCount}</span>
        </span>,
        title,
      );
    };

    const isMenuLinkRunning = (routePath: string) => {
      if (isPsdSetRoute(routePath)) {
        return isAnyPsdSetProcessing.value;
      }
      if (isQueueRoute(routePath)) {
        return !!routeRunningMap.value[routePath];
      }
      if (isVideoTemplateRoute(routePath)) {
        return !!routeRunningMap.value[routePath];
      }
      if (isImageProcessingRoute(routePath)) {
        return !!routeRunningMap.value[routePath];
      }
      if (routePath === "/design-tool/design-tool") {
        return designToolRuntimeState.runningCount > 0;
      }
      if (routePath === "/ai/agent") {
        return agentRunState.running > 0;
      }
      return false;
    };

    const getRoutePath = (route: AppRouteRecordRaw, parentPath = "/") => {
      return isUrl(route.path) ? route.path : pathResolve(parentPath, route.path);
    };

    const getVisibleChildren = (route: AppRouteRecordRaw) => {
      return (route.children ?? []).filter((child) => !child.meta?.hidden);
    };

    const hasRoutePath = (
      routeList: AppRouteRecordRaw[],
      targetPath: string,
      parentPath = "/",
    ): boolean => {
      return routeList.some((route) => {
        const fullPath = getRoutePath(route, parentPath);
        if (fullPath === targetPath) {
          return true;
        }
        const children = getVisibleChildren(route);
        if (!children.length) {
          return false;
        }
        return hasRoutePath(children, targetPath, fullPath);
      });
    };

    const shouldTrackAiConfig = computed(() => hasRoutePath(routers.value, "/system/ai-api-key"));
    const shouldTrackAiAssistant = computed(() => hasRoutePath(routers.value, "/ai/assistant"));
    const shouldTrackDesignTool = computed(() =>
      hasRoutePath(routers.value, "/design-tool/design-tool"),
    );
    const shouldTrackMessagePush = computed(() =>
      hasRoutePath(routers.value, "/system/message-push"),
    );
    const shouldTrackCrawlerMaterial = computed(() =>
      hasRoutePath(routers.value, "/resource/crawler-material"),
    );

    const hasActiveChild = (route: AppRouteRecordRaw) => {
      const routePath = getRoutePath(route);
      return getVisibleChildren(route).some(
        (child) => getRoutePath(child, routePath) === activeMenu.value,
      );
    };

    const isRouteActive = (route: AppRouteRecordRaw) => {
      return getRoutePath(route) === activeMenu.value || hasActiveChild(route);
    };

    const selectMenu = async (path: string) => {
      if (isUrl(path)) {
        window.open(path);
        closeMobileMenu();
        return;
      }
      // 标记资源广场页面为已访问（消除"新"标签）
      markResourceLibraryVisited(path);
      // 进入采集素材页同样消除「新」提示
      if (path === "/resource/crawler-material") {
        markCrawlerMaterialVisited();
      }
      await push(path);
      closeMobileMenu();
    };

    const toggleSection = (routePath: string) => {
      expandedMenus.value = {
        ...expandedMenus.value,
        [routePath]: !expandedMenus.value[routePath],
      };
    };

    watch(
      routers,
      (value) => {
        const nextExpanded: Record<string, boolean> = {};
        value.forEach((route) => {
          const routePath = getRoutePath(route);
          nextExpanded[routePath] =
            !!menuSearchText.value ||
            (expandedMenus.value[routePath] ?? getVisibleChildren(route).length > 0);
        });
        expandedMenus.value = nextExpanded;
      },
      { immediate: true, deep: true },
    );

    watch(
      [visibleRouters, menuSearchText],
      ([value, keyword]) => {
        if (!keyword) {
          return;
        }
        const nextExpanded = { ...expandedMenus.value };
        value.forEach((route) => {
          const routePath = getRoutePath(route);
          if (getVisibleChildren(route).length) {
            nextExpanded[routePath] = true;
          }
        });
        expandedMenus.value = nextExpanded;
      },
      { immediate: true },
    );

    watch(
      shouldTrackAiAssistant,
      (enabled) => {
        if (enabled) {
          ensureAiAssistantRuntimeInitialized();
        }
      },
      { immediate: true },
    );

    watch(
      shouldTrackDesignTool,
      (enabled) => {
        if (enabled) {
          ensureDesignToolRuntimeInitialized();
        }
      },
      { immediate: true },
    );

    watch(
      shouldTrackAiConfig,
      (enabled) => {
        if (enabled) {
          void refreshAiConfigState();
        }
      },
      { immediate: true },
    );

    // 只在菜单里能看到采集素材时才轮询，避免无谓请求
    watch(
      shouldTrackCrawlerMaterial,
      (enabled) => {
        if (enabled) {
          startCrawlerMaterialPolling();
        } else {
          stopCrawlerMaterialPolling();
        }
      },
      { immediate: true },
    );

    watch(
      shouldTrackMessagePush,
      (enabled) => {
        if (enabled) {
          void refreshMessagePushMenuState();
        }
      },
      { immediate: true },
    );

    onMounted(() => {
      ensureAiAssistantRuntimeInitialized();
      void refreshPsdSetRuntime();
      void refreshPublishTaskRuntime();
    });

    return () => (
      <nav id={prefixCls} class={`${prefixCls} h-full`}>
        <div class={`${prefixCls}__panel`}>
          {logo.value ? (
            <div class={`${prefixCls}__logo`}>
              <Logo class={`${prefixCls}__logo-inner`} />
            </div>
          ) : undefined}

          <div class={`${prefixCls}__search`}>
            <ElInput
              class={`${prefixCls}__search-input`}
              v-model={menuKeyword.value}
              size="small"
              clearable
              placeholder={t("layout.menu.searchMenu")}
              prefixIcon={Search}
            />
            {!mobile.value ? (
              <ElTooltip content={t("layout.menu.collapseMenu")} placement="right" effect="light" showAfter={300}>
                <button
                  type="button"
                  class={`${prefixCls}__collapse-button`}
                  aria-label={t("layout.menu.collapseMenu")}
                  onClick={collapseMenu}
                >
                  <Icon icon="ep:fold" />
                </button>
              </ElTooltip>
            ) : undefined}
          </div>

          {visibleRouters.value.length ? (
            visibleRouters.value.map((route) => {
              const routePath = getRoutePath(route);
              const children = getVisibleChildren(route);
              const sectionActive = isRouteActive(route);
              const expanded = menuSearchText.value ? true : expandedMenus.value[routePath];

              if (!children.length) {
                return (
                  <button
                    type="button"
                    key={routePath}
                    class={[
                      `${prefixCls}__section`,
                      `${prefixCls}__section--leaf`,
                      { [`${prefixCls}__section--active`]: sectionActive },
                    ]}
                    onClick={() => selectMenu(routePath)}
                  >
                    <div class={`${prefixCls}__section-head`}>
                      <div class={`${prefixCls}__section-label`}>
                        {route.meta?.icon ? (
                          <Icon class={`${prefixCls}__section-icon`} icon={route.meta.icon} size={11} />
                        ) : undefined}
                        <span class={`${prefixCls}__section-title`}>{t(route.meta?.title as string)}</span>
                      </div>
                      {renderWorkflowRuntimeBadge(routePath) ||
                        renderMessagePushBadge(routePath) ||
                        renderServiceHealthDot(route, routePath)}
                    </div>
                  </button>
                );
              }

              return (
                <section
                  key={routePath}
                  class={[
                    `${prefixCls}__section`,
                    { [`${prefixCls}__section--active`]: sectionActive },
                  ]}
                >
                  <button
                    type="button"
                    class={`${prefixCls}__section-head`}
                    onClick={() => toggleSection(routePath)}
                  >
                    <div class={`${prefixCls}__section-label`}>
                      {route.meta?.icon ? (
                        <Icon class={`${prefixCls}__section-icon`} icon={route.meta.icon} size={11} />
                      ) : undefined}
                      <span class={`${prefixCls}__section-title`}>{t(route.meta?.title as string)}</span>
                    </div>
                    {renderWorkflowRuntimeBadge(routePath, { groupCollapsed: !expanded }) ||
                      renderDoudianRuntimeBadge(routePath, { groupCollapsed: !expanded })}
                    <Icon
                      class={`${prefixCls}__section-arrow`}
                      icon={expanded ? "ep:arrow-up" : "ep:arrow-down"}
                    />
                  </button>

                  {expanded ? (
                    <div class={`${prefixCls}__links`}>
                      {children.map((child) => {
                        const childPath = getRoutePath(child, routePath);
                        return (
                          <button
                            type="button"
                            key={childPath}
                            title={t(String(child.meta?.title ?? ""))}
                            class={[
                              `${prefixCls}__link`,
                              {
                                [`${prefixCls}__link--active`]: childPath === activeMenu.value,
                                [`${prefixCls}__link--warning`]:
                                  childPath === "/system/ai-api-key" &&
                                  aiConfigState.initialized &&
                                  !aiConfigState.loading &&
                                  aiConfigState.missing,
                                [`${prefixCls}__link--running`]: isMenuLinkRunning(childPath),
                                [`${prefixCls}__link--running-psd`]:
                                  isPsdSetRoute(childPath) && isAnyPsdSetProcessing.value,
                                [`${prefixCls}__link--running-queue`]:
                                  isQueueRoute(childPath) && !!routeRunningMap.value[childPath],
                                [`${prefixCls}__link--running-video`]:
                                  isVideoTemplateRoute(childPath) && !!routeRunningMap.value[childPath],
                              },
                            ]}
                            onClick={() => selectMenu(childPath)}
                          >
                            <span class={`${prefixCls}__link-text`}>{t(child.meta?.title as string)}</span>
                            {renderResourceLibraryNewTag(childPath) ||
                              renderCrawlerMaterialBadge(childPath) ||
                              renderAgentRunBadge(childPath) ||
                              renderWorkflowRuntimeBadge(childPath) ||
                              renderDoudianRuntimeBadge(childPath) ||
                              renderDesignToolRuntimeBadge(childPath) ||
                              renderBrowserPluginRuntimeBadge(childPath) ||
                              renderAiAssistantRuntimeBadge(childPath) ||
                              renderAiConfigBadge(childPath) ||
                              renderMessagePushBadge(childPath) ||
                              renderPsdSetAutoDot(childPath) ||
                              renderPublishTaskAutoBadge(childPath) ||
                              renderServiceHealthDot(child, childPath) ||
                              renderStatusDot(childPath)}
                          </button>
                        );
                      })}
                    </div>
                  ) : undefined}
                </section>
              );
            })
          ) : (
            <div class={`${prefixCls}__empty`}>{t("layout.menu.noMatchingMenu")}</div>
          )}
        </div>
      </nav>
    );
  },
});
</script>

<style lang="scss" scoped>
$prefix-cls: #{$namespace}-menu;

@keyframes menu-status-loader-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes design-tool-runtime-pulse {
  0%,
  100% {
    opacity: 0.65;
    transform: scale(0.9);
    box-shadow: 0 0 0 0 rgb(245 158 11 / 0%);
  }

  50% {
    opacity: 1;
    transform: scale(1.25);
    box-shadow: 0 0 0 3px rgb(245 158 11 / 16%);
  }
}

@keyframes status-dot-breathe-available {
  0%,
  100% {
    transform: scale(0.96);
    box-shadow:
      0 0 0 1px rgb(52 211 153 / 20%),
      0 0 8px rgb(52 211 153 / 28%),
      0 0 14px rgb(52 211 153 / 12%);
  }

  50% {
    transform: scale(1.08);
    box-shadow:
      0 0 0 1px rgb(52 211 153 / 28%),
      0 0 14px rgb(52 211 153 / 48%),
      0 0 26px rgb(52 211 153 / 24%);
  }
}

@keyframes status-dot-wave-available {
  0% {
    opacity: 0.42;
    transform: scale(1);
  }

  70%,
  100% {
    opacity: 0;
    transform: scale(2.8);
  }
}

@keyframes status-dot-breathe-offline {
  0%,
  100% {
    transform: scale(1);
    box-shadow:
      0 0 0 1px rgb(148 163 184 / 10%),
      0 0 6px rgb(148 163 184 / 10%);
  }

  50% {
    transform: scale(1.03);
    box-shadow:
      0 0 0 1px rgb(148 163 184 / 14%),
      0 0 10px rgb(148 163 184 / 16%);
  }
}

@keyframes status-ring-spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@keyframes status-dot-running-core {
  0%,
  100% {
    transform: scale(0.98);
    box-shadow:
      inset 0 0 0 1px rgb(245 158 11 / 20%),
      0 0 8px rgb(245 158 11 / 16%);
  }

  50% {
    transform: scale(1.04);
    box-shadow:
      inset 0 0 0 1px rgb(245 158 11 / 28%),
      0 0 12px rgb(245 158 11 / 28%);
  }
}

@keyframes status-dot-running-pulse {
  0%,
  100% {
    opacity: 0.88;
    transform: scale(0.92);
  }

  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@media (width >= 768px) and (width <= 1180px) {
  .#{$prefix-cls}__panel {
    gap: 4px;
    padding: 0 10px 22px;
  }

  .#{$prefix-cls}__logo {
    padding: 10px 0 12px;
  }

  .#{$prefix-cls}__search {
    top: 54px;
    padding-bottom: 7px;
  }

  .#{$prefix-cls}__section {
    padding: 7px 0 9px;
  }

  .#{$prefix-cls}__section-head {
    min-height: 42px;
    padding: 8px 10px;
    border-radius: 12px;
  }

  .#{$prefix-cls}__links {
    gap: 6px 8px;
    padding: 9px 2px 0 28px;
  }

  .#{$prefix-cls}__link {
    min-height: 34px;
    padding: 6px 10px;
    border-radius: 10px;
  }

  .#{$prefix-cls}__link-text {
    font-size: 11px;
  }

  .#{$prefix-cls}__status-dot,
  .#{$prefix-cls}__auto-badge {
    transform: scale(1.08);
  }
}

@media (width <= 767px) {
  .#{$prefix-cls}__panel {
    gap: 4px;
    padding: 0 8px 18px;
  }

  .#{$prefix-cls}__logo {
    padding: 8px 0 10px;
    margin-bottom: 2px;
  }

  .#{$prefix-cls}__search {
    top: 50px;
    padding: 5px 0 7px;
  }

  .#{$prefix-cls}__section {
    padding: 5px 0 7px;
  }

  .#{$prefix-cls}__section-head {
    padding: 7px 8px;
    border-radius: 10px;
  }

  .#{$prefix-cls}__section-title {
    font-size: 11px;
  }

  .#{$prefix-cls}__links {
    gap: 5px;
    padding: 8px 2px 0 20px;
  }

  .#{$prefix-cls}__link {
    min-height: 30px;
    padding: 5px 8px;
    border-radius: 7px;
  }

  .#{$prefix-cls}__link-text {
    font-size: 11px;
  }
}

.#{$prefix-cls} {
  height: 100%;
  overflow: hidden scroll;
  background: var(--left-menu-bg-color, #000000);
  border-right: 1px solid var(--left-menu-border-color, rgba(255, 255, 255, 0.13));
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  scrollbar-color: var(--app-scrollbar-thumb-color) transparent;

  @keyframes status-count-breathe {
    0%,
    100% {
      opacity: 0.85;
      transform: scale(1);
    }

    50% {
      opacity: 1;
      transform: scale(1.05);
    }
  }

  @keyframes status-count-ring {
    0%,
    100% {
      opacity: 0.3;
      transform: scale(1);
    }

    50% {
      opacity: 0.6;
      transform: scale(1.15);
    }
  }

  @media (width >= 768px) and (width <= 1180px),
    (width >= 1181px) and (width <= 1366px) and (any-pointer: coarse) {
    &__panel {
      gap: 1px;
    }

    &__section-title {
      font-weight: 500;
      line-height: 1.05;
    }

    &__links {
      grid-template-columns: 1fr;
      padding-left: var(--left-menu-links-padding-left);
    }

    &__link-text {
      line-height: 1.05;
    }
  }

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--app-scrollbar-thumb-color);
    border-radius: 999px;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--app-scrollbar-thumb-hover-color);
  }

  &__panel {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 100%;
    padding: 0 var(--left-menu-panel-padding-x) var(--left-menu-panel-padding-bottom);
  }

  &__logo {
    position: sticky;
    top: 0;
    z-index: 2;
    padding: var(--left-menu-logo-padding-top) 0 var(--left-menu-logo-padding-bottom);
    margin-bottom: var(--left-menu-logo-margin-bottom);
    background: var(--left-menu-bg-color, #000000);
    border-bottom: 1px solid var(--left-menu-divider-color);
  }

  &__logo-inner {
    width: 100%;
    border: 0 !important;
  }

  &__search {
    position: sticky;
    top: var(--left-menu-search-sticky-top, 64px);
    z-index: 2;
    display: flex;
    padding: 6px 0 8px;
    background: var(--left-menu-bg-color, #000000);
    border-bottom: 1px solid var(--left-menu-divider-color);
    align-items: center;
    gap: 4px;
  }

  &__search-input {
    min-width: 0;
    flex: 1;
  }

  &__search-input :deep(.el-input__wrapper) {
    min-height: 30px;
    background: transparent;
    border-radius: 0;
    box-shadow: inset 0 -1px 0 transparent;
    transition: box-shadow 0.16s ease;
    padding-inline: 4px;
  }

  &__search-input :deep(.el-input__wrapper:hover) {
    box-shadow: inset 0 -1px 0 var(--left-menu-divider-color);
  }

  &__search-input :deep(.el-input__wrapper.is-focus) {
    box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--el-color-primary) 68%, transparent);
  }

  &__search-input :deep(.el-input__inner) {
    font-size: 12px;
    color: var(--left-menu-title-color);
  }

  &__search-input :deep(.el-input__inner::placeholder) {
    color: color-mix(in srgb, var(--left-menu-title-color) 44%, transparent);
  }

  &__search-input :deep(.el-input__prefix),
  &__search-input :deep(.el-input__clear) {
    color: color-mix(in srgb, var(--left-menu-title-color) 58%, transparent);
  }

  &__collapse-button {
    display: inline-flex;
    width: 28px;
    height: 28px;
    padding: 0;
    color: color-mix(in srgb, var(--left-menu-title-color) 62%, transparent);
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 6px;
    transition:
      color 0.16s ease,
      background-color 0.16s ease;
    flex: 0 0 28px;
    align-items: center;
    justify-content: center;
  }

  &__collapse-button:hover,
  &__collapse-button:focus-visible {
    color: var(--left-menu-text-active-color) !important;
    background: var(--left-menu-hover-color);
    outline: none;
  }

  &__empty {
    padding: 22px 8px;
    font-size: 12px;
    color: rgb(203 213 225 / 56%);
    text-align: center;
  }

  &__section {
    width: 100%;
    padding: var(--left-menu-section-padding-top) 0 var(--left-menu-section-padding-bottom);
    border-bottom: 1px solid var(--left-menu-divider-color);
  }

  &__section--leaf {
    display: block;
    padding-bottom: 3px;
    background: transparent;
    border: none;
    outline: none;
    box-shadow: none;
    appearance: none;
    appearance: none;
  }

  &__section-head {
    display: flex;
    width: 100%;
    padding: var(--left-menu-section-head-padding-y) var(--left-menu-section-head-padding-x);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: none;
    border-radius: var(--left-menu-section-radius);
    outline: none;
    box-shadow: none;
    transition:
      background-color var(--transition-time-02),
      color var(--transition-time-02);
    appearance: none;
    appearance: none;
    align-items: center;
    justify-content: space-between;
  }

  &__section-head:hover {
    background: var(--left-menu-hover-color);
  }

  &__section-head::-moz-focus-inner {
    padding: 0;
    border: 0;
  }

  &__section-head:focus {
    outline: none;
  }

  &__section-head:focus-visible {
    outline: 2px solid rgb(64 158 255 / 32%);
    outline-offset: 1px;
  }

  &__section-label {
    display: flex;
    align-items: center;
    gap: var(--left-menu-section-gap);
    flex: 1;
    min-width: 0;
  }

  &__section-icon {
    flex: none;
    font-size: var(--left-menu-section-icon-size, 11px) !important;
    width: var(--left-menu-section-icon-size, 11px) !important;
    height: var(--left-menu-section-icon-size, 11px) !important;
    color: var(--left-menu-icon-color);
    display: inline-flex;
    align-items: center;
    justify-content: center;

    :deep(svg),
    :deep(.iconify) {
      width: 100% !important;
      height: 100% !important;
      font-size: inherit !important;
    }
  }

  &__section-title {
    min-width: 0;
    overflow: hidden;
    font-size: var(--left-menu-section-title-size);
    font-weight: 600;
    line-height: 1.15;
    color: var(--left-menu-title-color);
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }

  &__section-arrow {
    flex: none;
    font-size: var(--left-menu-section-arrow-size);
    color: var(--left-menu-arrow-color);
  }

  &__section--active > .#{$prefix-cls}__section-head {
    background: var(--left-menu-hover-color);
  }

  &__section--active > .#{$prefix-cls}__section-head .#{$prefix-cls}__section-icon,
  &__section--active > .#{$prefix-cls}__section-head .#{$prefix-cls}__section-title {
    color: var(--left-menu-text-active-color) !important;
  }

  &__links {
    display: grid;
    grid-template-columns: repeat(var(--left-menu-links-columns), minmax(0, 1fr));
    gap: var(--left-menu-links-gap-y) var(--left-menu-links-gap-x);
    padding: var(--left-menu-links-padding-top) var(--left-menu-links-padding-right) 0
      var(--left-menu-links-padding-left);
  }

  &__link {
    display: flex;
    width: 100%;
    min-width: 0;
    min-height: var(--left-menu-link-min-height);
    padding: var(--left-menu-link-padding-y) var(--left-menu-link-padding-x);
    color: var(--left-menu-link-text-color);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: var(--left-menu-link-radius);
    corner-shape: squircle;
    outline: none;
    box-shadow: none;
    transition:
      background-color var(--transition-time-02),
      border-color var(--transition-time-02),
      color var(--transition-time-02),
      transform var(--transition-time-02);
    appearance: none;
    appearance: none;
    align-items: center;
  }

  &__link:hover {
    color: var(--left-menu-link-hover-color);
    background: var(--left-menu-link-hover-bg);
  }

  &__link::-moz-focus-inner {
    padding: 0;
    border: 0;
  }

  &__link:focus {
    outline: none;
  }

  &__link:focus-visible {
    outline: 2px solid rgb(64 158 255 / 28%);
    outline-offset: 1px;
  }

  &__link--active {
    color: var(--left-menu-link-active-color);
    background: var(--left-menu-link-active-bg);
  }

  &__link--warning:not(.#{$prefix-cls}__link--active) {
    color: rgb(255 236 205 / 92%);
    background: linear-gradient(90deg, rgb(245 158 11 / 10%) 0%, rgb(245 158 11 / 0%) 100%);
  }

  &__link--warning:hover:not(.#{$prefix-cls}__link--active) {
    color: rgb(255 245 228 / 96%);
    background:
      linear-gradient(90deg, rgb(245 158 11 / 15%) 0%, rgb(245 158 11 / 2%) 100%),
      var(--left-menu-link-hover-bg);
  }

  &__link-text {
    position: relative;
    z-index: 1;
    display: block;
    min-width: 0;
    padding: 2px 0;
    overflow: hidden;
    font-size: var(--left-menu-link-font-size);
    font-weight: 500;
    line-height: 1.1;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }

  &__status-indicator {
    position: relative;
    z-index: 1;
    display: inline-flex;
    flex: none;
    align-items: center;
  }

  :global(.#{$prefix-cls}__status-tooltip-popper.el-popper),
  :global(.#{$prefix-cls}__status-tooltip-popper.el-popper .el-popper__arrow) {
    animation: none !important;
    transition: none !important;
  }

  &__auto-badge {
    position: relative;
    z-index: 1;
    display: inline-flex;
    height: 16px;
    min-width: 28px;
    padding: 0 6px;
    margin-left: var(--left-menu-psd-dot-margin-left);
    font-size: 8px;
    font-weight: 400;
    line-height: 1;
    letter-spacing: 0.04em;
    color: rgb(226 232 240 / 72%);
    text-indent: 0.04em;
    white-space: nowrap;
    background: rgb(148 163 184 / 10%);
    border: 1px solid rgb(148 163 184 / 20%);
    border-radius: 999px;
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 4%),
      0 2px 6px rgb(15 23 42 / 12%);
    flex: none;
    align-items: center;
    justify-content: center;
    backdrop-filter: blur(6px);
  }

  &__auto-badge--enabled {
    color: rgb(255 140 0 / 94%);
  }

  &__auto-badge--with-dot {
    height: 16px;
    min-width: 0;
    padding: 0 5px 0 4px;
    gap: 3px;
    font-size: 9px;
    font-weight: 500;
    letter-spacing: 0.01em;
    text-indent: 0;
    border-radius: 999px;
    box-shadow: none;
    backdrop-filter: none;
    transition:
      background-color 0.16s ease,
      border-color 0.16s ease,
      color 0.16s ease;
  }

  &__auto-badge-dot {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentcolor;
    flex: 0 0 4px;
  }

  &__auto-badge-label {
    line-height: 1;
  }

  &__auto-badge--psd.#{$prefix-cls}__auto-badge--enabled,
  &__auto-badge--queue.#{$prefix-cls}__auto-badge--enabled {
    color: rgb(110 231 183 / 96%);
    background: rgb(16 185 129 / 12%);
    border-color: rgb(16 185 129 / 28%);
    box-shadow: none;

    .#{$prefix-cls}__auto-badge-dot {
      background: #34d399;
      box-shadow: 0 0 0 2px rgb(52 211 153 / 18%);
    }
  }

  &__auto-badge--queue.#{$prefix-cls}__auto-badge--enabled.#{$prefix-cls}__auto-badge--warning {
    color: rgb(252 211 77 / 96%);
    background: rgb(245 158 11 / 12%);
    border-color: rgb(245 158 11 / 30%);

    .#{$prefix-cls}__auto-badge-dot {
      background: #f59e0b;
      box-shadow: 0 0 0 2px rgb(245 158 11 / 18%);
    }
  }

  &__auto-badge--message.#{$prefix-cls}__auto-badge--enabled {
    color: rgb(134 239 172 / 94%);
    background: linear-gradient(135deg, rgb(34 197 94 / 24%) 0%, rgb(16 185 129 / 14%) 100%);
    border-color: rgb(34 197 94 / 30%);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 6%),
      0 4px 12px rgb(34 197 94 / 12%);
  }

  &__auto-badge--ai {
    min-width: 34px;
    padding: 0 5px;
    letter-spacing: 0;
    text-indent: 0;
  }

  &__auto-badge--ai.#{$prefix-cls}__auto-badge--enabled {
    color: rgb(134 239 172 / 94%);
    background: rgb(34 197 94 / 14%);
    border-color: rgb(34 197 94 / 30%);
  }

  &__auto-badge--ai.#{$prefix-cls}__auto-badge--muted {
    color: rgb(253 186 116 / 95%);
    background: rgb(245 158 11 / 14%);
    border-color: rgb(245 158 11 / 28%);
  }

  &__auto-badge--muted {
    color: rgb(203 213 225 / 56%);
    background: rgb(148 163 184 / 8%);
    border-color: rgb(148 163 184 / 16%);
  }

  &__auto-badge--psd.#{$prefix-cls}__auto-badge--muted,
  &__auto-badge--queue.#{$prefix-cls}__auto-badge--muted {
    color: rgb(148 163 184 / 84%);
    background: rgb(148 163 184 / 8%);
    border-color: rgb(148 163 184 / 20%);
    box-shadow: none;

    .#{$prefix-cls}__auto-badge-dot {
      background: transparent;
      border: 1.25px solid rgb(148 163 184 / 76%);
      box-shadow: none;
    }
  }

  &__link:hover &__auto-badge--psd.#{$prefix-cls}__auto-badge--muted,
  &__link:hover &__auto-badge--queue.#{$prefix-cls}__auto-badge--muted {
    color: rgb(203 213 225 / 92%);
    border-color: rgb(148 163 184 / 34%);
  }

  &__design-tool-badge {
    display: inline-flex;
    height: 18px;
    min-width: 30px;
    padding: 0 6px;
    margin-left: var(--left-menu-status-dot-margin-left);
    font-size: 9px;
    font-weight: 600;
    line-height: 1;
    color: rgb(203 213 225 / 72%);
    background: rgb(148 163 184 / 9%);
    border: 1px solid rgb(148 163 184 / 20%);
    border-radius: 999px;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 5px;
  }

  &__design-tool-badge-dot {
    width: 5px;
    height: 5px;
    background: currentcolor;
    border-radius: 50%;
    flex: 0 0 5px;
  }

  &__design-tool-badge--available {
    color: rgb(110 231 183 / 94%);
    background: rgb(52 211 153 / 10%);
    border-color: rgb(52 211 153 / 24%);
  }

  &__design-tool-badge--running {
    color: rgb(251 191 36 / 96%);
    background: rgb(245 158 11 / 14%);
    border-color: rgb(245 158 11 / 30%);
  }

  &__design-tool-badge--running &__design-tool-badge-dot {
    animation: design-tool-runtime-pulse 1.2s ease-in-out infinite;
  }

  &__design-tool-badge--offline {
    opacity: 0.58;
  }

  &__link--running {
    background: linear-gradient(
      90deg,
      rgb(var(--menu-running-rgb, 245 158 11) / 12%) 0%,
      rgb(var(--menu-running-highlight-rgb, 251 191 36) / 16%) 52%,
      rgb(var(--menu-running-rgb, 245 158 11) / 12%) 100%
    );
    box-shadow:
      inset 0 0 0 1px rgb(var(--menu-running-rgb, 245 158 11) / 18%),
      0 3px 12px rgb(var(--menu-running-rgb, 245 158 11) / 8%);
  }

  &__link--running:not(.#{$prefix-cls}__link--active) {
    color: var(--menu-running-text-color, rgb(255 244 214 / 92%));
  }

  &__link--running:hover {
    box-shadow:
      inset 0 0 0 1px rgb(var(--menu-running-rgb, 245 158 11) / 24%),
      0 4px 14px rgb(var(--menu-running-rgb, 245 158 11) / 12%);
  }

  &__link--running.#{$prefix-cls}__link--active {
    background: linear-gradient(
      90deg,
      rgb(var(--menu-running-rgb, 245 158 11) / 10%) 0%,
      rgb(var(--menu-running-highlight-rgb, 251 191 36) / 12%) 52%,
      rgb(var(--menu-running-rgb, 245 158 11) / 10%) 100%
    );
    box-shadow:
      inset 0 0 0 1px rgb(var(--menu-running-rgb, 245 158 11) / 18%),
      0 0 0 1px rgb(var(--menu-running-rgb, 245 158 11) / 9%);
  }

  &__link--running-queue {
    --menu-running-rgb: 234 179 8;
    --menu-running-highlight-rgb: 250 204 21;
    --menu-running-text-color: rgb(234 179 8 / 98%);
  }

  &__link--running-psd {
    --menu-running-rgb: 234 179 8;
    --menu-running-highlight-rgb: 250 204 21;
    --menu-running-text-color: rgb(234 179 8 / 98%);
  }

  &__link--running-video {
    --menu-running-rgb: 234 179 8;
    --menu-running-highlight-rgb: 250 204 21;
    --menu-running-text-color: rgb(234 179 8 / 98%);
  }

  &__new-tag {
    position: relative;
    z-index: 1;
    display: inline-flex;
    height: 14px;
    min-width: 14px;
    padding: 0 3px;
    margin-left: var(--left-menu-status-dot-margin-left);
    font-size: 9px;
    font-weight: 600;
    line-height: 1;
    color: #fff;
    white-space: nowrap;
    background: #ef4444;
    border-radius: 3px;
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 18%),
      0 2px 4px rgb(239 68 68 / 24%);
    flex: none;
    align-items: center;
    justify-content: center;
  }

  &__status-dot {
    position: relative;
    z-index: 1;
    width: var(--left-menu-status-dot-size);
    height: var(--left-menu-status-dot-size);
    margin-left: var(--left-menu-status-dot-margin-left);
    background: var(--el-text-color-placeholder);
    border-radius: 999px;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 10%);
    flex: none;
  }

  &__status-loader {
    width: 10px;
    height: 10px;
    flex: 0 0 10px;
    margin-left: var(--left-menu-status-dot-margin-left);
    border: 1.5px solid color-mix(in srgb, var(--left-menu-title-color) 20%, transparent);
    border-top-color: color-mix(in srgb, var(--el-color-primary) 82%, white 18%);
    border-radius: 999px;
    animation: menu-status-loader-spin 0.72s linear infinite;
  }

  &__status-dot::before,
  &__status-dot::after {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    content: "";
  }

  &__status-dot::before {
    background: inherit;
    opacity: 0.95;
  }

  &__status-dot::after {
    opacity: 0;
    transform: scale(1);
  }

  &__status-dot--available {
    background: #34d399;
    box-shadow:
      0 0 0 1px rgb(52 211 153 / 22%),
      0 0 10px rgb(52 211 153 / 40%),
      0 0 18px rgb(52 211 153 / 18%);
    animation: status-dot-breathe-available 2.2s ease-in-out infinite;
  }

  &__status-dot--available::after {
    background: rgb(52 211 153 / 30%);
    animation: status-dot-wave-available 2.2s ease-out infinite;
  }

  &__status-dot--running {
    background: rgb(var(--menu-running-rgb, 245 158 11) / 10%);
    box-shadow:
      inset 0 0 0 1px rgb(var(--menu-running-rgb, 245 158 11) / 22%),
      0 0 10px rgb(var(--menu-running-rgb, 245 158 11) / 20%);
    animation: status-dot-running-core 1.35s ease-in-out infinite;
  }

  &__status-dot--running::before {
    background: transparent;
    border: 1.5px solid transparent;
    border-top-color: rgb(var(--menu-running-rgb, 245 158 11));
    border-right-color: rgb(var(--menu-running-highlight-rgb, 251 191 36) / 88%);
    animation: status-ring-spin 0.9s linear infinite;
    inset: -1px;
  }

  &__status-dot--running::after {
    inset: 3px;
    background: rgb(var(--menu-running-rgb, 245 158 11) / 92%);
    opacity: 0.92;
    transform: scale(1);
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 18%),
      0 0 8px rgb(var(--menu-running-rgb, 245 158 11) / 34%);
    animation: status-dot-running-pulse 1.25s ease-in-out infinite;
  }

  &__status-dot--running-queue {
    --menu-running-rgb: 234 179 8;
    --menu-running-highlight-rgb: 250 204 21;
  }

  &__status-dot--running-psd {
    --menu-running-rgb: 234 179 8;
    --menu-running-highlight-rgb: 250 204 21;
  }

  &__status-dot--running-video {
    --menu-running-rgb: 234 179 8;
    --menu-running-highlight-rgb: 250 204 21;
  }

  &__status-dot--offline {
    background: rgb(148 163 184 / 88%);
    opacity: 0.1;
    box-shadow:
      0 0 0 1px rgb(148 163 184 / 12%),
      0 0 8px rgb(148 163 184 / 12%);
  }

  &__link:hover &__status-dot--offline,
  &__link--active &__status-dot--offline {
    animation: status-dot-breathe-offline 3s ease-in-out infinite;
  }

  // Agent 运行数量徽章 - 小巧精致风格
  &__status-count {
    position: relative;
    display: inline-flex;
    width: 8px;
    height: 8px;
    margin-left: var(--left-menu-status-dot-margin-left);
    font-size: 0;
    color: transparent;
    background: rgb(var(--menu-running-rgb, 245 158 11) / 90%);
    border-radius: 50%;
    box-shadow: 0 0 6px rgb(var(--menu-running-rgb, 245 158 11) / 30%);
    animation: status-count-breathe 1.8s ease-in-out infinite;
    align-items: center;
    justify-content: center;

    &::before {
      position: absolute;
      border: 1px solid rgb(var(--menu-running-rgb, 245 158 11) / 30%);
      border-radius: 50%;
      content: "";
      animation: status-count-ring 1.5s ease-in-out infinite;
      inset: -2px;
    }
  }

  &__workflow-running-badge {
    display: inline-flex;
    width: 22px;
    height: 22px;
    margin-left: var(--left-menu-status-dot-margin-left);
    align-items: center;
    justify-content: center;
  }

  // 工作流数量直接显示在 loading 圆环中，避免 loading 和数字分离占位。
  &__workflow-running-loader {
    position: relative;
    display: inline-flex;
    width: 21px;
    height: 21px;
    color: #f59e0b;
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    background: rgb(245 158 11 / 8%);
    border: 1px solid rgb(245 158 11 / 20%);
    border-radius: 50%;
    align-items: center;
    justify-content: center;

    &::before {
      position: absolute;
      border: 2px solid transparent;
      border-top-color: #f59e0b;
      border-right-color: rgb(245 158 11 / 72%);
      border-radius: 50%;
      content: "";
      inset: -2px;
      animation: status-ring-spin 0.8s linear infinite;
    }
  }

  // 定时任务角标：时钟 + 数量，静态展示，避免和“运行中”动态角标抢注意力。
  &__workflow-scheduled-badge {
    display: inline-flex;
    height: 18px;
    padding: 0 6px;
    margin-left: var(--left-menu-status-dot-margin-left);
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
    color: #0e9f6e;
    background: rgb(16 185 129 / 10%);
    border-radius: 9px;
    gap: 3px;
    align-items: center;
    justify-content: center;
  }
}

:global(html.dark) {
  .#{$prefix-cls}__link--running-queue {
    --menu-running-text-color: rgb(250 204 21 / 98%);
  }

  .#{$prefix-cls}__link--running-psd {
    --menu-running-text-color: rgb(250 204 21 / 98%);
  }

  .#{$prefix-cls}__link--running-video {
    --menu-running-text-color: rgb(250 204 21 / 98%);
  }
}

:global(html.light .v-menu__link--warning:not(.v-menu__link--active)) {
  color: rgb(146 64 14 / 98%) !important;
  background: linear-gradient(90deg, rgb(245 158 11 / 16%) 0%, rgb(245 158 11 / 2%) 100%) !important;
}

:global(html.light .v-menu__link--warning:hover:not(.v-menu__link--active)) {
  color: rgb(124 45 18 / 98%) !important;
  background:
    linear-gradient(90deg, rgb(245 158 11 / 22%) 0%, rgb(245 158 11 / 4%) 100%),
    var(--left-menu-link-hover-bg) !important;
}

:global(html.light .v-menu__auto-badge) {
  color: rgb(51 65 85 / 98%) !important;
  background: rgb(241 245 249 / 98%) !important;
  border-color: rgb(100 116 139 / 34%) !important;
  box-shadow: none !important;
}

:global(html.light .v-menu__design-tool-badge) {
  color: rgb(71 85 105 / 92%) !important;
  background: rgb(248 250 252 / 96%) !important;
  border-color: rgb(100 116 139 / 30%) !important;
}

:global(html.light .v-menu__design-tool-badge--available) {
  color: rgb(5 150 105 / 96%) !important;
  background: rgb(236 253 245 / 96%) !important;
  border-color: rgb(5 150 105 / 30%) !important;
}

:global(html.light .v-menu__design-tool-badge--running) {
  color: rgb(194 65 12 / 96%) !important;
  background: rgb(255 247 237 / 98%) !important;
  border-color: rgb(217 119 6 / 34%) !important;
}

:global(html.light .v-menu__auto-badge--enabled) {
  color: rgb(154 52 18 / 98%) !important;
  background: rgb(255 247 237 / 98%) !important;
  border-color: rgb(217 119 6 / 44%) !important;
}

:global(html.light .v-menu__auto-badge--psd.v-menu__auto-badge--enabled),
:global(html.light .v-menu__auto-badge--queue.v-menu__auto-badge--enabled) {
  color: rgb(4 120 87 / 98%) !important;
  background: rgb(236 253 245 / 98%) !important;
  border-color: rgb(16 185 129 / 36%) !important;
  box-shadow: none !important;
}

:global(html.light .v-menu__auto-badge--psd.v-menu__auto-badge--enabled .v-menu__auto-badge-dot),
:global(html.light .v-menu__auto-badge--queue.v-menu__auto-badge--enabled .v-menu__auto-badge-dot) {
  background: #10b981 !important;
  box-shadow: 0 0 0 2px rgb(16 185 129 / 16%) !important;
}

:global(html.light .v-menu__auto-badge--queue.v-menu__auto-badge--enabled.v-menu__auto-badge--warning) {
  color: rgb(180 83 9 / 98%) !important;
  background: rgb(255 251 235 / 98%) !important;
  border-color: rgb(217 119 6 / 38%) !important;
}

:global(html.light .v-menu__auto-badge--queue.v-menu__auto-badge--enabled.v-menu__auto-badge--warning .v-menu__auto-badge-dot) {
  background: #d97706 !important;
  box-shadow: 0 0 0 2px rgb(217 119 6 / 16%) !important;
}

:global(html.light .v-menu__auto-badge--message.v-menu__auto-badge--enabled),
:global(html.light .v-menu__auto-badge--ai.v-menu__auto-badge--enabled) {
  color: rgb(21 128 61 / 98%) !important;
  background: rgb(240 253 244 / 98%) !important;
  border-color: rgb(22 163 74 / 44%) !important;
  box-shadow: none !important;
}

:global(html.light .v-menu__auto-badge--muted),
:global(html.light .v-menu__auto-badge--ai.v-menu__auto-badge--muted) {
  color: rgb(51 65 85 / 98%) !important;
  background: rgb(248 250 252 / 98%) !important;
  border-color: rgb(100 116 139 / 40%) !important;
}

:global(html.light .v-menu__auto-badge--psd.v-menu__auto-badge--muted),
:global(html.light .v-menu__auto-badge--queue.v-menu__auto-badge--muted) {
  color: rgb(100 116 139 / 95%) !important;
  background: rgb(241 245 249 / 96%) !important;
  border-color: rgb(148 163 184 / 34%) !important;
}

:global(html.light .v-menu__auto-badge--psd.v-menu__auto-badge--muted .v-menu__auto-badge-dot),
:global(html.light .v-menu__auto-badge--queue.v-menu__auto-badge--muted .v-menu__auto-badge-dot) {
  background: transparent !important;
  border-color: rgb(100 116 139 / 72%) !important;
  box-shadow: none !important;
}
</style>

<style lang="scss">
/* 智能体菜单运行角标 + hover 详情 */
.agent-menu-badge {
  display: inline-flex !important;
  flex-shrink: 0 !important;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 16px;
  padding: 0 5px;
  margin-left: 6px;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  color: var(--el-text-color-secondary, #64748b);
  background: var(--el-fill-color, rgba(148, 163, 184, 0.18));
  vertical-align: middle;
  opacity: 1 !important;
  visibility: visible !important;

  &.is-active {
    color: #fff !important;
    background: #fe3666 !important;
    box-shadow: 0 0 0 2px rgba(254, 54, 102, 0.15);
  }
}

/* 真实菜单渲染入口使用的角标 */
.v-menu__agent-run-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 16px;
  padding: 0 5px;
  margin-left: 6px;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  color: #64748b;
  background: rgba(148, 163, 184, 0.2);
  flex-shrink: 0;

  &--active {
    color: #fff;
    background: #fe3666;
  }
}

.agent-menu-popper {
  padding: 10px 12px !important;

  .agent-menu-pop {
    &__head {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-bottom: 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--el-text-color-primary, #0f172a);
    }

    &__num {
      font-size: 11px;
      font-weight: 500;
      color: var(--el-text-color-secondary, #64748b);
    }

    &__list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    &__empty {
      font-size: 11px;
      color: var(--el-text-color-placeholder, #94a3b8);
    }

    &__row {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: var(--el-text-color-regular, #334155);
    }

    &__dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #94a3b8;
      flex-shrink: 0;

      &.is-running {
        background: #10b981;
      }

      &.is-waiting_approval,
      &.is-waiting_input {
        background: #f59e0b;
      }

      &.is-pending {
        background: #64748b;
      }
    }

    &__name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__status {
      flex-shrink: 0;
      color: var(--el-text-color-secondary, #64748b);
    }
  }
}
</style>
