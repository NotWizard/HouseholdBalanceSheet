import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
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
          <>
            <p className="text-sm text-muted-foreground">{c.queueEmpty}</p>
            <Link to="/settings" className="text-sm text-primary underline">
              {c.manage}
            </Link>
          </>
        ) : (
          <ul className="space-y-3">
            {pending.data.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">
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
                  {c.open}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
