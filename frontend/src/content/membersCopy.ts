/** Chinese product copy for the members workflow. */
export const membersCopy = {
  confirmDelete: (name: string) => `确定删除成员“${name}”吗？`,
  title: "成员管理",
  description: "独立维护家庭成员，便于后续资产与负债归属录入。",
  createSection: "新增成员",
  namePlaceholder: "输入成员名称，如：配偶",
  add: "添加成员",
  list: "成员列表",
  count: (value: number) => `${value} 位成员`,
  loadFailed: "成员加载失败",
  refreshFailed: "成员刷新失败",
  cached: (message: string) => `当前展示最近一次成功结果：${message}`,
  name: "成员名称",
  actions: "操作",
  loadRetry: "成员加载失败，请稍后重试",
  deleteLabel: (name: string) => `删除成员 ${name}`,
  empty: "还没有成员，先添加一个吧",
} as const;
