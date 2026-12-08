from typing import Annotated, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.core.security import RequestContext, get_request_context
from backend.app.schemas.orchestrator import OrchestratorExecuteRequest, OrchestratorExecutionRecord
from backend.app.services.evaluation_orchestrator import evaluation_orchestrator
from backend.app.services.guardrails_service import GuardrailNotConfiguredError
from backend.app.services.prompt_evaluation_service import ProviderNotConfiguredError
from backend.app.services.reporting_service import reporting_service

router = APIRouter(prefix="/orchestrator", tags=["orchestrator"])


@router.post("/execute", response_model=OrchestratorExecutionRecord, status_code=status.HTTP_200_OK)
def execute_selected_modules(
    payload: OrchestratorExecuteRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """Execute only the EvalHub modules selected by the customer without unnecessary LLM calls."""
    try:
        return evaluation_orchestrator.execute(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except (ProviderNotConfiguredError, GuardrailNotConfiguredError) as ce:
        raise HTTPException(status_code=503, detail=str(ce))
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Orchestration failed: {str(e)}")


@router.get("/history", response_model=List[OrchestratorExecutionRecord])
def list_orchestration_history(
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    ctx: RequestContext = Depends(get_request_context),
):
    """Retrieve unified module execution history for the current tenant."""
    return evaluation_orchestrator.list_history(ctx.tenant_id, limit=limit)


@router.get("/model-comparison")
def get_neutral_model_comparison(
    project_id: Annotated[Optional[str], Query(description="Optional project filter")] = None,
):
    """
    Neutral side-by-side comparison of historical evaluation metrics across configured target models.
    Does not rank or recommend models.
    """
    return reporting_service.get_model_comparison_summary(project_id=project_id)
