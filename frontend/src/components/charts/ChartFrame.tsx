import { analysisCopy } from '../../content/analytics.ts';
import { Component, Suspense, useState, type ReactNode } from 'react';

class DrawingBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <p role="status" className="p-4 text-sm text-muted-foreground">{analysisCopy.canvasFailed}</p>
      : this.props.children;
  }
}

export function ChartFrame({ title, columns, rows, height = 360, children, additionalData }: {
  title: string;
  columns: string[];
  rows: () => Array<Array<string | number>>;
  height?: number;
  children: ReactNode;
  additionalData?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return <figure className="min-w-0 space-y-2">
    <DrawingBoundary>
      <Suspense fallback={<div role="status" className="grid place-content-center text-sm text-muted-foreground" style={{ minHeight: height }}>{analysisCopy.drawing}</div>}>
        {children}
      </Suspense>
    </DrawingBoundary>
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer rounded py-2 text-xs font-medium text-accent-foreground">{title}{analysisCopy.table}</summary>
      {open && <div role="region" aria-label={title + analysisCopy.data} tabIndex={0} className="max-h-80 overflow-auto rounded-md border">
        <table aria-label={title} className="w-full text-left text-sm tabular-nums">
          <thead className="sticky top-0 bg-secondary text-secondary-foreground"><tr>{columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-2">{c}</th>)}</tr></thead>
          <tbody>{rows().map((row, i) => <tr key={i} className="border-t">{row.map((cell, j) => j === 0
            ? <th scope="row" key={j} className="break-words px-3 py-2 font-medium">{cell}</th>
            : <td key={j} className="px-3 py-2">{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>}
      {open && additionalData}
    </details>
  </figure>;
}
