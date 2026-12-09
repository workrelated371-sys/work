from typing import Annotated, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.core.security import RequestContext, get_request_context
from backend.app.schemas.optimization import (
    OPTIMIZATION_OBJECTIVES,
    Bedrock5ModelBenchmarkRequest,
    CandidateDecisionRequest,
    OptimizationCandidate,
    OptimizationJob,
    OptimizationJobCreate,
)
from backend.app.services.prompt_evaluation_service import ProviderNotConfiguredError
from backend.app.services.prompt_optimization_service import prompt_optimization_service

router = APIRouter(prefix="/optimizations", tags=["optimizations"])


@router.get("/objectives")
def list_optimization_objectives():
    """Return available configurable prompt optimization objectives."""
    return OPTIMIZATION_OBJECTIVES


@router.post("/jobs", response_model=OptimizationJob, status_code=status.HTTP_201_CREATED)
def create_optimization_job(
    payload: OptimizationJobCreate,
    ctx: RequestContext = Depends(get_request_context),
):
    """Run an iterative evaluation-driven prompt optimization job (baseline eval -> candidates -> fair comparison)."""
    try:
        return prompt_optimization_service.create_optimization_job(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ProviderNotConfiguredError as pce:
        raise HTTPException(status_code=503, detail=str(pce))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prompt optimization failed: {str(e)}")


@router.get("/jobs", response_model=List[OptimizationJob])
def list_optimization_jobs(
    prompt_id: Annotated[Optional[str], Query(description="Filter by source prompt ID")] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ctx: RequestContext = Depends(get_request_context),
):
    return prompt_optimization_service.list_jobs(ctx.tenant_id, prompt_id=prompt_id, limit=limit)


@router.get("/jobs/{job_id}", response_model=OptimizationJob)
def get_optimization_job(
    job_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    try:
        return prompt_optimization_service.get_job(job_id, ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/jobs/{job_id}/candidates/{candidate_id}/decision", response_model=OptimizationCandidate)
def decide_optimization_candidate(
    job_id: str,
    candidate_id: str,
    payload: CandidateDecisionRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """
    Accept, edit-and-accept, or reject an optimized prompt candidate.
    Accepted candidates are saved as new immutable draft versions and NEVER automatically overwrite active production prompts.
    """
    try:
        return prompt_optimization_service.decide_candidate(
            job_id, candidate_id, payload, tenant_id=ctx.tenant_id, actor=ctx.user_id
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post("/benchmark-5-models")
def benchmark_and_optimize_5_models(
    payload: Bedrock5ModelBenchmarkRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """
    Runs the exact same prompt across up to 5 AWS Bedrock models, optionally runs the
    Advanced Prompt Optimizer (v1 -> v2), grades with Claude Haiku 4.5, and returns the winning model.
    """
    try:
        return prompt_optimization_service.benchmark_and_optimize_5_models(
            payload, tenant_id=ctx.tenant_id, actor=ctx.user_id
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"5-model benchmark failed: {str(e)}")
