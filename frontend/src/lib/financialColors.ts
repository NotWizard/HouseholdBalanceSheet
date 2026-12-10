// Attribute colors stay stable across charts; category slices use shades of that attribute.
export const FINANCIAL_COLORS = {
  asset: 'hsl(var(--primary))',
  liability: 'hsl(var(--negative))',
  netAsset: 'hsl(var(--positive))',
} as const;

export const ASSET_COLORS = [FINANCIAL_COLORS.asset, 'hsl(var(--chart-asset-soft))', '#5266be', '#96b4e9', '#4e8faf', '#8294cf', '#395eaa', '#6091dd'];
export const LIABILITY_COLORS = [FINANCIAL_COLORS.liability, 'hsl(var(--chart-debt-soft))', '#a64263', '#e49ab0', '#c56f82', '#dca3b2', '#985179', '#ce8199'];

export const CASHFLOW_COLORS = {
  income: FINANCIAL_COLORS.asset,
  expense: FINANCIAL_COLORS.liability,
  surplus: FINANCIAL_COLORS.netAsset,
  deficit: FINANCIAL_COLORS.liability,
  pool: 'hsl(var(--chart-neutral))',
} as const;
