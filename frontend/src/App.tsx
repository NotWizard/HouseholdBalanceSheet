import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { AppErrorBoundary } from './components/layout/AppErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { shellCopy } from './content/shell';

const OverviewPage = lazy(() => import('./pages/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const EntryPage = lazy(() => import('./pages/EntryPage').then((module) => ({ default: module.EntryPage })));
const MembersPage = lazy(() => import('./pages/MembersPage').then((module) => ({ default: module.MembersPage })));
const ImportPage = lazy(() => import('./pages/ImportPage').then((module) => ({ default: module.ImportPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const CashflowPage = lazy(() => import('./pages/CashflowPage').then(module => ({default:module.CashflowPage})));

function RouteFallback() {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
      {shellCopy.loading}
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  return (
    <AppErrorBoundary>
      <AppShell>
        <AppErrorBoundary key={pathname}>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/entry" element={<EntryPage />} />
              <Route path="/members" element={<MembersPage />} />
              <Route path="/import" element={<ImportPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/cashflow" element={<CashflowPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AppErrorBoundary>
      </AppShell>
    </AppErrorBoundary>
  );
}
