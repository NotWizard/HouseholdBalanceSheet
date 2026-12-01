/** Errors shown to the user; never interpolate raw financial response bodies. */
export const dataErrors = {
  list: '服务返回的列表格式异常，请重新加载。',
  holding: '资产负债记录格式异常，请重新加载。',
  cashflow: '现金流项目格式异常，请重新加载。',
  cashflowCategory: '收支分类格式异常，请重新加载。',
  member: '成员数据格式异常，请重新加载。',
  members: '成员列表格式异常，请重新加载。',
  categoryTree: '分类树格式异常，请重新加载。',
  categoryLevel: '分类层级或类型不匹配，请重新加载。',
  settings: '账本设置格式异常，请重新加载。',
  timezone: '账本时区无效，无法计算业务日期。',
  import: '导入结果格式异常，请重新打开导入记录核对，确认前请勿再次提交。',
  missingCode: '服务响应缺少业务状态码',
  missingData: '服务响应缺少数据',
  request: (status: number) => `请求失败（HTTP ${status}）`,
  invalidJson: (status: number) => `服务返回非 JSON 响应（${status}）`,
  timeout: (milliseconds: number) => `请求超时（${milliseconds}ms）`,
} as const;
