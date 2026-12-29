"""Shared bounded TTL cache for the per-module in-memory caches."""
import threading
import time
from typing import Any

# Sentinel distinguishing "not cached" from a cached None value.
MISS = object()


class TTLCache:
    """Thread-safe TTL cache with a hard size bound.

    Replacement for the ad-hoc `dict[key, (expires_at, value)]` caches:
    expired entries are evicted on read and swept when the cache is full,
    so a long-running process no longer accumulates dead keys.
    """

    def __init__(self, max_entries: int = 1024) -> None:
        self._data: dict[Any, tuple[float, Any]] = {}
        self._max = max_entries
        self._lock = threading.Lock()

    def get(self, key: Any, default: Any = None) -> Any:
        with self._lock:
            entry = self._data.get(key)
            if entry is None:
                return default
            if time.time() >= entry[0]:
                del self._data[key]
                return default
            return entry[1]

    def set(self, key: Any, value: Any, ttl: float) -> None:
        now = time.time()
        with self._lock:
            if key not in self._data and len(self._data) >= self._max:
                for k in [k for k, (exp, _) in self._data.items() if now >= exp]:
                    del self._data[k]
                if len(self._data) >= self._max:
                    # Still full after sweeping: evict the soonest-expiring tenth
                    doomed = sorted(self._data, key=lambda k: self._data[k][0])
                    for k in doomed[: max(1, self._max // 10)]:
                        del self._data[k]
            self._data[key] = (now + ttl, value)
