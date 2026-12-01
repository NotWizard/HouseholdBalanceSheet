import type {
  HbsDesktopUpdateState,
  HbsDesktopUpdateStatus,
} from '../../config/runtime';

export type DesktopUpdateClickAction =
  | 'open-install-dialog'
  | 'check-for-updates'
  | 'download-update'
  | 'none';

export function normalizeUpdateState(
  payload: unknown
): HbsDesktopUpdateState | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const rawState = payload as Partial<HbsDesktopUpdateState> & {
    downloadedBytes?: number | null;
    totalBytes?: number | null;
    error?: string | null;
  };
  const state = rawState as Partial<HbsDesktopUpdateState>;
  if (!state.status || !['idle', 'checking', 'available', 'downloading', 'downloaded', 'preparing', 'installing', 'error'].includes(state.status)) {
    return null;
  }
  for (const field of ['latestVersion','currentVersion','releaseTitle','publishedAt','downloadedFilePath',
    'downloadedAt','lastKnownLatestVersion','errorMessage','error','releaseUrl'] as const) {
    if (rawState[field] != null && typeof rawState[field] !== 'string') return null;
  }
  for (const n of [state.progress, rawState.downloadedBytes, rawState.totalBytes, state.lastCheckedAt,
    state.lastSuccessfulCheckAt, state.lastNetworkErrorAt]) {
    if (n != null && (typeof n !== 'number' || !Number.isFinite(n) || n < 0)) return null;
  }
  if (state.errorKind != null && !['network','download','validation','install'].includes(state.errorKind)) return null;

  const fallbackProgress =
    typeof rawState.downloadedBytes === 'number' &&
    typeof rawState.totalBytes === 'number' &&
    rawState.totalBytes > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round((rawState.downloadedBytes / rawState.totalBytes) * 100)
          )
        )
      : null;

  return {
    ...state,
    ...(state.releaseUrl && !/^https:\/\/github\.com\/NotWizard\/HouseholdBalanceSheet\/releases(?:\/|$)/i.test(state.releaseUrl)
      ? { releaseUrl: null } : {}),
    progress: state.progress == null ? fallbackProgress : Math.min(100, Math.round(state.progress)),
    errorMessage: state.errorMessage ?? rawState.error ?? null,
  } as HbsDesktopUpdateState;
}


export function shouldShowDesktopUpdateEntry(
  status: HbsDesktopUpdateStatus
): boolean {
  // 仅在用户需要操作的状态才显示左下角入口：
  // - downloaded：下载完成、等待用户点击触发安装确认
  // - preparing/installing：用户已点过安装、显示进行中状态
  // - error：让用户能重试
  // available / downloading 阶段属于"后台静默"，不打扰用户。
  return (
    status === 'downloaded' ||
    status === 'preparing' ||
    status === 'installing' ||
    status === 'error'
  );
}

export function isDesktopUpdateBusy(status: HbsDesktopUpdateStatus): boolean {
  return (
    status === 'downloading' ||
    status === 'preparing' ||
    status === 'installing'
  );
}


export function resolveDesktopUpdateClickAction(
  state: Pick<
    HbsDesktopUpdateState,
    'status' | 'downloadedFilePath' | 'errorKind'
  > | null | undefined
): DesktopUpdateClickAction {
  const status = state?.status ?? 'idle';
  if (status === 'downloaded') {
    return 'open-install-dialog';
  }
  if (status === 'error') {
    if (state?.errorKind === 'download') {
      return 'download-update';
    }
    if (state?.errorKind === 'validation') {
      return 'check-for-updates';
    }
    if (state?.errorKind === 'install') {
      return state.downloadedFilePath
        ? 'open-install-dialog'
        : 'check-for-updates';
    }
    return state?.downloadedFilePath
      ? 'open-install-dialog'
      : 'check-for-updates';
  }
  return 'none';
}

export function resolveDesktopUpdateSettingsAction(
  state: Pick<
    HbsDesktopUpdateState,
    'status' | 'downloadedFilePath' | 'errorKind'
  > | null | undefined
): DesktopUpdateClickAction {
  const status = state?.status ?? 'idle';
  if (status === 'idle') {
    return 'check-for-updates';
  }
  if (status === 'available') {
    return 'download-update';
  }
  return resolveDesktopUpdateClickAction(state);
}

export function shouldReuseRecentUpdateCheck(
  state: Pick<HbsDesktopUpdateState, 'lastCheckedAt'> | null | undefined,
  now: number
): boolean {
  return (
    typeof state?.lastCheckedAt === 'number' &&
    now - state.lastCheckedAt >= 0 &&
    now - state.lastCheckedAt < 60_000
  );
}

export function didLatestUpdateCheckFail(
  state: Pick<
    HbsDesktopUpdateState,
    'lastCheckedAt' | 'lastSuccessfulCheckAt' | 'lastNetworkErrorAt'
  > | null | undefined
): boolean {
  return (
    typeof state?.lastCheckedAt === 'number' &&
    state.lastNetworkErrorAt === state.lastCheckedAt &&
    (state.lastSuccessfulCheckAt ?? 0) < state.lastCheckedAt
  );
}
