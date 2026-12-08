import logging
from typing import List, Optional, Dict, Any
from backend.app.core.database import get_db
from backend.app.core.config import settings

logger = logging.getLogger(__name__)

INITIAL_TARGET_MODELS = [
    {
        "model_id": "meta/llama-3.1-70b-instruct",
        "model_name": "Llama 3.1 70B Instruct",
        "provider": "nvidia",
        "model_family": "llama",
        "model_description": "Meta's flagship open-weights instruction model with superior reasoning and nuanced comprehension.",
        "api_endpoint": "https://integrate.api.nvidia.com/v1",
        "context_window": 131072,
        "max_output_tokens": 4096,
        "supported_parameters": {
            "temperature": {"min": 0.0, "max": 2.0, "default": 0.7},
            "top_p": {"min": 0.0, "max": 1.0, "default": 0.9},
            "max_tokens": {"min": 1, "max": 4096, "default": 1024}
        },
        "availability_status": "available",
        "is_active": True,
        "created_at": "2026-11-19T00:00:00Z",
        "updated_at": "2026-11-19T00:00:00Z"
    },
    {
        "model_id": "meta/llama-3.1-8b-instruct",
        "model_name": "Llama 3.1 8B Instruct",
        "provider": "nvidia",
        "model_family": "llama",
        "model_description": "Compact, efficient instruction-tuned model delivering fast latency and high capability for high-throughput tasks.",
        "api_endpoint": "https://integrate.api.nvidia.com/v1",
        "context_window": 131072,
        "max_output_tokens": 4096,
        "supported_parameters": {
            "temperature": {"min": 0.0, "max": 2.0, "default": 0.7},
            "top_p": {"min": 0.0, "max": 1.0, "default": 0.9},
            "max_tokens": {"min": 1, "max": 4096, "default": 1024}
        },
        "availability_status": "available",
        "is_active": True,
        "created_at": "2026-11-19T00:00:00Z",
        "updated_at": "2026-11-19T00:00:00Z"
    },
    {
        "model_id": "mistralai/mistral-large-2-instruct",
        "model_name": "Mistral Large 2 (2407)",
        "provider": "nvidia",
        "model_family": "mistral",
        "model_description": "Advanced frontier-class model by Mistral AI featuring extensive multilingual reasoning, coding, and mathematical capabilities.",
        "api_endpoint": "https://integrate.api.nvidia.com/v1",
        "context_window": 131072,
        "max_output_tokens": 4096,
        "supported_parameters": {
            "temperature": {"min": 0.0, "max": 2.0, "default": 0.7},
            "top_p": {"min": 0.0, "max": 1.0, "default": 0.9},
            "max_tokens": {"min": 1, "max": 4096, "default": 1024}
        },
        "availability_status": "available",
        "is_active": True,
        "created_at": "2026-11-19T00:00:00Z",
        "updated_at": "2026-11-19T00:00:00Z"
    },
    {
        "model_id": "mistralai/mixtral-8x7b-instruct-v0.1",
        "model_name": "Mixtral 8x7B Instruct",
        "provider": "nvidia",
        "model_family": "mixtral",
        "model_description": "Sparse mixture-of-experts model combining high throughput and low latency with robust instruction execution.",
        "api_endpoint": "https://integrate.api.nvidia.com/v1",
        "context_window": 32768,
        "max_output_tokens": 4096,
        "supported_parameters": {
            "temperature": {"min": 0.0, "max": 2.0, "default": 0.7},
            "top_p": {"min": 0.0, "max": 1.0, "default": 0.9},
            "max_tokens": {"min": 1, "max": 4096, "default": 1024}
        },
        "availability_status": "available",
        "is_active": True,
        "created_at": "2026-11-19T00:00:00Z",
        "updated_at": "2026-11-19T00:00:00Z"
    },
    {
        "model_id": "google/gemma-2-27b-it",
        "model_name": "Gemma 2 27B IT",
        "provider": "nvidia",
        "model_family": "gemma",
        "model_description": "Google's high-performance open model optimized for factual recall, clarity, and instruction following.",
        "api_endpoint": "https://integrate.api.nvidia.com/v1",
        "context_window": 8192,
        "max_output_tokens": 4096,
        "supported_parameters": {
            "temperature": {"min": 0.0, "max": 2.0, "default": 0.7},
            "top_p": {"min": 0.0, "max": 1.0, "default": 0.9},
            "max_tokens": {"min": 1, "max": 4096, "default": 1024}
        },
        "availability_status": "available",
        "is_active": True,
        "created_at": "2026-11-19T00:00:00Z",
        "updated_at": "2026-11-19T00:00:00Z"
    }
]


def get_default_model_profiles() -> List[dict]:
    return [dict(m) for m in INITIAL_TARGET_MODELS]


class ModelRegistryService:
    def __init__(self):
        pass

    def list_models(self, active_only: bool = True) -> List[Dict[str, Any]]:
        db = get_db()
        query = {"is_active": True} if active_only else {}
        cursor = db.model_profiles.find(query, {"_id": 0})
        return list(cursor)

    def get_model(self, model_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.model_profiles.find_one({"model_id": model_id}, {"_id": 0})

    def update_model(self, model_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        db = get_db()
        import datetime
        updates["updated_at"] = datetime.datetime.utcnow().isoformat() + "Z"
        db.model_profiles.update_one({"model_id": model_id}, {"$set": updates})
        return self.get_model(model_id)

    def is_valid_target_model(self, model_id: str) -> bool:
        model = self.get_model(model_id)
        return bool(model and model.get("is_active", False))

    def get_fixed_judge_config(self) -> Dict[str, Any]:
        """
        Judge LLM configuration. Fixed to meta/llama-3.1-70b-instruct or env config.
        Non-selectable by ordinary clients.
        """
        judge_model_id = settings.NVIDIA_JUDGE_MODEL
        model_info = self.get_model(judge_model_id)
        return {
            "model_id": judge_model_id,
            "provider": "nvidia",
            "model_name": model_info.get("model_name", "Fixed NVIDIA Judge (Llama 3.1 70B)") if model_info else "Fixed NVIDIA Judge",
            "description": "Fixed LLM-as-a-Judge using NVIDIA Build hosted inference. Evaluates responses against rubric dimensions.",
            "is_fixed": True
        }


model_registry = ModelRegistryService()
