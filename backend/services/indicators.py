import pandas as pd
import pandas_ta as ta


def _strip(series: pd.Series, times: list[int]) -> list[dict]:
    """Align a pandas Series with original Unix timestamps, dropping NaN rows."""
    result = []
    for t, v in zip(times, series):
        if pd.notna(v):
            result.append({"time": t, "value": round(float(v), 4)})
    return result


def compute_ema(bars: list[dict], period: int = 20) -> list[dict]:
    closes = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    return _strip(ta.ema(closes, length=period), times)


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


def compute_stochrsi(bars: list[dict], rsi_period: int = 14, k: int = 3, d: int = 3) -> list[dict]:
    """Stochastic applied to RSI values. Returns %K and %D scaled 0–100."""
    closes = pd.Series([b["close"] for b in bars])
    times  = [b["time"] for b in bars]
    df = ta.stochrsi(closes, length=rsi_period, rsi_length=rsi_period, k=k, d=d)
    if df is None or df.empty:
        return []
    k_col = next((c for c in df.columns if c.startswith("STOCHRSIk")), None)
    d_col = next((c for c in df.columns if c.startswith("STOCHRSId")), None)
    if not k_col or not d_col:
        return []
    result = []
    for t, (_, row) in zip(times, df.iterrows()):
        kv, dv = row[k_col], row[d_col]
        if pd.notna(kv) and pd.notna(dv):
            result.append({"time": t, "k": round(float(kv), 4), "d": round(float(dv), 4)})
    return result


def compute_buysell(bars: list[dict]) -> list[dict]:
    """MACD signal-line crossover: BUY when MACD crosses above its signal line, SELL when below."""
    closes  = pd.Series([b["close"] for b in bars])
    times   = [b["time"] for b in bars]
    prices  = [b["close"] for b in bars]

    macd_df = ta.macd(closes, fast=12, slow=26, signal=9)
    if macd_df is None or macd_df.empty:
        return []

    macd_col   = next((c for c in macd_df.columns if c.startswith("MACD_")), None)
    signal_col = next((c for c in macd_df.columns if c.startswith("MACDs")), None)
    if not macd_col or not signal_col:
        return []

    macd_vals   = macd_df[macd_col].tolist()
    signal_vals = macd_df[signal_col].tolist()

    result   = []
    prev_m   = None
    prev_s   = None
    for t, price, m, s in zip(times, prices, macd_vals, signal_vals):
        if pd.isna(m) or pd.isna(s):
            prev_m = prev_s = None
            continue
        fm, fs = float(m), float(s)
        if prev_m is not None and prev_s is not None:
            if prev_m <= prev_s and fm > fs:                       # MACD crossed above signal
                result.append({"time": t, "buysell": "buy",  "price": round(float(price), 4)})
            elif prev_m >= prev_s and fm < fs:                     # MACD crossed below signal
                result.append({"time": t, "buysell": "sell", "price": round(float(price), 4)})
        prev_m, prev_s = fm, fs
    return result


def compute_indicators(bars: list[dict], indicators: list[str]) -> dict:
    result: dict = {}
    for ind in indicators:
        ind = ind.strip().lower()
        try:
            if ind.startswith("ema_"):
                result[ind] = compute_ema(bars, int(ind.split("_")[1]))
            elif ind == "rsi":
                result[ind] = compute_rsi(bars)
            elif ind == "macd":
                result[ind] = compute_macd(bars)
            elif ind == "stochrsi":
                result[ind] = compute_stochrsi(bars)
            elif ind == "buysell":
                result[ind] = compute_buysell(bars)
        except Exception:
            result[ind] = []
    return result
