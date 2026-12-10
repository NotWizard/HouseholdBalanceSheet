import { analysisCopy } from '../../content/analytics.ts';
import type { CashflowAnalytics } from '../../services/cashflows';
import { CASHFLOW_COLORS } from '../../lib/financialColors';

export function cashflowFlow(data: CashflowAnalytics) {
  const income = Number(data.income),
    expense = Number(data.expense),
    balance = income - expense;
  const nodes: {
    name: string;
    labelText: string;
    label: { position: string; formatter: string };
  }[] = [
    {
      name: 'pool',
      labelText: analysisCopy.pool,
      label: { position: 'bottom', formatter: analysisCopy.pool },
    },
  ];
  const links: {
    source: string;
    target: string;
    value: number;
    labelText: string;
  }[] = [];
  const incomes = data.items
    .filter((row) => row.direction === 'income')
    .sort((a, b) => Number(b.normalized_amount) - Number(a.normalized_amount));
  const groups = incomes.slice(0, 12).map((row) => ({
    id: `income:${row.id}`,
    label: `${row.name} · ${row.member_name}`,
    value: Number(row.normalized_amount),
  }));
  if (incomes.length > 12)
    groups.push({
      id: 'income:other',
      label: analysisCopy.otherIncome(incomes.length - 12),
      value: incomes
        .slice(12)
        .reduce((sum, row) => sum + Number(row.normalized_amount), 0),
    });
  for (const group of groups) {
    nodes.push({
      name: group.id,
      labelText: group.label,
      label: { position: 'left', formatter: group.label },
    });
    links.push({
      source: group.id,
      target: 'pool',
      value: group.value,
      labelText: group.label,
    });
  }
  if (balance < 0) {
    nodes.push({
      name: 'deficit',
      labelText: analysisCopy.shortage,
      label: { position: 'left', formatter: analysisCopy.shortage },
    });
    links.push({
      source: 'deficit',
      target: 'pool',
      value: -balance,
      labelText: analysisCopy.shortage,
    });
  }
  for (const [index, row] of data.breakdown
    .filter((row) => row.direction === 'expense')
    .entries()) {
    const id = `expense:${index}`;
    nodes.push({
      name: id,
      labelText: row.name,
      label: { position: 'right', formatter: row.name },
    });
    links.push({
      source: 'pool',
      target: id,
      value: Number(row.amount),
      labelText: row.name,
    });
  }
  if (balance > 0) {
    nodes.push({
      name: 'surplus',
      labelText: analysisCopy.surplusEstimate,
      label: { position: 'right', formatter: analysisCopy.surplusEstimate },
    });
    links.push({
      source: 'pool',
      target: 'surplus',
      value: balance,
      labelText: analysisCopy.surplusEstimate,
    });
  }
  const totals = new Map<string, { incoming: number; outgoing: number }>();
  for (const link of links) {
    const source = totals.get(link.source) ?? { incoming: 0, outgoing: 0 };
    source.outgoing += link.value;
    totals.set(link.source, source);
    const target = totals.get(link.target) ?? { incoming: 0, outgoing: 0 };
    target.incoming += link.value;
    totals.set(link.target, target);
  }
  return {
    nodes: nodes.map((node) => ({
      ...node,
      itemStyle: {
        borderRadius: 4,
        color:
          node.name === 'pool'
            ? CASHFLOW_COLORS.pool
            : node.name === 'deficit'
              ? CASHFLOW_COLORS.deficit
              : node.name === 'surplus'
                ? CASHFLOW_COLORS.surplus
                : node.name.startsWith('income:')
                  ? CASHFLOW_COLORS.income
                  : CASHFLOW_COLORS.expense,
      },
      value: Math.max(
        totals.get(node.name)?.incoming ?? 0,
        totals.get(node.name)?.outgoing ?? 0,
      ),
    })),
    links: links.filter((row) => row.value > 0),
    height: Math.max(
      340,
      Math.max(
        groups.length + (balance < 0 ? 1 : 0),
        data.breakdown.filter((row) => row.direction === 'expense').length + 1,
      ) *
        38 +
        70,
    ),
    income,
    expense,
  };
}
