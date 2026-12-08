from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.app.schemas.evaluation import (
    EvaluationRequest,
    EvaluationResult,
    EvaluationRun
)
from backend.app.services.evaluation_engine import evaluation_engine
from backend.app.core.database import get_db

router = APIRouter(prefix="/evaluations", tags=["evaluations"])


@router.post("/run", response_model=EvaluationResult, status_code=status.HTTP_200_OK)
def run_evaluation(payload: EvaluationRequest):
    """
    Executes an evaluation run:
    1. Validates project & model selection.
    2. Invokes ONLY the selected target model via NVIDIA Build.
    3. Invokes fixed Judge LLM.
    4. Validates Judge response via Pydantic schema.
    5. Calculates weighted scores and token costs.
    6. Persists result with full configuration snapshot.
    """
    try:
        result = evaluation_engine.run_single_evaluation(payload)
        return result
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Evaluation failed: {str(e)}")


@router.get("/results", response_model=List[EvaluationResult])
def list_evaluation_results(
    project_id: Optional[str] = Query(None, description="Filter by project ID"),
    model_id: Optional[str] = Query(None, description="Filter by model ID"),
    min_score: Optional[float] = Query(None, ge=0.0, le=10.0, description="Minimum overall score"),
    max_score: Optional[float] = Query(None, ge=0.0, le=10.0, description="Maximum overall score"),
    status: Optional[str] = Query(None, description="Execution status"),
    limit: int = 50,
    skip: int = 0
):
    db = get_db()
    query = {}
    if project_id and isinstance(project_id, str):
        query["project_id"] = project_id
    if model_id and isinstance(model_id, str):
        query["selected_model_id"] = model_id
    if status and isinstance(status, str):
        query["execution_status"] = status

    numeric_min = float(min_score) if isinstance(min_score, (int, float)) else None
    numeric_max = float(max_score) if isinstance(max_score, (int, float)) else None

    if numeric_min is not None or numeric_max is not None:
        score_filter = {}
        if numeric_min is not None:
            score_filter["$gte"] = numeric_min
        if numeric_max is not None:
            score_filter["$lte"] = numeric_max
        query["judge_result.overall_score"] = score_filter

    n_limit = int(limit) if isinstance(limit, int) else 50
    n_skip = int(skip) if isinstance(skip, int) else 0

    cursor = db.evaluation_results.find(query, {"_id": 0}).sort("created_at", -1).skip(n_skip).limit(n_limit)
    return [EvaluationResult(**doc) for doc in cursor]


@router.get("/results/{result_id}", response_model=EvaluationResult)
def get_evaluation_result(result_id: str):
    db = get_db()
    doc = db.evaluation_results.find_one({"result_id": result_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Evaluation result not found")
    return EvaluationResult(**doc)


@router.get("/runs", response_model=List[EvaluationRun])
def list_evaluation_runs(
    project_id: Optional[str] = None,
    limit: int = 50,
    skip: int = 0
):
    db = get_db()
    query = {"project_id": project_id} if project_id and isinstance(project_id, str) else {}
    n_limit = int(limit) if isinstance(limit, int) else 50
    n_skip = int(skip) if isinstance(skip, int) else 0
    cursor = db.evaluation_runs.find(query, {"_id": 0}).sort("created_at", -1).skip(n_skip).limit(n_limit)
    return [EvaluationRun(**r) for r in cursor]


@router.get("/runs/{run_id}", response_model=EvaluationRun)
def get_evaluation_run(run_id: str):
    db = get_db()
    run = db.evaluation_runs.find_one({"run_id": run_id}, {"_id": 0})
    if not run:
        raise HTTPException(status_code=404, detail="Evaluation run not found")
    return EvaluationRun(**run)
