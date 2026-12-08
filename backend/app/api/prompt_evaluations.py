from typing import Annotated, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from backend.app.core.security import RequestContext, get_request_context
from backend.app.schemas.prompt_evaluation import (
    ExecutionPromptEvalRequest,
    PromptEvalStatusResponse,
    PromptEvaluationRecord,
    StaticPromptEvalRequest,
)
from backend.app.services.prompt_evaluation_service import ProviderNotConfiguredError, prompt_evaluation_service

router = APIRouter(prefix="/prompt-evaluations", tags=["prompt-evaluations"])


@router.get("/status", response_model=PromptEvalStatusResponse)
def get_prompt_evaluation_status():
    """Inspect whether the Judge/Target LLM provider is configured for live evaluations."""
    return prompt_evaluation_service.get_status()


@router.post("/static", response_model=PromptEvaluationRecord, status_code=status.HTTP_200_OK)
def run_static_prompt_evaluation(
    payload: StaticPromptEvalRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """Mode A: Evaluate prompt quality statically across 8 criteria without invoking any target LLM."""
    try:
        return prompt_evaluation_service.evaluate_static(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ProviderNotConfiguredError as pce:
        raise HTTPException(status_code=503, detail=str(pce))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Static prompt evaluation failed: {str(e)}")


@router.post("/execution", response_model=PromptEvaluationRecord, status_code=status.HTTP_200_OK)
def run_execution_prompt_evaluation(
    payload: ExecutionPromptEvalRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """Mode B: Execute a versioned prompt against a target LLM and golden dataset, then score via Judge LLM."""
    try:
        return prompt_evaluation_service.evaluate_execution(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ProviderNotConfiguredError as pce:
        raise HTTPException(status_code=503, detail=str(pce))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Execution prompt evaluation failed: {str(e)}")


@router.get("", response_model=List[PromptEvaluationRecord])
def list_prompt_evaluations(
    prompt_id: Annotated[Optional[str], Query(description="Filter by prompt ID")] = None,
    version_id: Annotated[Optional[str], Query(description="Filter by version ID")] = None,
    mode: Annotated[Optional[str], Query(description="Filter by mode: static | execution")] = None,
    project_id: Annotated[Optional[str], Query(description="Filter by project ID")] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ctx: RequestContext = Depends(get_request_context),
):
    """List prompt evaluation runs (Mode A static and Mode B execution-based kept distinct)."""
    return prompt_evaluation_service.list_evaluations(
        tenant_id=ctx.tenant_id,
        prompt_id=prompt_id,
        version_id=version_id,
        mode=mode,
        project_id=project_id,
        limit=limit,
    )


@router.get("/{eval_id}", response_model=PromptEvaluationRecord)
def get_prompt_evaluation(
    eval_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    """Retrieve full details and per-test-case execution results for a prompt evaluation."""
    try:
        return prompt_evaluation_service.get_evaluation(eval_id, tenant_id=ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.get("/{eval_id}/report")
def download_prompt_evaluation_report(
    eval_id: str,
    format: Annotated[str, Query(description="Report format: json | csv")] = "json",
    ctx: RequestContext = Depends(get_request_context),
):
    """Download an execution or static prompt evaluation report in JSON or CSV format."""
    try:
        content, media_type = prompt_evaluation_service.generate_report(eval_id, tenant_id=ctx.tenant_id, fmt=format)
        ext = "csv" if media_type == "text/csv" else "json"
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f"attachment; filename={eval_id}_report.{ext}"},
        )
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
