import time

from fastapi import APIRouter, HTTPException, Query

from services.cache import TTLCache
from services.indicators import compute_ema
from services.yahoo import fetch_ohlcv

router = APIRouter()

_cache = TTLCache(max_entries=512)
_TTL = 600  # 10-minute cache


# ── Algorithmic computation ───────────────────────────────────────────────────

def _compute_pivot_points(bars: list[dict]) -> dict:
    """Classic pivot points from the last bar."""
    if not bars:
        return {}
    b = bars[-1]
    H, L, C = b["high"], b["low"], b["close"]
    PP = (H + L + C) / 3
    return {
        "PP":  round(PP, 4),
        "R1": round(2 * PP - L, 4),
        "R2": round(PP + (H - L), 4),
        "R3": round(H + 2 * (H - L), 4),
        "S1": round(2 * PP - H, 4),
        "S2": round(PP - (H - L), 4),
        "S3": round(L - 2 * (H - L), 4),
    }


def _find_swing_levels(
    bars: list[dict], window: int = 10, n: int = 5
) -> tuple[list[float], list[float]]:
    """Local extrema over rolling window — swing highs and swing lows."""
    highs = [b["high"] for b in bars]
    lows  = [b["low"]  for b in bars]
    swing_highs: list[float] = []
    swing_lows:  list[float] = []
    for i in range(window, len(bars) - window):
        if highs[i] == max(highs[i - window: i + window + 1]):
            swing_highs.append(round(highs[i], 4))
        if lows[i] == min(lows[i - window: i + window + 1]):
            swing_lows.append(round(lows[i], 4))
    seen_h: set[float] = set()
    seen_l: set[float] = set()
    unique_highs = [h for h in reversed(swing_highs) if not (h in seen_h or seen_h.add(h))][:n]  # type: ignore[func-returns-value]
    unique_lows  = [l for l in reversed(swing_lows)  if not (l in seen_l  or seen_l.add(l))][:n]  # type: ignore[func-returns-value]
    return unique_highs, unique_lows


def _compute_volume_profile(
    bars: list[dict], buckets: int = 50, top_n: int = 3
) -> list[float]:
    """High Volume Nodes — price buckets with the most accumulated volume."""
    if not bars:
        return []
    price_min = min(b["low"]  for b in bars)
    price_max = max(b["high"] for b in bars)
    if price_max <= price_min:
        return []
    bucket_size = (price_max - price_min) / buckets
    vol_profile = [0.0] * buckets
    for b in bars:
        bar_range = b["high"] - b["low"]
        if bar_range <= 0:
            idx = min(int((b["close"] - price_min) / bucket_size), buckets - 1)
            vol_profile[idx] += b["volume"]
        else:
            lo = max(0, min(int((b["low"]  - price_min) / bucket_size), buckets - 1))
            hi = max(0, min(int((b["high"] - price_min) / bucket_size), buckets - 1))
            n_b = hi - lo + 1
            vol_per = b["volume"] / n_b
            for i in range(lo, hi + 1):
                vol_profile[i] += vol_per
    sorted_idx = sorted(range(buckets), key=lambda i: vol_profile[i], reverse=True)
    hvns = sorted([round(price_min + (i + 0.5) * bucket_size, 2) for i in sorted_idx[:top_n]])
    return hvns


# ── Rule-based synthesis ──────────────────────────────────────────────────────

def _make_note(types: list[str]) -> str:
    """Short confluence description from contributing method tags."""
    parts: list[str] = []
    pivot_tags = [t.replace("pivot_", "").upper() for t in types if t.startswith("pivot_")]
    if pivot_tags:
        parts.append(f"Pivot {'/'.join(pivot_tags)}")
    if "swing_high" in types:
        parts.append("swing high")
    if "swing_low" in types:
        parts.append("swing low")
    if "hvn" in types:
        parts.append("high-volume node")
    ema_tags = [t.upper() for t in types if t.startswith("ema")]
    if ema_tags:
        parts.append(" + ".join(ema_tags))
    if len(parts) >= 3:
        return f"Triple confluence: {', '.join(parts[:3])}"
    if len(parts) == 2:
        return f"{parts[0]} + {parts[1]} confluence"
    if parts:
        return f"{parts[0]} level"
    return "Algorithmic level"


def _cluster_candidates(
    candidates: list[tuple[float, str]], threshold: float = 0.005
) -> list[dict]:
    """Merge price candidates within threshold% of each other, score by confluence."""
    if not candidates:
        return []
    sorted_cands = sorted(candidates, key=lambda x: x[0])
    groups: list[list[tuple[float, str]]] = []
    current: list[tuple[float, str]] = [sorted_cands[0]]
    for price, tag in sorted_cands[1:]:
        if abs(price - current[0][0]) / current[0][0] <= threshold:
            current.append((price, tag))
        else:
            groups.append(current)
            current = [(price, tag)]
    groups.append(current)

    result = []
    for grp in groups:
        avg = round(sum(p for p, _ in grp) / len(grp), 2)
        types = list(dict.fromkeys(t for _, t in grp))  # ordered deduplicate
        unique_methods = len(set(types))
        strength = "STRONG" if unique_methods >= 2 else ("MODERATE" if len(grp) >= 2 else "WEAK")
        result.append({
            "price": avg,
            "strength": strength,
            "types": types,
            "note": _make_note(types),
        })
    return result


