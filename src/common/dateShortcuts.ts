export interface DateRangeShortcutItem {
  text: string;
  value: () => [Date, Date];
}

export interface DateRangeShortcutLabels {
  lastHour?: string;
  today?: string;
  yesterday?: string;
  last24Hours?: string;
  last3Days?: string;
  last7Days?: string;
  last30Days?: string;
  last90Days?: string;
}

export interface CreateDateRangeShortcutsOptions {
  /** 是否包含「近1小时」 */
  includeLastHour?: boolean;
  /** 是否包含「昨天」 */
  includeYesterday?: boolean;
  /** 是否包含「近24小时」（默认 true） */
  includeLast24Hours?: boolean;
  /** 是否包含「近90天」（默认 true） */
  includeLast90Days?: boolean;
  /** 自定义文案（便于接入 i18n） */
  labels?: DateRangeShortcutLabels;
}

/**
 * datetimerange 默认的起止时间（当天 00:00:00 ~ 23:59:59）
 */
export const DEFAULT_DATE_RANGE_DEFAULT_TIME: [Date, Date] = [
  new Date(0, 0, 0, 0, 0, 0),
  new Date(0, 0, 0, 23, 59, 59),
];

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function endOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(23, 59, 59, 999);
  return result;
}

/**
 * 生成统一的日期/时间范围快捷选项
 */
export function createDateRangeShortcuts(
  options: CreateDateRangeShortcutsOptions = {}
): DateRangeShortcutItem[] {
  const {
    includeLastHour = false,
    includeYesterday = false,
    includeLast24Hours = true,
    includeLast90Days = true,
    labels = {},
  } = options;

  const items: DateRangeShortcutItem[] = [];

  if (includeLastHour) {
    items.push({
      text: labels.lastHour ?? "近1小时",
      value: () => {
        const end = new Date();
        const start = new Date(end.getTime() - 3600 * 1000);
        return [start, end];
      },
    });
  }

  items.push({
    text: labels.today ?? "今天",
    value: () => {
      const now = new Date();
      return [startOfDay(now), endOfDay(now)];
    },
  });

  if (includeYesterday) {
    items.push({
      text: labels.yesterday ?? "昨天",
      value: () => {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        return [startOfDay(yesterday), endOfDay(yesterday)];
      },
    });
  }

  if (includeLast24Hours) {
    items.push({
      text: labels.last24Hours ?? "近24小时",
      value: () => {
        const end = new Date();
        const start = new Date(end.getTime() - 24 * 3600 * 1000);
        return [start, end];
      },
    });
  }

  items.push(
    {
      text: labels.last3Days ?? "近3天",
      value: () => {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 3);
        return [start, end];
      },
    },
    {
      text: labels.last7Days ?? "近7天",
      value: () => {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 7);
        return [start, end];
      },
    },
    {
      text: labels.last30Days ?? "近30天",
      value: () => {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 30);
        return [start, end];
      },
    }
  );

  if (includeLast90Days) {
    items.push({
      text: labels.last90Days ?? "近90天",
      value: () => {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 90);
        return [start, end];
      },
    });
  }

  return items;
}

/** 默认的日期时间范围快捷选项 */
export const DEFAULT_DATE_TIME_RANGE_SHORTCUTS: DateRangeShortcutItem[] =
  createDateRangeShortcuts();

/** 默认的纯日期范围快捷选项（不包含「近24小时」） */
export const DEFAULT_DATE_RANGE_SHORTCUTS: DateRangeShortcutItem[] =
  createDateRangeShortcuts({ includeLast24Hours: false });
