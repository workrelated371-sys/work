from abc import ABC, abstractmethod
from typing import Dict, Any, Optional
from pydantic import BaseModel, Field


class ProviderResponse(BaseModel):
    content: str
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    latency_ms: float = 0.0
    model_id: str
    provider: str
    is_estimated_tokens: bool = False
    raw_metadata: Dict[str, Any] = Field(default_factory=dict)


class BaseLLMProvider(ABC):
    """
    Abstract LLM Provider interface.
    The evaluation engine communicates strictly through this interface,
    ensuring modular decoupling from specific vendor SDKs.
    """

    @abstractmethod
    def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model_id: Optional[str] = None,
        inference_params: Optional[Dict[str, Any]] = None
    ) -> ProviderResponse:
        """Execute model inference and return standardized ProviderResponse."""
        pass

    @abstractmethod
    def get_model_metadata(self, model_id: str) -> Dict[str, Any]:
        """Retrieve model metadata."""
        pass

    @abstractmethod
    def get_usage_metadata(self) -> Dict[str, Any]:
        """Retrieve latest usage metadata."""
        pass
