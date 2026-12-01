import type { HbsDesktopUpdateState } from '../config/runtime';

export const updateCopy = {
  title: '软件更新', lastCheck: '最近检查', published: '发布于', notes: '查看官方发布说明',
  progress: '更新下载进度', downloading: '正在下载…', completed: (percent: number) => `已完成 ${percent}%`,
  release: (version: string) => `${version} 更新`,
  confirm: '确认升级到新版本', later: '稍后再说', restart: '立即升级并重启',
  confirmBody: '应用会关闭并重新打开，新版本将继续使用本机账本。',
  ready: (version?: string | null) => `新版本${version ? ' ' + formatVersion(version) : ''} 已下载完成，是否立即升级？`,
  unavailable: '暂时无法读取桌面更新状态，请重试。',
  checkFailed: '暂时无法检查更新，请检查网络连接后重试。',
  downloadFailed: '下载更新失败，请重试。', installFailed: '安装更新失败，请重试。',
};

export function formatVersion(version?: string | null): string {
  return version ? `v${version.replace(/^v/, '')}` : '未知';
}

export function formatUpdateDate(value: number | string | null | undefined, timeZone?: string) {
  if (value == null || !timeZone) return null;
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return null;
  return new Intl.DateTimeFormat('zh-CN', typeof value === 'number' ?
    { timeZone, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' } :
    { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

export function formatUpdateDownloadProgress(progress?: number | null): string {
  if (typeof progress !== 'number' || Number.isNaN(progress)) {
    return '下载中...';
  }
  const bounded = Math.min(100, Math.max(0, Math.round(progress)));
  return `下载中 ${bounded}%`;
}

export function getDesktopUpdateButtonLabel(
  state: Pick<
    HbsDesktopUpdateState,
    'status' | 'progress' | 'errorKind'
  > | null | undefined
): string {
  const status = state?.status ?? 'idle';
  if (status === 'available') {
    return '有可用更新';
  }
  if (status === 'downloading') {
    return formatUpdateDownloadProgress(state?.progress);
  }
  if (status === 'downloaded') {
    return '立即安装更新';
  }
  if (status === 'preparing') {
    return '准备安装中';
  }
  if (status === 'installing') {
    return '安装进行中';
  }
  if (status === 'error') {
    // 按 errorKind 细分文案，让用户一眼看懂失败发生在哪一步。
    // 防御性处理：按当前设计网络错误不会进入 error status，但保留该分支
    // 兼容升级过程中残留的旧 state.json 与未来可能的新错误来源。
    if (state?.errorKind === 'download') {
      return '下载失败，重试';
    }
    if (state?.errorKind === 'validation') {
      return '更新包校验失败，重试';
    }
    if (state?.errorKind === 'install') {
      return '安装失败，重试';
    }
    if (state?.errorKind === 'network') {
      return '检查更新暂时不可用';
    }
    return '更新失败，重试';
  }
  return '检查更新';
}

export function getDesktopUpdateSettingsButtonLabel(
  state: Pick<
    HbsDesktopUpdateState,
    'status' | 'progress' | 'errorKind'
  > | null | undefined
): string {
  const status = state?.status ?? 'idle';
  if (status === 'checking') {
    return '检查中';
  }
  if (status === 'available') {
    return '下载更新';
  }
  if (status === 'downloading') {
    return formatUpdateDownloadProgress(state?.progress);
  }
  if (status === 'downloaded') {
    return '安装并重启';
  }
  if (status === 'preparing') {
    return '准备安装中';
  }
  if (status === 'installing') {
    return '安装进行中';
  }
  if (status === 'error') {
    if (state?.errorKind === 'download') {
      return '重新下载';
    }
    if (state?.errorKind === 'install') {
      return '重试安装';
    }
    return '重新检查';
  }
  return '检查更新';
}

export function getStatusCopy(state: HbsDesktopUpdateState | null) {
  const status = state?.status ?? 'idle';
  const targetVersion = formatVersion(state?.latestVersion);

  if (!state) {
    return {
      title: '正在读取更新状态…',
      description: '请稍候。',
    };
  }
  if (status === 'checking') {
    return {
      title: '正在检查更新…',
      description: '正在连接更新服务。',
    };
  }
  if (status === 'available') {
    return {
      title: `发现新版本 ${targetVersion}`,
      description: `当前版本 ${formatVersion(state.currentVersion)}`,
    };
  }
  if (status === 'downloading') {
    return {
      title: `正在下载 ${targetVersion}`,
      description: '下载完成并通过安全校验后即可安装。',
    };
  }
  if (status === 'downloaded') {
    return {
      title: `${targetVersion} 已准备好`,
      description: '安装时应用将关闭并自动重新打开。',
    };
  }
  if (status === 'preparing') {
    return {
      title: '正在准备安装…',
      description: '正在解压并校验更新包。',
    };
  }
  if (status === 'installing') {
    return {
      title: '正在安装更新…',
      description: '应用即将关闭并重新打开。',
    };
  }
  if (status === 'error') {
    return {
      title: '更新操作未完成',
      description: state.errorMessage ?? '请重试。',
    };
  }
  if (
    typeof state.lastSuccessfulCheckAt === 'number' &&
    state.lastKnownLatestVersion === null
  ) {
    return {
      title: `当前已是最新版 ${formatVersion(state.currentVersion)}`,
      description: '没有发现新的正式版本。',
    };
  }
  return {
    title: '随时检查软件更新',
    description: `当前版本 ${formatVersion(state.currentVersion)}`,
  };
}
