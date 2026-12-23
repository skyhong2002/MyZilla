export const viewLabels = {
  overview: "總覽",
  insights: "洞察",
  history: "瀏覽歷史",
  recap: "回顧",
  settings: "匯入與設定",
} as const;
export type View = keyof typeof viewLabels;
export const periods = [
  [1, "今天"], [7, "近 7 天"], [30, "近 30 天"], [0, "全部"],
] as const;
export interface NavigationState {
  view: View;
  days: number;
  metric: "visits" | "milliseconds";
  query: string;
  offset: number;
}
export function readNavigation(url: URL, extension = false): NavigationState {
  const view = url.hash === "#ai-digest" ? "overview" : url.hash.slice(1);
  const days = Number(url.searchParams.get("range") ?? 0);
  const offset = Number(url.searchParams.get("offset") ?? 0);
  return {
    view: Object.hasOwn(viewLabels, view)
      ? (view as View)
      : extension
        ? "settings"
        : "overview",
    days: periods.some(([value]) => value === days) ? days : 0,
    metric:
      url.searchParams.get("metric") === "milliseconds"
        ? "milliseconds"
        : "visits",
    query: (url.searchParams.get("q") ?? "").slice(0, 2000),
    offset: Number.isSafeInteger(offset) && offset >= 0 ? offset : 0,
  };
}
export function navigationUrl(current: URL, state: NavigationState) {
  const url = new URL(current);
  // Only view state belongs in links; credentials remain in the existing session store.
  url.search = "";
  if (state.days) url.searchParams.set("range", String(state.days));
  if (state.metric !== "visits") url.searchParams.set("metric", state.metric);
  if (state.query) url.searchParams.set("q", state.query);
  if (state.offset) url.searchParams.set("offset", String(state.offset));
  url.hash = state.view;
  return url.pathname + url.search + url.hash;
}
