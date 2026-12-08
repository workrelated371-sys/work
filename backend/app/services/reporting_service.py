from typing import Any, Dict, List
from backend.app.core.database import get_db
from backend.app.services.model_registry import model_registry


class ReportingService:
    """Shared reporting & neutral model comparison analytics across historical evaluation records."""

    def get_model_comparison_summary(self, project_id: str = None) -> List[Dict[str, Any]]:
        """
        Aggregates historical evaluation scores, token usage, latency, and USD cost
        per target model without ranking or recommending any model.
        """
        db = get_db()
        models = model_registry.list_models(active_only=False)
        query: Dict[str, Any] = {"execution_status": "completed"}
        if project_id:
            query["project_id"] = project_id

        results = list(db.evaluation_results.find(query, {"_id": 0}))
        by_model: Dict[str, List[Dict[str, Any]]] = {}
        for r in results:
            mid = r.get("selected_model_id")
            if mid:
                by_model.setdefault(mid, []).append(r)

        rows: List[Dict[str, Any]] = []
        for m in models:
            mid = m["model_id"]
            items = by_model.get(mid, [])
            n = len(items)
            if n == 0:
                rows.append({
                    "model_id": mid,
                    "model_name": m["model_name"],
                    "model_family": m["model_family"],
                    "provider": m["provider"],
                    "evaluation_count": 0,
                    "avg_overall_score": 0.0,
                    "avg_accuracy": 0.0,
                    "avg_relevance": 0.0,
                    "avg_completeness": 0.0,
                    "avg_clarity": 0.0,
                    "avg_instruction_following": 0.0,
                    "avg_safety": 0.0,
                    "avg_latency_ms": 0.0,
                    "avg_tokens": 0,
                    "total_cost_usd": 0.0,
                })
                continue

            overall_sum = sum(float(i.get("judge_result", {}).get("overall_score", 0.0)) for i in items)
            acc_sum = sum(float(i.get("judge_result", {}).get("metric_scores", {}).get("accuracy", 0.0)) for i in items)
            rel_sum = sum(float(i.get("judge_result", {}).get("metric_scores", {}).get("relevance", 0.0)) for i in items)
            cmp_sum = sum(float(i.get("judge_result", {}).get("metric_scores", {}).get("completeness", 0.0)) for i in items)
            clr_sum = sum(float(i.get("judge_result", {}).get("metric_scores", {}).get("clarity", 0.0)) for i in items)
            ins_sum = sum(float(i.get("judge_result", {}).get("metric_scores", {}).get("instruction_following", 0.0)) for i in items)
            saf_sum = sum(float(i.get("judge_result", {}).get("metric_scores", {}).get("safety", 0.0)) for i in items)
            lat_sum = sum(float(i.get("target_latency_ms", 0.0)) for i in items)
            tok_sum = sum(int(i.get("target_token_usage", {}).get("total_tokens", 0)) for i in items)
            cost_sum = sum(float(i.get("total_cost_usd", 0.0)) for i in items)

            rows.append({
                "model_id": mid,
                "model_name": m["model_name"],
                "model_family": m["model_family"],
                "provider": m["provider"],
                "evaluation_count": n,
                "avg_overall_score": round(overall_sum / n, 2),
                "avg_accuracy": round(acc_sum / n, 2),
                "avg_relevance": round(rel_sum / n, 2),
                "avg_completeness": round(cmp_sum / n, 2),
                "avg_clarity": round(clr_sum / n, 2),
                "avg_instruction_following": round(ins_sum / n, 2),
                "avg_safety": round(saf_sum / n, 2),
                "avg_latency_ms": round(lat_sum / n, 2),
                "avg_tokens": round(tok_sum / n),
                "total_cost_usd": round(cost_sum, 6),
            })
        return rows


reporting_service = ReportingService()
