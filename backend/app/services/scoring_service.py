import logging
from typing import Dict, Any, Optional, List
from backend.app.core.database import get_db
from backend.app.schemas.rubric import get_default_rubric
from backend.app.schemas.project import FOCUS_WEIGHT_PRESETS, BUILTIN_METRICS_CATALOG

logger = logging.getLogger(__name__)


class ScoringService:
    def __init__(self):
        pass

    def get_rubric(self, version: str = "v1.0") -> Dict[str, Any]:
        db = get_db()
        rubric = db.evaluation_rubrics.find_one({"version": version})
        if rubric:
            return rubric
        return get_default_rubric()

    def calculate_weighted_overall_score(
        self,
        scores: Dict[str, float],
        rubric_version: str = "v1.0",
        evaluation_focus: Optional[str] = None,
        custom_weights: Optional[Dict[str, float]] = None,
        selected_metrics: Optional[List[str]] = None,
        custom_metrics: Optional[List[Dict[str, Any]]] = None,
    ) -> float:
        """
        Calculates consistent overall score using the configured dimension weights.
        Supports presets (e.g. correctness, safety, instruction, balanced), custom weights,
        and dynamic subsets of built-in + custom metrics.
        """
        rubric = self.get_rubric(rubric_version)
        dimensions = rubric.get("dimensions", {})

        # Determine effective weights for built-in dimensions
        effective_weights: Dict[str, float] = {}
        if custom_weights:
            effective_weights = dict(custom_weights)
        elif evaluation_focus and evaluation_focus.lower() in FOCUS_WEIGHT_PRESETS:
            effective_weights = dict(FOCUS_WEIGHT_PRESETS[evaluation_focus.lower()]["weights"])
        else:
            for dim_key, dim_info in dimensions.items():
                effective_weights[dim_key] = float(dim_info.get("weight", 0.166))

        for m_key, m_info in BUILTIN_METRICS_CATALOG.items():
            effective_weights.setdefault(m_key, float(m_info.get("default_weight", 0.15)))

        custom_weight_map: Dict[str, float] = {}
        for cm in custom_metrics or []:
            cm_id = cm.get("metric_id")
            if cm_id:
                custom_weight_map[cm_id] = float(cm.get("weight", 1.0))

        # Use explicit selected_metrics if provided, else scores keys or rubric dimensions
        if selected_metrics:
            active_keys = [k for k in selected_metrics if k in scores]
            if not active_keys:
                active_keys = list(scores.keys())
        elif set(scores.keys()) != set(dimensions.keys()):
            active_keys = list(scores.keys())
        else:
            active_keys = list(dimensions.keys())

        total_weighted_score = 0.0
        total_weight = 0.0

        for key in active_keys:
            if key in custom_weight_map:
                weight = custom_weight_map[key]
            elif key in effective_weights:
                weight = float(effective_weights[key])
            elif key in dimensions:
                weight = float(dimensions[key].get("weight", 0.0))
            else:
                weight = 0.15
            score = float(scores.get(key, 0.0))
            clamped_score = max(0.0, min(10.0, score))
            total_weighted_score += clamped_score * weight
            total_weight += weight

        if total_weight > 0:
            final_score = total_weighted_score / total_weight
        else:
            final_score = sum(scores.values()) / max(1, len(scores))

        return round(final_score, 2)


scoring_service = ScoringService()
