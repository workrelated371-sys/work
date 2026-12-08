import csv
import datetime
import io
import json
import logging
from typing import Any, Dict, List

from backend.app.core.database import get_db
from backend.app.schemas.project import (
    BUILTIN_METRICS_CATALOG,
    CustomMetricDefinition,
    slugify_metric_id,
)

logger = logging.getLogger(__name__)


def _parse_steps(raw_steps: Any) -> List[str]:
    if not raw_steps:
        return []
    if isinstance(raw_steps, list):
        return [str(s).strip() for s in raw_steps if str(s).strip()]
    if isinstance(raw_steps, str):
        text = raw_steps.strip()
        if not text:
            return []
        if text.startswith("["):
            try:
                parsed = json.loads(text)
                if isinstance(parsed, list):
                    return [str(s).strip() for s in parsed if str(s).strip()]
            except Exception:
                pass
        sep = "|" if "|" in text else (";" if ";" in text else "\n")
        return [part.strip() for part in text.split(sep) if part.strip()]
    return []


def _parse_rubric_levels(raw: Dict[str, Any]) -> Dict[str, str]:
    rubric = raw.get("rubric_levels") or raw.get("rubric")
    if isinstance(rubric, dict):
        return {str(k): str(v) for k, v in rubric.items() if str(v).strip()}
    if isinstance(rubric, str) and rubric.strip().startswith("{"):
        try:
            parsed = json.loads(rubric)
            if isinstance(parsed, dict):
                return {str(k): str(v) for k, v in parsed.items() if str(v).strip()}
        except Exception:
            pass

    levels: Dict[str, str] = {}
    for col in ("score_10", "score_7", "score_5", "score_3", "score_2", "score_1", "score_0"):
        val = raw.get(col)
        if val is not None and str(val).strip():
            levels[col] = str(val).strip()
    return levels


def _normalize_metric_dict(raw: Dict[str, Any], source: str = "uploaded") -> CustomMetricDefinition:
    if not isinstance(raw, dict):
        raise ValueError("Each custom metric entry must be a JSON object or CSV row.")

    # Support Amazon Bedrock-style prompt_template wrapper
    prompt_tpl = raw.get("prompt_template") if isinstance(raw.get("prompt_template"), dict) else {}

    name = str(
        raw.get("name")
        or raw.get("metric_name")
        or raw.get("title")
        or raw.get("metric_id")
        or ""
    ).strip()
    if len(name) < 2:
        raise ValueError("Custom metric requires a 'name' or 'metric_name' (at least 2 characters).")

    metric_id = slugify_metric_id(str(raw.get("metric_id") or name))
    if metric_id in BUILTIN_METRICS_CATALOG:
        metric_id = f"custom_{metric_id}"

    description = str(raw.get("description") or "").strip()
    criteria = str(
        raw.get("criteria")
        or raw.get("evaluation_criteria")
        or raw.get("prompt")
        or prompt_tpl.get("task")
        or raw.get("rubric_text")
        or description
        or ""
    ).strip()
    if len(criteria) < 5:
        raise ValueError(f"Custom metric '{name}' requires 'criteria' (or 'prompt'/'task') with at least 5 characters.")

    steps = _parse_steps(raw.get("evaluation_steps") or raw.get("steps"))
    rubric_levels = _parse_rubric_levels(raw)
    if not rubric_levels and isinstance(prompt_tpl.get("rubric"), dict):
        rubric_levels = {str(k): str(v) for k, v in prompt_tpl["rubric"].items() if str(v).strip()}

    scoring_raw = str(raw.get("scoring_type") or raw.get("scale") or "scale_0_10").strip().lower()
    if scoring_raw in ("1-5", "1_5", "scale_1_5", "likert"):
        scoring_type = "scale_1_5"
    elif scoring_raw in ("binary", "pass_fail", "binary_pass_fail", "boolean"):
        scoring_type = "binary_pass_fail"
    else:
        scoring_type = "scale_0_10"

    try:
        threshold = float(raw.get("threshold", 7.0 if scoring_type != "binary_pass_fail" else 5.0))
    except (TypeError, ValueError):
        threshold = 7.0
    threshold = max(0.0, min(10.0, threshold))

    try:
        weight = float(raw.get("weight", 1.0))
    except (TypeError, ValueError):
        weight = 1.0
    weight = max(0.05, min(5.0, weight))

    return CustomMetricDefinition(
        metric_id=metric_id,
        name=name[:100],
        description=description[:500],
        criteria=criteria[:2000],
        evaluation_steps=steps,
        scoring_type=scoring_type,
        rubric_levels=rubric_levels,
        threshold=threshold,
        weight=weight,
        source=source,
        created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    )


