// Attribute colors stay stable across charts; category slices use shades of that attribute.
export const FINANCIAL_COLORS = {
  asset: '#3567ed',
  liability: '#ef476f',
  netAsset: '#087a59',
} as const;

export const ASSET_COLORS = ['#3567ed', '#7da1ef', '#1947b9', '#a6bcf4', '#477acb', '#c3d3f8', '#305fa8', '#638dd3'];
export const LIABILITY_COLORS = ['#ef476f', '#f38da5', '#bb294e', '#f7b4c4', '#d85a78', '#fad2dc', '#a73d58', '#e58099'];

export const CASHFLOW_COLORS = {
  income: FINANCIAL_COLORS.asset,
  expense: FINANCIAL_COLORS.liability,
  surplus: FINANCIAL_COLORS.netAsset,
  deficit: FINANCIAL_COLORS.liability,
  pool: '#334155',
} as const;
