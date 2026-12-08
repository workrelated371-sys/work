from typing import Optional, List
from pydantic import BaseModel, Field


class ModelPricing(BaseModel):
    model_id: str
    provider: str = "nvidia"
    model_name: str
    input_price_per_1m: float = Field(..., ge=0.0, description="Cost per 1M input tokens in USD")
    output_price_per_1m: float = Field(..., ge=0.0, description="Cost per 1M output tokens in USD")
    effective_date: str = "2026-01-01"
    updated_at: Optional[str] = None


class ModelPricingUpdate(BaseModel):
    input_price_per_1m: Optional[float] = None
    output_price_per_1m: Optional[float] = None


def get_default_pricing_profiles() -> List[dict]:
    return [
        {
            "model_id": "meta/llama-3.1-70b-instruct",
            "provider": "nvidia",
            "model_name": "Llama 3.1 70B Instruct",
            "input_price_per_1m": 0.88,
            "output_price_per_1m": 0.88,
            "effective_date": "2026-01-01",
            "updated_at": "2026-11-19T00:00:00Z"
        },
        {
            "model_id": "meta/llama-3.1-8b-instruct",
            "provider": "nvidia",
            "model_name": "Llama 3.1 8B Instruct",
            "input_price_per_1m": 0.18,
            "output_price_per_1m": 0.18,
            "effective_date": "2026-01-01",
            "updated_at": "2026-11-19T00:00:00Z"
        },
        {
            "model_id": "mistralai/mistral-large-2-instruct",
            "provider": "nvidia",
            "model_name": "Mistral Large 2 (2407)",
            "input_price_per_1m": 2.00,
            "output_price_per_1m": 6.00,
            "effective_date": "2026-01-01",
            "updated_at": "2026-11-19T00:00:00Z"
        },
        {
            "model_id": "mistralai/mixtral-8x7b-instruct-v0.1",
            "provider": "nvidia",
            "model_name": "Mixtral 8x7B Instruct",
            "input_price_per_1m": 0.60,
            "output_price_per_1m": 0.60,
            "effective_date": "2026-01-01",
            "updated_at": "2026-11-19T00:00:00Z"
        },
        {
            "model_id": "google/gemma-2-27b-it",
            "provider": "nvidia",
            "model_name": "Gemma 2 27B IT",
            "input_price_per_1m": 0.80,
            "output_price_per_1m": 0.80,
            "effective_date": "2026-01-01",
            "updated_at": "2026-11-19T00:00:00Z"
        }
    ]
