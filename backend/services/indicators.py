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


def compute_atr(bars: list[dict], period: int = 14) -> list[dict]:
    high = pd.Series([b["high"] for b in bars])
    low = pd.Series([b["low"] for b in bars])
    close = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    return _strip(ta.atr(high, low, close, length=period), times)


def compute_stoch(bars: list[dict], k: int = 14, d: int = 3) -> list[dict]:
    high = pd.Series([b["high"] for b in bars])
    low = pd.Series([b["low"] for b in bars])
    close = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    df = ta.stoch(high, low, close, k=k, d=d)
    if df is None or df.empty:
        return []
    k_col = next((c for c in df.columns if c.startswith("STOCHk")), None)
    d_col = next((c for c in df.columns if c.startswith("STOCHd")), None)
    if not k_col or not d_col:
        return []
    result = []
    for t, (_, row) in zip(times, df.iterrows()):
        kv, dv = row[k_col], row[d_col]
        if pd.notna(kv) and pd.notna(dv):
            result.append({"time": t, "k": round(float(kv), 4), "d": round(float(dv), 4)})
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


def compute_adx(bars: list[dict], period: int = 14) -> list[dict]:
    high = pd.Series([b["high"] for b in bars])
    low = pd.Series([b["low"] for b in bars])
    close = pd.Series([b["close"] for b in bars])
    times = [b["time"] for b in bars]
    df = ta.adx(high, low, close, length=period)
    if df is None or df.empty:
        return []
    adx_col = next((c for c in df.columns if c.startswith("ADX_")), None)
    dmp_col = next((c for c in df.columns if c.startswith("DMP_")), None)
    dmn_col = next((c for c in df.columns if c.startswith("DMN_")), None)
    if not adx_col or not dmp_col or not dmn_col:
        return []
    result = []
    for t, (_, row) in zip(times, df.iterrows()):
        a, p, n = row[adx_col], row[dmp_col], row[dmn_col]
        if pd.notna(a) and pd.notna(p) and pd.notna(n):
            result.append({"time": t, "adx": round(float(a), 4), "plus_di": round(float(p), 4), "minus_di": round(float(n), 4)})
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


def compute_combined_signal(bars: list[dict]) -> list[dict]:
    """EMA(12/26) cross + RSI(14) momentum + MACD(12/26/9) combined signal.
    Emits buy/sell on state transitions; ≥2 of 3 conditions must align."""
    closes = pd.Series([b["close"] for b in bars])
    times  = [b["time"] for b in bars]
    prices = [b["close"] for b in bars]

    ema12_s = ta.ema(closes, length=12)
    ema26_s = ta.ema(closes, length=26)
    rsi_s   = ta.rsi(closes, length=14)
    macd_df = ta.macd(closes, fast=12, slow=26, signal=9)
    if macd_df is None or macd_df.empty:
        return []

    macd_col   = next((c for c in macd_df.columns if c.startswith("MACD_")), None)
    signal_col = next((c for c in macd_df.columns if c.startswith("MACDs")), None)
    if not macd_col or not signal_col:
        return []

    e12_vals    = ema12_s.tolist()
    e26_vals    = ema26_s.tolist()
    rsi_vals    = rsi_s.tolist()
    macd_vals   = macd_df[macd_col].tolist()
    signal_vals = macd_df[signal_col].tolist()

    result    = []
    cur_state = None

    for t, price, e12, e26, rsi, m, s in zip(
        times, prices, e12_vals, e26_vals, rsi_vals, macd_vals, signal_vals,
    ):
        if any(pd.isna(v) for v in (e12, e26, rsi, m, s)):
            continue
        fe12, fe26, frsi, fm, fs = float(e12), float(e26), float(rsi), float(m), float(s)

        bull = int(fe12 > fe26) + int(50 < frsi < 70) + int(fm > fs)
        bear = int(fe12 < fe26) + int(frsi < 50 or frsi > 70) + int(fm < fs)

        if bull >= 2 and cur_state != "buy":
            result.append({"time": t, "buysell": "buy",  "strength": bull,  "price": round(float(price), 4)})
            cur_state = "buy"
        elif bear >= 2 and cur_state != "sell":
            result.append({"time": t, "buysell": "sell", "strength": bear,  "price": round(float(price), 4)})
            cur_state = "sell"
        elif bull < 2 and bear < 2:
            cur_state = "neutral"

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
            elif ind == "atr":
                result[ind] = compute_atr(bars)
            elif ind == "stoch":
                result[ind] = compute_stoch(bars)
            elif ind == "stochrsi":
                result[ind] = compute_stochrsi(bars)
            elif ind == "adx":
                result[ind] = compute_adx(bars)
            elif ind == "buysell":
                result[ind] = compute_buysell(bars)
            elif ind == "signal_combined":
                result[ind] = compute_combined_signal(bars)
        except Exception:
            result[ind] = []
    return result
