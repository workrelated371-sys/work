import time
from typing import Callable, Any, Tuple


class LatencyTracker:
    @staticmethod
    def measure(func: Callable, *args, **kwargs) -> Tuple[Any, float]:
        start = time.perf_counter()
        result = func(*args, **kwargs)
        duration_ms = (time.perf_counter() - start) * 1000.0
        return result, round(duration_ms, 2)