class CustomMetricsService:
    def parse_custom_metrics_file(self, content: bytes, filename: str) -> List[CustomMetricDefinition]:
        if not content:
            raise ValueError("Uploaded custom metrics file is empty.")

        text = content.decode("utf-8-sig", errors="replace").strip()
        if not text:
            raise ValueError("Uploaded custom metrics file contains no readable text.")

        ext = (filename or "").lower().rsplit(".", 1)[-1] if "." in (filename or "") else ""
        raw_items: List[Dict[str, Any]] = []

        if ext == "csv":
            reader = csv.DictReader(io.StringIO(text))
            for row in reader:
                if not row:
                    continue
                cleaned = {str(k).strip().lower(): v for k, v in row.items() if k is not None}
                if any(str(v or "").strip() for v in cleaned.values()):
                    raw_items.append(cleaned)
        elif ext == "jsonl":
            for idx, line in enumerate(text.splitlines(), start=1):
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"Invalid JSON on line {idx}: {exc}") from exc
                if isinstance(obj, dict):
                    raw_items.append(obj)
        else:
            # Default JSON parsing (supports object, array, or {"metrics": [...]})
            try:
                parsed = json.loads(text)
            except json.JSONDecodeError:
                # Fallback to JSONL if multi-line JSON objects
                for line in text.splitlines():
                    line = line.strip()
                    if line:
                        obj = json.loads(line)
                        if isinstance(obj, dict):
                            raw_items.append(obj)
                parsed = None

            if isinstance(parsed, list):
                raw_items.extend([x for x in parsed if isinstance(x, dict)])
            elif isinstance(parsed, dict):
                if isinstance(parsed.get("metrics"), list):
                    raw_items.extend([x for x in parsed["metrics"] if isinstance(x, dict)])
                elif isinstance(parsed.get("custom_metrics"), list):
                    raw_items.extend([x for x in parsed["custom_metrics"] if isinstance(x, dict)])
                else:
                    raw_items.append(parsed)

        if not raw_items:
            raise ValueError(
                "No valid custom metric definitions found. Supported formats: JSON, JSONL, or CSV with 'name'/'metric_name' and 'criteria'."
            )

        metrics: List[CustomMetricDefinition] = []
        seen_ids = set()
        for item in raw_items:
            metric = _normalize_metric_dict(item, source="uploaded")
            if metric.metric_id not in seen_ids:
                seen_ids.add(metric.metric_id)
                metrics.append(metric)

        return metrics

    def list_custom_metrics(self) -> List[CustomMetricDefinition]:
        db = get_db()
        docs = list(db.custom_metrics.find({}, {"_id": 0}).sort("created_at", -1))
        return [CustomMetricDefinition(**doc) for doc in docs]

    def save_custom_metrics(self, metrics: List[CustomMetricDefinition]) -> List[CustomMetricDefinition]:
        db = get_db()
        saved: List[CustomMetricDefinition] = []
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        for m in metrics:
            doc = m.model_dump()
            if not doc.get("created_at"):
                doc["created_at"] = now_str
            db.custom_metrics.update_one(
                {"metric_id": doc["metric_id"]},
                {"$set": doc},
                upsert=True,
            )
            saved.append(CustomMetricDefinition(**doc))
        return saved

    def delete_custom_metric(self, metric_id: str) -> bool:
        db = get_db()
        res = db.custom_metrics.delete_one({"metric_id": metric_id})
        return res.deleted_count > 0


custom_metrics_service = CustomMetricsService()
