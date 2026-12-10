import { importsCopy } from '../content/importsCopy';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertTriangle, CheckCircle2, FileUp, UploadCloud, X, XCircle } from 'lucide-react';

import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import {
  invalidateAllHoldingDependentQueries,
  invalidateImportLogQueries,
  queryKeys,
} from '../services/holdingRelatedQueries';
import { commitImport, downloadImportErrors, fetchImportLogs, previewImport, type ImportPreview } from '../services/imports';
import { cn } from '../lib/cn';
import { formatError } from '../utils/formatError';
import { formatUtcDateTime } from '../utils/format';
import { ImportCenter } from '../components/import/ImportCenter';
import { fetchSettings } from '../services/settings';
import { formCopy } from '../content/forms';

type CommitResult = {
  status: 'success' | 'partial' | 'failure';
  inserted: number;
  updated: number;
  failed: number;
  importId: number | null;
  hasErrorReport: boolean;
  message?: string;
};

export function ImportPage() { return <ImportCenter legacyPanel={<LegacyCSVImportPanel />} />; }

function LegacyCSVImportPanel() {
  const queryClient = useQueryClient();

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadingImportId, setDownloadingImportId] = useState<number | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentFile = useRef<File | null>(null);
  const settings = useQuery({ queryKey: queryKeys.settings.all(), queryFn: fetchSettings });

  const logsQuery = useQuery({
    queryKey: queryKeys.importLogs.all(),
    queryFn: fetchImportLogs,
    staleTime: 5 * 60_000,
  });

  const previewMutation = useMutation({
    mutationFn: (target: File) => previewImport(target),
    onSuccess: (data, target) => {
      if (currentFile.current !== target) return;
      setPreview(data);
      setError(null);
    },
    onError: (e, target) => {
      if (currentFile.current === target) setError(formatError(e));
    },
  });

  const commitMutation = useMutation({
    mutationFn: (target: File) => commitImport(target),
    onSuccess: async (data) => {
      setError(null);
      // 显性化结果反馈：原先只有导入日志新增一条，用户无法确定“成了没有”。
      // 成功后文件/预检已清空（防重复提交），横幅是唯一即时反馈，必须显眼。
      setCommitResult({
        status: data.failed_rows > 0 ? 'partial' : 'success',
        inserted: data.inserted_rows,
        updated: data.updated_rows,
        failed: data.failed_rows,
        importId: data.import_id,
        hasErrorReport: Boolean(data.error_report_path),
      });
      // 成功后清空文件与预检结果：否则提交按钮立即恢复可点，
      // 误点会把同一文件重复导入（重复日志、潜在的重复插数）。
      currentFile.current = null;
      setFile(null);
      setPreview(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      await invalidateImportLogQueries(queryClient);
      // CSV import 一次可能批量插入/更新数十条 holding，对分析数据冲击大，走全失效
      await invalidateAllHoldingDependentQueries(queryClient);
    },
    onError: (e) =>
      setCommitResult({
        status: 'failure',
        inserted: 0,
        updated: 0,
        failed: 0,
        importId: null,
        hasErrorReport: false,
        message: formatError(e),
      }),
  });

  const handleDownloadErrors = async (importId: number) => {
    try {
      setDownloadError(null);
      setDownloadingImportId(importId);
      await downloadImportErrors(importId);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : importsCopy.downloadFailed);
    } finally {
      setDownloadingImportId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold">{importsCopy.legacyTitle}</h2>
        <p className="text-sm text-muted-foreground">{importsCopy.legacyHelp}</p>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{importsCopy.uploadPreview}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="ledger-upload-well bg-hatch-subtle rounded-xl border border-dashed border-input bg-surface-subtle p-4">
            <label htmlFor="legacy-csv" className="mb-3 flex items-center gap-2.5 text-sm font-semibold">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border/70 bg-card text-accent-foreground"><UploadCloud aria-hidden="true" size={17} /></span>{importsCopy.chooseLegacyFile}</label>
            <Input
              id="legacy-csv"
              disabled={commitMutation.isPending}
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
                currentFile.current = next;
                setError(null);
                previewMutation.reset();
                setFile(next);
                setPreview(null);
                // 选了新文件，上一次的导入结果即过期，避免陈旧横幅误导
                setCommitResult(null);
              }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => file && previewMutation.mutate(file)}
              disabled={!file || previewMutation.isPending || commitMutation.isPending}
            >
              <FileUp className="mr-2 h-4 w-4" />{importsCopy.preview}</Button>
            <Button
              onClick={() => file && commitMutation.mutate(file)}
              disabled={!file || !preview || previewMutation.isPending || commitMutation.isPending}
            >{importsCopy.submitLegacy}</Button>
          </div>

          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          {!preview && file ? (
            <p className="text-sm text-muted-foreground">{importsCopy.previewFirst}</p>
          ) : null}

          {commitResult ? (
            <div
              role="status"
              className={cn(
                'flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
                commitResult.status === 'success' &&
                  'border-positive/30 bg-positive-tint text-positive',
                commitResult.status === 'partial' &&
                  'border-warning/30 bg-warning-tint text-warning',
                commitResult.status === 'failure' &&
                  'border-negative/30 bg-negative-tint text-negative'
              )}
            >
              <div className="flex items-start gap-2">
                {commitResult.status === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : null}
                {commitResult.status === 'partial' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : null}
                {commitResult.status === 'failure' ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : null}
                <div className="space-y-1">
                  <p className="font-medium">
                    {commitResult.status === 'success'
                      ? importsCopy.legacySuccess(commitResult.inserted, commitResult.updated)
                      : null}
                    {commitResult.status === 'partial'
                      ? importsCopy.legacyPartial(commitResult.inserted, commitResult.updated, commitResult.failed)
                      : null}
                    {commitResult.status === 'failure'
                      ? importsCopy.legacyFailure(commitResult.message ?? '未知错误')
                      : null}
                  </p>
                  {commitResult.status === 'partial' &&
                  commitResult.hasErrorReport &&
                  commitResult.importId != null ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownloadErrors(commitResult.importId!)}
                      disabled={downloadingImportId === commitResult.importId}
                    >
                      {downloadingImportId === commitResult.importId
                        ? importsCopy.downloading
                        : importsCopy.downloadErrors}
                    </Button>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                aria-label={importsCopy.dismissResult}
                className="shrink-0 opacity-60 transition-opacity hover:opacity-100"
                onClick={() => setCommitResult(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {preview ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{importsCopy.previewResult}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="secondary">{importsCopy.totalRows}{preview.total_rows}</Badge>
              <Badge variant="success">{importsCopy.insert}{preview.inserted_rows}</Badge>
              <Badge variant="default">{importsCopy.update}{preview.updated_rows}</Badge>
              <Badge variant={preview.failed_rows > 0 ? 'danger' : 'success'}>{importsCopy.failures}{preview.failed_rows}</Badge>
            </div>

            <PreviewRowsTable rows={preview.rows} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">{importsCopy.history}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{importsCopy.time}</TableHead>
                  <TableHead>{importsCopy.filename}</TableHead>
                  <TableHead>{importsCopy.total}</TableHead>
                  <TableHead>{importsCopy.insert}</TableHead>
                  <TableHead>{importsCopy.update}</TableHead>
                  <TableHead>{importsCopy.failures}</TableHead>
                  <TableHead className="text-right">{importsCopy.errorFile}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(logsQuery.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatUtcDateTime(row.created_at, settings.data?.timezone)}</TableCell>
                    <TableCell>{row.file_name}</TableCell>
                    <TableCell>{row.total_rows}</TableCell>
                    <TableCell>{row.inserted_rows}</TableCell>
                    <TableCell>{row.updated_rows}</TableCell>
                    <TableCell>{row.failed_rows}</TableCell>
                    <TableCell className="text-right">
                      {row.failed_rows > 0 && row.error_report_path ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadErrors(row.id)}
                          disabled={downloadingImportId === row.id}
                        >
                          {downloadingImportId === row.id ? importsCopy.downloading : importsCopy.download}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {(logsQuery.data ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      {logsQuery.isPending ? formCopy.loadingHistory : logsQuery.isError ? formatError(logsQuery.error) : importsCopy.emptyHistory}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
          {downloadError ? <p className="mt-3 text-sm text-negative">{downloadError}</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}

// 预检结果可能上千行（CSV 一次性可能导入数万条），>50 走 react-virtual 仅渲染
// 可视区，<=50 直接 map 保持简单。表头始终可见，行高估为 44px，overscan 8。
function PreviewRowsTable({ rows }: { rows: ImportPreview['rows'] }) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const shouldVirtualize = rows.length > 50;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 44,
    overscan: 8,
  });

  if (!shouldVirtualize) {
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{importsCopy.rowNumber}</TableHead>
              <TableHead>{importsCopy.name}</TableHead>
              <TableHead>{importsCopy.action}</TableHead>
              <TableHead>{importsCopy.error}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.row}-${row.action}-${row.error ?? ''}`}>
                <TableCell>{row.row}</TableCell>
                <TableCell>{row.name ?? '—'}</TableCell>
                <TableCell>{row.action}</TableCell>
                <TableCell>{row.error ?? '-'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  const items = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const paddingTop = items.length > 0 ? items[0].start : 0;
  const paddingBottom = items.length > 0 ? totalSize - items[items.length - 1].end : 0;

  return (
    <div ref={parentRef} className="overflow-auto" style={{ maxHeight: 480 }}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{importsCopy.rowNumber}</TableHead>
            <TableHead>{importsCopy.name}</TableHead>
            <TableHead>{importsCopy.action}</TableHead>
            <TableHead>{importsCopy.error}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paddingTop > 0 ? (
            <tr aria-hidden>
              <td colSpan={4} style={{ height: paddingTop }} />
            </tr>
          ) : null}
          {items.map((vrow) => {
            const row = rows[vrow.index];
            return (
              <TableRow key={`${row.row}-${row.action}-${row.error ?? ''}`}>
                <TableCell>{row.row}</TableCell>
                <TableCell>{row.name ?? '—'}</TableCell>
                <TableCell>{row.action}</TableCell>
                <TableCell>{row.error ?? '-'}</TableCell>
              </TableRow>
            );
          })}
          {paddingBottom > 0 ? (
            <tr aria-hidden>
              <td colSpan={4} style={{ height: paddingBottom }} />
            </tr>
          ) : null}
        </TableBody>
      </Table>
    </div>
  );
}
