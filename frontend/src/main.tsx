import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';

import App from './App';
import { ROUTER_FUTURE_FLAGS, resolveRouterKind } from './app/routerConfig';
import { isDesktopRuntime } from './config/runtime';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import './styles/workspace.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const Router =
  resolveRouterKind(isDesktopRuntime()) === 'hash' ? HashRouter : BrowserRouter;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Router
        future={ROUTER_FUTURE_FLAGS}
      >
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </Router>
    </QueryClientProvider>
  </React.StrictMode>
);
