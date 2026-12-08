from typing import List, Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.app.schemas.model import ModelProfile, ModelProfileUpdate
from backend.app.services.model_registry import model_registry

router = APIRouter(prefix="/models", tags=["models"])


@router.get("", response_model=List[ModelProfile])
def list_models(active_only: bool = Query(True, description="Filter only active models available for client selection")):
    """
    List model profiles. Exactly 5 initial models are supported.
    Clients are restricted to selecting from enabled models.
    No model ranking or recommendations are applied.
    """
    models = model_registry.list_models(active_only=active_only)
    return [ModelProfile(**m) for m in models]


@router.get("/judge/config")
def get_judge_configuration():
    """
    Fixed Judge LLM configuration.
    The Judge LLM is fixed and not selectable by clients.
    """
    return model_registry.get_fixed_judge_config()


@router.get("/{model_id:path}", response_model=ModelProfile)
def get_model(model_id: str):
    model = model_registry.get_model(model_id)
    if not model:
        raise HTTPException(status_code=404, detail=f"Model '{model_id}' not found")
    return ModelProfile(**model)


@router.put("/{model_id:path}", response_model=ModelProfile)
def update_model(model_id: str, payload: ModelProfileUpdate):
    """
    Admin endpoint to update model profile availability or parameters.
    """
    existing = model_registry.get_model(model_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Model '{model_id}' not found")

    updates = payload.model_dump(exclude_unset=True)
    updated = model_registry.update_model(model_id, updates)
    return ModelProfile(**updated)
