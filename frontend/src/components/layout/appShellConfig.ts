export type AppNavItem = {
  key: string;
  label: string;
  path: string;
};

export const APP_NAV_ITEMS = [
  { key: 'overview', label: '总览', path: '/' },
  { key: 'analytics', label: '分析看板', path: '/analytics' },
  { key: 'entry', label: '资产负债录入', path: '/entry' },
  { key: 'cashflow', label: '现金流', path: '/cashflow' },
  { key: 'members', label: '成员管理', path: '/members' },
  { key: 'import', label: '数据导入', path: '/import' },
  { key: 'settings', label: '设置', path: '/settings' },
] as const satisfies readonly AppNavItem[];

export const APP_SHELL_UPDATE_SECTION_CLASS =
  'mt-auto px-3 py-4 empty:hidden';
