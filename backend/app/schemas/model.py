from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field


class ModelInferenceParams(BaseModel):
    temperature: float = Field(0.7, ge=0.0, le=2.0)
    top_p: float = Field(0.9, ge=0.0, le=1.0)
    max_tokens: int = Field(1024, ge=1, le=8192)
    stop: Optional[List[str]] = None


class ModelProfileBase(BaseModel):
    model_name: str
    model_id: str
    provider: str = "nvidia"
    model_family: str
    model_description: str
    api_endpoint: str = "https://integrate.api.nvidia.com/v1"
    context_window: int
    max_output_tokens: int
    supported_parameters: Dict[str, Any] = Field(default_factory=lambda: {
        "temperature": {"min": 0.0, "max": 2.0, "default": 0.7},
        "top_p": {"min": 0.0, "max": 1.0, "default": 0.9},
        "max_tokens": {"min": 1, "max": 4096, "default": 1024}
    })
    availability_status: str = "available"  # available, degraded, offline
    is_active: bool = True


class ModelProfileCreate(ModelProfileBase):
    pass


class ModelProfileUpdate(BaseModel):
    model_name: Optional[str] = None
    model_description: Optional[str] = None
    context_window: Optional[int] = None
    max_output_tokens: Optional[int] = None
    availability_status: Optional[str] = None
    is_active: Optional[bool] = None
    supported_parameters: Optional[Dict[str, Any]] = None


class ModelProfile(ModelProfileBase):
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
