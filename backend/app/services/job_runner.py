import hashlib
import json
import logging
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Dict, Optional

logger = logging.getLogger(__name__)


class AsyncJobRunner:
    """
    Lightweight local background job executor with deduplication tracking.
    Designed behind a clean interface so local thread-pool execution can be
    swapped for AWS SQS workers without changing module business logic.
    """

    def __init__(self, max_workers: int = 4):
        self._executor = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="evalhub-job")
        self._lock = threading.Lock()
        self._active_hashes: Dict[str, str] = {}

    @staticmethod
    def compute_dedup_hash(job_type: str, tenant_id: str, payload: Dict[str, Any]) -> str:
        serialized = json.dumps({"job_type": job_type, "tenant_id": tenant_id, "payload": payload}, sort_keys=True, default=str)
        return hashlib.sha256(serialized.encode("utf-8")).hexdigest()[:24]

    def get_active_job_for_hash(self, dedup_hash: str) -> Optional[str]:
        with self._lock:
            return self._active_hashes.get(dedup_hash)

    def submit(
        self,
        job_id: str,
        fn: Callable[..., Any],
        *args: Any,
        dedup_hash: Optional[str] = None,
        on_error: Optional[Callable[[Exception], None]] = None,
        **kwargs: Any,
    ) -> str:
        if dedup_hash:
            with self._lock:
                existing = self._active_hashes.get(dedup_hash)
                if existing:
                    raise ValueError(f"Duplicate job already running (job_id={existing}).")
                self._active_hashes[dedup_hash] = job_id

        def _wrapped():
            try:
                fn(*args, **kwargs)
            except Exception as exc:
                logger.exception("Background job %s failed: %s", job_id, exc)
                if on_error:
                    try:
                        on_error(exc)
                    except Exception:
                        logger.exception("on_error handler failed for job %s", job_id)
            finally:
                if dedup_hash:
                    with self._lock:
                        if self._active_hashes.get(dedup_hash) == job_id:
                            self._active_hashes.pop(dedup_hash, None)

        self._executor.submit(_wrapped)
        return job_id


job_runner = AsyncJobRunner()
