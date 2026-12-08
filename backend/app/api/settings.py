import datetime
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Query, status
import httpx

from backend.app.schemas.pricing import ModelPricing, ModelPricingUpdate, get_default_pricing_profiles
from backend.app.schemas.rubric import EvaluationRubric, get_default_rubric
from backend.app.services.model_registry import model_registry
from backend.app.core.config import settings
from backend.app.core.database import get_db

router = APIRouter(prefix="/settings", tags=["settings"])


class ApiKeyPayload(BaseModel):
    api_key: str = Field(..., min_length=1)


class TestConnectionPayload(BaseModel):
    api_key: Optional[str] = None


@router.get("/api-key")
def get_api_key_status():
    db = get_db()
    doc = db.system_config.find_one({"key": "nvidia_api_key"})
    custom_key = doc.get("value") if doc else None
    effective_key = custom_key or settings.NVIDIA_API_KEY or ""

    is_configured = bool(effective_key and len(effective_key) > 5)
    masked = ""
    if is_configured:
        masked = effective_key[:7] + "••••••••" + effective_key[-4:] if len(effective_key) > 12 else "••••••••"

    return {
        "is_configured": is_configured,
        "masked_key": masked,
        "source": "custom_byok" if custom_key else ("environment" if settings.NVIDIA_API_KEY else "none")
    }


@router.post("/api-key")
def save_custom_api_key(payload: ApiKeyPayload):
    key = payload.api_key.strip()
    if not key:
        raise HTTPException(status_code=400, detail="API key cannot be empty.")

    db = get_db()
    db.system_config.update_one(
        {"key": "nvidia_api_key"},
        {"$set": {"key": "nvidia_api_key", "value": key, "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat()}},
        upsert=True
    )
    return {"status": "success", "message": "NVIDIA Build API key saved successfully."}


@router.delete("/api-key")
def clear_custom_api_key():
    db = get_db()
    db.system_config.delete_one({"key": "nvidia_api_key"})
    return {"status": "success", "message": "Custom API key cleared. Reverted to environment configuration."}


@router.post("/test-connection")
async def test_nvidia_connection(payload: TestConnectionPayload):
    db = get_db()
    doc = db.system_config.find_one({"key": "nvidia_api_key"})
    key_to_test = payload.api_key or (doc.get("value") if doc else None) or settings.NVIDIA_API_KEY

    if not key_to_test or len(key_to_test.strip()) < 5:
        return {
            "connected": False,
            "status_code": 400,
            "message": "No API key configured. Provide an API key or check your environment variables."
        }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{settings.NVIDIA_BASE_URL}/models",
                headers={"Authorization": f"Bearer {key_to_test.strip()}"}
            )
            if resp.status_code == 200:
                models_data = resp.json().get("data", [])
                return {
                    "connected": True,
                    "status_code": 200,
                    "message": f"Successfully connected to NVIDIA Build! Accessible models: {len(models_data)}"
                }
            else:
                return {
                    "connected": False,
                    "status_code": resp.status_code,
                    "message": f"NVIDIA API responded with status {resp.status_code}: {resp.text[:200]}"
                }
    except Exception as e:
        return {
            "connected": False,
            "status_code": 500,
            "message": f"Connection error to {settings.NVIDIA_BASE_URL}: {str(e)}"
        }


@router.get("/pricing", response_model=List[ModelPricing])
def get_pricing_profiles():
    db = get_db()
    items = list(db.model_pricing.find({}, {"_id": 0}))
    if not items:
        return [ModelPricing(**p) for p in get_default_pricing_profiles()]
    return [ModelPricing(**p) for p in items]


@router.put("/pricing/{model_id:path}", response_model=ModelPricing)
def update_pricing_profile(model_id: str, payload: ModelPricingUpdate):
    db = get_db()
    existing = db.model_pricing.find_one({"model_id": model_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Pricing profile not found")

    updates = {}
    if payload.input_price_per_1m is not None:
        updates["input_price_per_1m"] = payload.input_price_per_1m
    if payload.output_price_per_1m is not None:
        updates["output_price_per_1m"] = payload.output_price_per_1m

    updates["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db.model_pricing.update_one({"model_id": model_id}, {"$set": updates})
    updated = db.model_pricing.find_one({"model_id": model_id}, {"_id": 0})
    return ModelPricing(**updated)


@router.get("/rubric", response_model=EvaluationRubric)
def get_rubric(version: str = "v1.0"):
    db = get_db()
    rubric = db.evaluation_rubrics.find_one({"version": version}, {"_id": 0})
    if not rubric:
        return EvaluationRubric(**get_default_rubric())
    return EvaluationRubric(**rubric)


@router.put("/rubric", response_model=EvaluationRubric)
def update_rubric(payload: EvaluationRubric):
    db = get_db()
    doc = payload.model_dump()
    doc["created_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db.evaluation_rubrics.update_one(
        {"version": payload.version},
        {"$set": doc},
        upsert=True
    )
    return payload


@router.get("/provider")
def get_provider_status():
    judge_config = model_registry.get_fixed_judge_config()
    db = get_db()
    doc = db.system_config.find_one({"key": "nvidia_api_key"})
    custom_key = doc.get("value") if doc else None
    has_key = bool((custom_key or settings.NVIDIA_API_KEY) and len(custom_key or settings.NVIDIA_API_KEY) > 5)

    return {
        "active_provider": "nvidia",
        "provider_display_name": "NVIDIA Build (Hosted Model APIs)",
        "base_url": settings.NVIDIA_BASE_URL,
        "api_key_configured": has_key,
        "api_key_source": "custom_byok" if custom_key else ("environment" if settings.NVIDIA_API_KEY else "none"),
        "fixed_judge_model": judge_config,
        "database_backend": "Live MongoDB" if not getattr(db.client, "is_mongomock", False) else "Embedded/In-Memory MongoDB",
        "future_providers": [
            {
                "id": "bedrock",
                "name": "Amazon Bedrock",
                "status": "Ready for future AWS migration (Abstract interface preserved)"
            }
        ]
    }
