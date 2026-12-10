import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, FileClock } from 'lucide-react';
import { agentCopy as c } from '../../content/agentCopy';
import { importsCopy } from '../../content/importsCopy';
import { fetchPendingAgentDrafts } from '../../services/ai';
import { formatUtcDateTime } from '../../utils/format';
import { formatError } from '../../utils/formatError';
import { Button, buttonVariants } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';

export function AgentDraftQueue({ timezone }: { timezone?: string }) {
  const pending = useQuery({
    queryKey: ['import-batches', 'agent-pending'],
    queryFn: fetchPendingAgentDrafts,
    refetchInterval: 4000,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{c.queue}</CardTitle>
        <CardDescription>{c.queueHelp}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {pending.isError ? (
          <>
            <p role="alert" className="text-sm text-negative">
              {formatError(pending.error)}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void pending.refetch()}
            >
              {c.retry}
            </Button>
          </>
        ) : pending.isLoading ? (
          <p className="text-sm text-muted-foreground">{importsCopy.loading}</p>
        ) : !pending.data?.length ? (
          <div className="ledger-well flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><FileClock size={17} aria-hidden="true" />{c.queueEmpty}</p>
            <Link to="/settings" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {c.manage}<ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {pending.data.map((row) => (
              <li
                key={row.id}
                className="ledger-well flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">
                    {row.filename} ·{' '}
                    {row.domain === 'assets'
                      ? importsCopy.assets
                      : importsCopy.cashflow}
                  </p>
                  <p className="break-words text-xs text-muted-foreground">
                    {formatUtcDateTime(row.created_at, timezone)} ·{' '}
                    {row.id.slice(0, 8)}
                  </p>
                </div>
                <Link
                  to={'/import?batch=' + encodeURIComponent(row.id)}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  {c.open}<ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
