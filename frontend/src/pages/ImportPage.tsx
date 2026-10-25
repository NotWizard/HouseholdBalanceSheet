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

  const logsQuery = useQuery({
    queryKey: queryKeys.importLogs.all(),
    queryFn: fetchImportLogs,
    staleTime: 5 * 60_000,
  });

  const previewMutation = useMutation({
    mutationFn: (target: File) => previewImport(target),
    onSuccess: (data) => {
      setPreview(data);
      setError(null);
    },
    onError: (e) => setError(formatError(e)),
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
      setDownloadError(e instanceof Error ? e.message : '下载失败');
    } finally {
      setDownloadingImportId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold">旧版 CSV 兼容</h2>
        <p className="text-sm text-muted-foreground">
          仅用于旧格式资产负债文件。逐行处理，部分失败不影响其他有效行导入；需要逐项确认变更时，请返回新版 CSV 导入。
        </p>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">上传与预检</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-xl border border-dashed bg-secondary/45 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
              <UploadCloud className="h-4 w-4" />
              选择 CSV 文件（UTF-8 编码）
            </div>
            <Input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={(event) => {
                const next = event.target.files?.[0] ?? null;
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
              disabled={!file || previewMutation.isPending}
            >
              <FileUp className="mr-2 h-4 w-4" />
              预检
            </Button>
            <Button
              onClick={() => file && commitMutation.mutate(file)}
              disabled={!file || !preview || commitMutation.isPending}
            >
              提交导入
            </Button>
          </div>

          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          {!preview && file ? (
            <p className="text-sm text-muted-foreground">请先点击“预检”，确认导入影响后再提交。</p>
          ) : null}

          {commitResult ? (
            <div
              role="status"
              className={cn(
                'flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
                commitResult.status === 'success' &&
                  'border-emerald-200 bg-emerald-50 text-emerald-800',
                commitResult.status === 'partial' &&
                  'border-amber-200 bg-amber-50 text-amber-800',
                commitResult.status === 'failure' &&
                  'border-rose-200 bg-rose-50 text-rose-800'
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
                      ? `导入成功：新增 ${commitResult.inserted} 条，更新 ${commitResult.updated} 条`
                      : null}
                    {commitResult.status === 'partial'
                      ? `部分导入成功：新增 ${commitResult.inserted} 条，更新 ${commitResult.updated} 条，失败 ${commitResult.failed} 条`
                      : null}
                    {commitResult.status === 'failure'
                      ? `导入失败：${commitResult.message ?? '未知错误'}`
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
                        ? '下载中...'
                        : '下载错误明细'}
                    </Button>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭导入结果提示"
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
            <CardTitle className="text-sm">预检结果</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="secondary">总行数 {preview.total_rows}</Badge>
              <Badge variant="success">新增 {preview.inserted_rows}</Badge>
              <Badge variant="default">更新 {preview.updated_rows}</Badge>
              <Badge variant={preview.failed_rows > 0 ? 'danger' : 'success'}>失败 {preview.failed_rows}</Badge>
            </div>

            <PreviewRowsTable rows={preview.rows} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm">导入日志</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>文件名</TableHead>
                  <TableHead>总行</TableHead>
                  <TableHead>新增</TableHead>
                  <TableHead>更新</TableHead>
                  <TableHead>失败</TableHead>
                  <TableHead className="text-right">错误明细</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(logsQuery.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{formatUtcDateTime(row.created_at)}</TableCell>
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
                          {downloadingImportId === row.id ? '下载中...' : '下载'}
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
                      暂无导入记录
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
          {downloadError ? <p className="mt-3 text-sm text-rose-600">{downloadError}</p> : null}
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
              <TableHead>行号</TableHead>
              <TableHead>名称</TableHead>
              <TableHead>动作</TableHead>
              <TableHead>错误</TableHead>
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
            <TableHead>行号</TableHead>
            <TableHead>名称</TableHead>
            <TableHead>动作</TableHead>
            <TableHead>错误</TableHead>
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
