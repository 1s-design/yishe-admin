import type { WebsocketConnectionVO } from "@/api/system/websocket";

export type RuntimeConnectionSourceKey =
  | "extension"
  | "admin"
  | "client"
  | "design-tool"
  | "mobile-app"
  | "unknown";

export const resolveRuntimeConnectionSourceKey = (
  row?: Partial<WebsocketConnectionVO> | null,
): RuntimeConnectionSourceKey => {
  const source = String(row?.clientSource || row?.clientInfo?.source || "").trim();
  const normalized = source.toLowerCase();
  if (source === "yishe-extension") return "extension";
  if (source === "管理后台") return "admin";
  if (source === "客户端") return "client";
  if (source === "设计工具" || source === "设计端") return "design-tool";
  if (source === "移动App" || normalized === "yishe-app" || normalized === "mobile-app" || normalized === "ios") {
    return "mobile-app";
  }
  const appName = String(row?.clientInfo?.app?.name || "").trim();
  if (appName === "yishe-tool") return "design-tool";
  if (appName === "yishe-app") return "mobile-app";
  const id = String(row?.id || "").trim();
  if (id.startsWith("designtool-")) return "design-tool";
  if (id.startsWith("ios-")) return "mobile-app";
  return "unknown";
};

export const formatRuntimeConnectionSourceLabel = (row?: Partial<WebsocketConnectionVO> | null) => {
  switch (resolveRuntimeConnectionSourceKey(row)) {
    case "extension":
      return "插件端";
    case "admin":
      return "管理端";
    case "client":
      return "客户端";
    case "design-tool":
      return "设计工具";
    case "mobile-app":
      return "移动App";
    default:
      return "未知端";
  }
};

export const getRuntimeConnectionSourceTagType = (row?: Partial<WebsocketConnectionVO> | null) => {
  switch (resolveRuntimeConnectionSourceKey(row)) {
    case "extension":
      return "success";
    case "admin":
      return "primary";
    case "client":
      return "warning";
    case "design-tool":
      return "success";
    case "mobile-app":
      return "success";
    default:
      return "info";
  }
};

export const compareRuntimeConnections = (a: WebsocketConnectionVO, b: WebsocketConnectionVO) => {
  const aTime = a.connectedAt || a.lastOnlineAt || "";
  const bTime = b.connectedAt || b.lastOnlineAt || "";
  if (aTime !== bTime) {
    return aTime > bTime ? -1 : 1;
  }
  return String(a.id || "").localeCompare(String(b.id || ""));
};
