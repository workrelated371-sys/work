from typing import Dict, Any, List
from fastapi import APIRouter
from backend.app.core.database import get_db

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/metrics")
def get_dashboard_metrics():
    db = get_db()
    results = list(db.evaluation_results.find({}, {
        "judge_result.overall_score": 1,
        "total_cost_usd": 1,
        "total_latency_ms": 1,
        "target_token_usage.total_tokens": 1,
        "judge_token_usage.total_tokens": 1,
        "selected_model_id": 1,
        "created_at": 1
    }))

    total_runs = len(results)
    if total_runs == 0:
        return {
            "total_evaluations": 0,
            "average_quality_score": 0.0,
            "total_token_consumption": 0,
            "total_estimated_cost_usd": 0.0,
            "average_latency_ms": 0.0,
            "models_evaluated_count": 0,
            "active_projects_count": db.projects.count_documents({})
        }

    total_score = sum(r.get("judge_result", {}).get("overall_score", 0.0) for r in results)
    total_cost = sum(r.get("total_cost_usd", 0.0) for r in results)
    total_latency = sum(r.get("total_latency_ms", 0.0) for r in results)
    total_tokens = sum(
        r.get("target_token_usage", {}).get("total_tokens", 0) +
        r.get("judge_token_usage", {}).get("total_tokens", 0)
        for r in results
    )

    distinct_models = set(r.get("selected_model_id") for r in results if r.get("selected_model_id"))

    return {
        "total_evaluations": total_runs,
        "average_quality_score": round(total_score / total_runs, 2),
        "total_token_consumption": total_tokens,
        "total_estimated_cost_usd": round(total_cost, 6),
        "average_latency_ms": round(total_latency / total_runs, 2),
        "models_evaluated_count": len(distinct_models),
        "active_projects_count": db.projects.count_documents({})
    }


@router.get("/trends")
def get_dashboard_trends():
    db = get_db()
    results = list(db.evaluation_results.find({}, {
        "created_at": 1,
        "judge_result": 1,
        "selected_model_id": 1,
        "total_latency_ms": 1,
        "total_cost_usd": 1
    }).sort("created_at", 1).limit(100))

    timeline = []
    dimension_totals = {
        "accuracy": 0.0,
        "relevance": 0.0,
        "completeness": 0.0,
        "clarity": 0.0,
        "instruction_following": 0.0,
        "safety": 0.0
    }
    dim_count = len(results)

    for r in results:
        jr = r.get("judge_result", {})
        timeline.append({
            "timestamp": r.get("created_at", "")[:19],
            "score": jr.get("overall_score", 0.0),
            "model_id": r.get("selected_model_id", ""),
            "latency_ms": r.get("total_latency_ms", 0.0),
            "cost_usd": r.get("total_cost_usd", 0.0)
        })

        metrics = jr.get("metric_scores", {})
        for k in dimension_totals.keys():
            dimension_totals[k] += float(metrics.get(k, 0.0))

    radar_dimensions = []
    for k, v in dimension_totals.items():
        avg_dim = round(v / max(1, dim_count), 2) if dim_count > 0 else 0.0
        radar_dimensions.append({
            "dimension": k.replace("_", " ").title(),
            "score": avg_dim,
            "full_mark": 10.0
        })

    return {
        "score_timeline": timeline[-25:],  # Recent 25 points for chart
        "dimension_averages": radar_dimensions
    }


@router.get("/recent")
def get_recent_evaluations(limit: int = 10):
    db = get_db()
    recent = list(db.evaluation_results.find({}, {"_id": 0}).sort("created_at", -1).limit(limit))
    return recent
