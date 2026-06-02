import pandas as pd
import pandas_ta as ta


def _strip(series: pd.Series, times: list[int]) -> list[dict]:
    """Align a pandas Series with original Unix timestamps, dropping NaN rows."""
    result = []
    for t, v in zip(times, series):
        if pd.notna(v):
            result.append({"time": t, "value": round(float(v), 4)})
    return result


def compute_sma(bars: list[dict], period: int = 20) -> list[dict]:
    closes = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    return _strip(ta.sma(closes, length=period), times)


def compute_ema(bars: list[dict], period: int = 20) -> list[dict]:
    closes = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    return _strip(ta.ema(closes, length=period), times)


def compute_bbands(bars: list[dict], period: int = 20, std: float = 2.0) -> list[dict]:
    closes = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    bb = ta.bbands(closes, length=period, std=std)
    if bb is None or bb.empty:
        return []

    upper_col = next((c for c in bb.columns if c.startswith("BBU")), None)
    mid_col   = next((c for c in bb.columns if c.startswith("BBM")), None)
    lower_col = next((c for c in bb.columns if c.startswith("BBL")), None)
    if not all([upper_col, mid_col, lower_col]):
        return []

    result = []
    for t, (_, row) in zip(times, bb.iterrows()):
        u, m, l = row[upper_col], row[mid_col], row[lower_col]
        if pd.notna(u) and pd.notna(m) and pd.notna(l):
            result.append({
                "time": t,
                "upper": round(float(u), 4),
                "middle": round(float(m), 4),
                "lower": round(float(l), 4),
            })
    return result


def compute_rsi(bars: list[dict], period: int = 14) -> list[dict]:
    closes = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    return _strip(ta.rsi(closes, length=period), times)


def compute_macd(
    bars: list[dict], fast: int = 12, slow: int = 26, signal: int = 9
) -> list[dict]:
    closes = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    macd_df = ta.macd(closes, fast=fast, slow=slow, signal=signal)
    if macd_df is None or macd_df.empty:
        return []

    # pandas-ta names columns deterministically: MACD_{fast}_{slow}_{signal},
    # MACDh_{fast}_{slow}_{signal}, MACDs_{fast}_{slow}_{signal}
    suffix = f"{fast}_{slow}_{signal}"
    macd_col   = f"MACD_{suffix}"
    hist_col   = f"MACDh_{suffix}"
    signal_col = f"MACDs_{suffix}"

    if not all(c in macd_df.columns for c in [macd_col, hist_col, signal_col]):
        return []

    result = []
    for t, (_, row) in zip(times, macd_df.iterrows()):
        m, s, h = row[macd_col], row[signal_col], row[hist_col]
        if pd.notna(m) and pd.notna(s) and pd.notna(h):
            result.append({
                "time": t,
                "macd": round(float(m), 4),
                "signal": round(float(s), 4),
                "histogram": round(float(h), 4),
            })
    return result


def compute_vwap(bars: list[dict]) -> list[dict]:
    """Cumulative VWAP over the loaded period using typical price × volume."""
    result = []
    cum_tpv = 0.0
    cum_vol = 0.0
    for b in bars:
        tp = (b["high"] + b["low"] + b["close"]) / 3
        cum_tpv += tp * b["volume"]
        cum_vol += b["volume"]
        if cum_vol > 0:
            result.append({"time": b["time"], "value": round(cum_tpv / cum_vol, 4)})
    return result


def compute_indicators(bars: list[dict], indicators: list[str]) -> dict:
    result: dict = {}
    for ind in indicators:
        ind = ind.strip().lower()
        try:
            if ind.startswith("sma_"):
                result[ind] = compute_sma(bars, int(ind.split("_")[1]))
            elif ind.startswith("ema_"):
                result[ind] = compute_ema(bars, int(ind.split("_")[1]))
            elif ind == "bbands":
                result[ind] = compute_bbands(bars)
            elif ind == "rsi":
                result[ind] = compute_rsi(bars)
            elif ind == "macd":
                result[ind] = compute_macd(bars)
            elif ind == "vwap":
                result[ind] = compute_vwap(bars)
        except Exception:
            result[ind] = []
    return result
