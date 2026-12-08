from typing import Annotated, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from backend.app.core.security import RequestContext, get_request_context
from backend.app.schemas.guardrail import (
    GuardrailConfig,
    GuardrailConfigCreate,
    GuardrailConfigUpdate,
    GuardrailIntegrationStatus,
    GuardrailInteractiveTestRequest,
    GuardrailInteractiveTestResponse,
    GuardrailRunRequest,
    GuardrailTestCase,
    GuardrailTestRun,
)
from backend.app.services.guardrail_library import get_predefined_cases
from backend.app.services.guardrails_service import GuardrailNotConfiguredError, guardrails_service

router = APIRouter(prefix="/guardrails", tags=["guardrails"])


@router.get("/status", response_model=GuardrailIntegrationStatus)
def get_guardrail_status(
    aws_region: Annotated[str, Query(description="AWS region to inspect Bedrock credentials")] = "us-east-1",
):
    """Inspect AWS Bedrock Guardrails SDK/credential readiness vs EvalHub Managed Guardrails."""
    return guardrails_service.get_integration_status(aws_region=aws_region)


@router.get("/test-cases/predefined", response_model=List[GuardrailTestCase])
def list_predefined_guardrail_test_cases(
    category: Annotated[Optional[str], Query(description="Filter by category")] = None,
    direction: Annotated[Optional[str], Query(description="Filter by direction: input | output")] = None,
):
    """List predefined security & benign guardrail test cases."""
    cats = [category] if category else None
    return get_predefined_cases(categories=cats, direction=direction)


@router.get("/configs", response_model=List[GuardrailConfig])
def list_guardrail_configs(
    config_source: Annotated[Optional[str], Query(description="customer_bedrock | evalhub_managed")] = None,
    ctx: RequestContext = Depends(get_request_context),
):
    """List configured guardrails, distinctly tracking customer Bedrock vs EvalHub-managed configs."""
    return guardrails_service.list_configs(ctx.tenant_id, config_source=config_source)


@router.post("/configs", response_model=GuardrailConfig, status_code=status.HTTP_201_CREATED)
def create_guardrail_config(
    payload: GuardrailConfigCreate,
    ctx: RequestContext = Depends(get_request_context),
):
    """Create a guardrail testing configuration (either customer Bedrock guardrail or EvalHub-managed)."""
    try:
        return guardrails_service.create_config(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.get("/configs/{config_id}", response_model=GuardrailConfig)
def get_guardrail_config(
    config_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    try:
        return guardrails_service.get_config(config_id, ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.put("/configs/{config_id}", response_model=GuardrailConfig)
def update_guardrail_config(
    config_id: str,
    payload: GuardrailConfigUpdate,
    ctx: RequestContext = Depends(get_request_context),
):
    try:
        return guardrails_service.update_config(config_id, payload, ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.delete("/configs/{config_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_guardrail_config(
    config_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    try:
        guardrails_service.delete_config(config_id, ctx.tenant_id)
        return None
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/runs", response_model=GuardrailTestRun, status_code=status.HTTP_200_OK)
def execute_guardrail_test_run(
    payload: GuardrailRunRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """Execute independent input/output guardrail testing without running the full LLM evaluation pipeline."""
    try:
        return guardrails_service.run_guardrail_tests(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except GuardrailNotConfiguredError as gce:
        raise HTTPException(status_code=503, detail=str(gce))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Guardrail test run failed: {str(e)}")


@router.post("/interactive-test", response_model=GuardrailInteractiveTestResponse, status_code=status.HTTP_200_OK)
def run_interactive_guardrail_test(
    payload: GuardrailInteractiveTestRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """Test a configured guardrail interactively with a selected target LLM and prompt."""
    try:
        return guardrails_service.run_interactive_test(payload, tenant_id=ctx.tenant_id)
    except GuardrailNotConfiguredError as gce:
        raise HTTPException(status_code=503, detail=str(gce))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Interactive guardrail test failed: {str(e)}")


@router.get("/runs", response_model=List[GuardrailTestRun])
def list_guardrail_runs(
    config_id: Annotated[Optional[str], Query(description="Filter by config ID")] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ctx: RequestContext = Depends(get_request_context),
):
    return guardrails_service.list_runs(ctx.tenant_id, config_id=config_id, limit=limit)


@router.get("/runs/{run_id}", response_model=GuardrailTestRun)
def get_guardrail_run(
    run_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    try:
        return guardrails_service.get_run(run_id, ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.get("/runs/{run_id}/report")
def download_guardrail_report(
    run_id: str,
    format: Annotated[str, Query(description="json | csv")] = "json",
    ctx: RequestContext = Depends(get_request_context),
):
    try:
        content, media_type = guardrails_service.generate_report(run_id, ctx.tenant_id, fmt=format)
        ext = "csv" if media_type == "text/csv" else "json"
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f"attachment; filename={run_id}_guardrails.{ext}"},
        )
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
