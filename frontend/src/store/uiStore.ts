import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { AnalyticsDateRange } from '../services/analytics';

export type AnalyticsView = 'overview' | 'risk' | 'currency' | 'cashflow';

function getDefaultAnalyticsDateRange(): AnalyticsDateRange {
  return {
    startDate: '',
    endDate: '',
  };
}

type UIState = {
  analyticsDateRange: AnalyticsDateRange;
  analyticsDateRangeInitialized: boolean;
  analyticsView: AnalyticsView;
  selectedAnalyticsCurrency: string;
  sidebarCollapsed: boolean;
  setAnalyticsDateRange: (dateRange: AnalyticsDateRange) => void;
  setAnalyticsView: (view: AnalyticsView) => void;
  setSelectedAnalyticsCurrency: (currency: string) => void;
  toggleSidebarCollapsed: () => void;
};

// persist 中间件：把分析筛选和桌面侧栏偏好写入 localStorage，
// 跨刷新 / 重启保留用户上次选择。setter 不需要持久化，由 partialize 显式过滤。
export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      analyticsDateRange: getDefaultAnalyticsDateRange(),
      analyticsDateRangeInitialized: false,
      analyticsView: 'overview',
      selectedAnalyticsCurrency: '',
      sidebarCollapsed: false,
      setAnalyticsDateRange: (analyticsDateRange) =>
        set({ analyticsDateRange, analyticsDateRangeInitialized: true }),
      setAnalyticsView: (view) => set({ analyticsView: view }),
      setSelectedAnalyticsCurrency: (currency) => set({ selectedAnalyticsCurrency: currency }),
      toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
    }),
    {
      name: 'hbs-ui-store',
      partialize: (state) => ({
        analyticsDateRange: state.analyticsDateRange,
        analyticsDateRangeInitialized: state.analyticsDateRangeInitialized,
        analyticsView: state.analyticsView,
        selectedAnalyticsCurrency: state.selectedAnalyticsCurrency,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);
