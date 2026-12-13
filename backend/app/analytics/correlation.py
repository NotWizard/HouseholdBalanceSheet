import math


def _pearson(x: list[float], y: list[float]) -> float | None:
    n = len(x)
    if n != len(y) or n < 2:
        return None
    mean_x = sum(x) / n
    mean_y = sum(y) / n
    cx = [a - mean_x for a in x]
    cy = [b - mean_y for b in y]
    var_x = math.sumprod(cx, cx)
    var_y = math.sumprod(cy, cy)
    if var_x <= 0.0 or var_y <= 0.0:
        return None
    return math.sumprod(cx, cy) / math.sqrt(var_x * var_y)


def compute_correlation(asset_series: dict[str, list[float | None]]) -> dict:
    assets = sorted(asset_series.keys())
    k = len(assets)
    returns_per_asset: list[list[float]] = [_returns_with_nan(asset_series[name]) for name in assets]

    # 对不含 NaN 的完整序列预中心化并预计算 L2 范数，内层退化为一次 C 级 math.sumprod 点积；
    # 同时利用相关矩阵对称性仅计算上三角 (j > i)，总计算量再减半。
    centered: list[list[float] | None] = [None] * k
    norms: list[float] = [0.0] * k
    for i, ret in enumerate(returns_per_asset):
        n = len(ret)
        if n >= 2 and not any(math.isnan(v) for v in ret):
            mean = sum(ret) / n
            c = [v - mean for v in ret]
            var = math.sumprod(c, c)
            centered[i] = c
            norms[i] = math.sqrt(var) if var > 0.0 else 0.0

    matrix: list[list[float | None]] = [[None] * k for _ in range(k)]
    for i in range(k):
        matrix[i][i] = 1.0
        ci = centered[i]
        ni = norms[i]
        ret_i = returns_per_asset[i]
        for j in range(i + 1, k):
            cj = centered[j]
            if ci is not None and cj is not None:
                nj = norms[j]
                val = None if (ni <= 0.0 or nj <= 0.0) else math.sumprod(ci, cj) / (ni * nj)
            else:
                aligned_a, aligned_b = _align_non_nan(ret_i, returns_per_asset[j])
                val = _pearson(aligned_a, aligned_b) if len(aligned_a) >= 2 else None
            matrix[i][j] = val
            matrix[j][i] = val

    return {"assets": assets, "matrix": matrix}


def _returns_with_nan(values: list[float | None]) -> list[float]:
    """与 `_returns` 同语义但 None / 非正 prev 位输出 NaN 占位，保留索引对齐。

    输出长度 = len(values) - 1。位置 i 对应 values[i] / values[i-1] - 1。
    """
    nan = float("nan")
    result: list[float] = []
    for i in range(1, len(values)):
        prev = values[i - 1]
        curr = values[i]
        if prev is None or curr is None:
            result.append(nan)
            continue
        prev_f = float(prev)
        if prev_f <= 0.0:
            result.append(nan)
            continue
        result.append((float(curr) / prev_f) - 1.0)
    return result


def _align_non_nan(a: list[float], b: list[float]) -> tuple[list[float], list[float]]:
    aa: list[float] = []
    bb: list[float] = []
    isnan = math.isnan
    for av, bv in zip(a, b):
        if isnan(av) or isnan(bv):
            continue
        aa.append(av)
        bb.append(bv)
    return aa, bb
