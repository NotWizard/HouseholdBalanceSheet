import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchCashflowAnalytics } from '../../services/cashflows';
import { formatCurrency } from '../../utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

export function CashflowOverview() {
  const query = useQuery({
    queryKey: ['cashflow', 'overview'],
    queryFn: () => fetchCashflowAnalytics([], 'month'),
  });
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>收支大项 · 预计月均</CardTitle>
          <Link
            to="/cashflow"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            管理估算项目
          </Link>
        </div>
      </CardHeader>
      <CardContent>
        {query.data ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['收入', query.data.income],
                ['支出', query.data.expense],
                ['结余', query.data.balance],
              ].map(([name, value]) => (
                <div key={name}>
                  <p className="text-xs text-muted-foreground">预计{name}</p>
                  <p className="mt-1 font-semibold tabular-nums">
                    {formatCurrency(Number(value), query.data!.base_currency)}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              大项估算，不是实际流水。
              {query.data.unconverted.length
                ? `${query.data.unconverted.length}项缺汇率未计入。`
                : ''}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {query.isError
              ? '收支估算加载失败，可进入现金流页面重试。'
              : '加载收支估算…'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