def _key_observation(
    cur_price: float,
    bias: str,
    resistance: list[dict],
    support: list[dict],
    pivots: dict,
) -> str:
    pp = pivots.get("PP", cur_price)
    if bias == "BULLISH":
        if support:
            s = support[0]["price"]
            pct = (cur_price - s) / cur_price * 100
            return f"Bullish structure — nearest support at ${s:.2f} ({pct:.1f}% below current price)."
        return f"Bullish — price above pivot ${pp:.2f} and major EMAs; watch for resistance breaks."
    if bias == "BEARISH":
        if resistance:
            r = resistance[0]["price"]
            pct = (r - cur_price) / cur_price * 100
            return f"Bearish structure — nearest resistance at ${r:.2f} ({pct:.1f}% above current price)."
        return f"Bearish — price below pivot ${pp:.2f} and major EMAs; watch for support holds."
    if resistance and support:
        return (f"Neutral — rangebound between support ${support[0]['price']:.2f}"
                f" and resistance ${resistance[0]['price']:.2f}.")
    return f"Neutral bias near pivot ${pp:.2f}; awaiting directional catalyst."


def _synthesize(
    cur_price: float,
    pivots: dict,
    swing_highs: list[float],
    swing_lows: list[float],
    hvns: list[float],
    ema20: float | None,
    ema50: float | None,
    ema200: float | None,
) -> dict:
    """Pure rule-based S/R synthesis — no external API required."""
    # Build flat candidate list
    candidates: list[tuple[float, str]] = []
    for k, v in pivots.items():
        candidates.append((v, f"pivot_{k.lower()}"))
    for h in swing_highs:
        candidates.append((h, "swing_high"))
    for lo in swing_lows:
        candidates.append((lo, "swing_low"))
    for h in hvns:
        candidates.append((h, "hvn"))
    if ema20:
        candidates.append((ema20, "ema20"))
    if ema50:
        candidates.append((ema50, "ema50"))
    if ema200:
        candidates.append((ema200, "ema200"))

    # Exclude levels within 0.1% of current price (too close to be actionable)
    margin = cur_price * 0.001
    above = [(p, t) for p, t in candidates if p > cur_price + margin]
    below = [(p, t) for p, t in candidates if p < cur_price - margin]

    resistance = sorted(_cluster_candidates(above), key=lambda x: x["price"])[:3]
    support    = sorted(_cluster_candidates(below), key=lambda x: x["price"], reverse=True)[:3]

    # Bias: count how many key references price is above
    pp = pivots.get("PP", cur_price)
    bull_score = sum([
        cur_price > pp,
        bool(ema20  and cur_price > ema20),
        bool(ema50  and cur_price > ema50),
        bool(ema200 and cur_price > ema200),
    ])
    bias = "BULLISH" if bull_score >= 3 else ("BEARISH" if bull_score <= 1 else "NEUTRAL")

    return {
        "support_levels":    support,
        "resistance_levels": resistance,
        "bias":              bias,
        "key_observation":   _key_observation(cur_price, bias, resistance, support, pivots),
    }


# ── Endpoint ──────────────────────────────────────────────────────────────────

@router.get("/sr-analysis")
def get_sr_analysis(
    symbol: str = Query(..., description="Ticker symbol"),
    period: str = Query("1y"),
    interval: str = Query("1d"),
):
    key = f"{symbol.upper()}:{period}:{interval}"
    cached = _cache.get(key)
    if cached is not None:
        return cached

    sym = symbol.upper()
    bars = fetch_ohlcv(sym, period, interval)
    if not bars:
        raise HTTPException(status_code=404, detail=f"No data for {symbol}")

    cur_price = bars[-1]["close"]

    pivots                   = _compute_pivot_points(bars)
    swing_highs, swing_lows  = _find_swing_levels(bars, window=10, n=5)
    hvns                     = _compute_volume_profile(bars, buckets=50, top_n=3)

    ema20_data  = compute_ema(bars, 20)
    ema50_data  = compute_ema(bars, 50)
    ema200_data = compute_ema(bars, 200)
    ema20  = ema20_data[-1]["value"]  if ema20_data  else None
    ema50  = ema50_data[-1]["value"]  if ema50_data  else None
    ema200 = ema200_data[-1]["value"] if ema200_data else None

    analysis = _synthesize(cur_price, pivots, swing_highs, swing_lows, hvns, ema20, ema50, ema200)

    result = {
        "symbol":       sym,
        "current_price": cur_price,
        **analysis,
        "generated_at": int(time.time()),
    }
    _cache.set(key, result, _TTL)
    return result
