from typing import Dict, Any, Optional
from backend.app.providers.base import BaseLLMProvider, ProviderResponse


class BedrockProvider(BaseLLMProvider):
    """
    Amazon Bedrock Provider placeholder for future AWS migration.
    Adheres to BaseLLMProvider interface so provider can be swapped
    without modifying evaluation engine or core logic.
    """

    def __init__(self, region_name: str = "us-east-1", credentials: Optional[Dict[str, Any]] = None):
        self.region_name = region_name
        self.credentials = credentials or {}

    def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model_id: Optional[str] = None,
        inference_params: Optional[Dict[str, Any]] = None
    ) -> ProviderResponse:
        raise NotImplementedError(
            "BedrockProvider is a future integration placeholder. "
            "AWS Bedrock deployment is not enabled in this local POC."
        )

    def get_model_metadata(self, model_id: str) -> Dict[str, Any]:
        return {
            "model_id": model_id,
            "provider": "bedrock",
            "region": self.region_name,
            "status": "planned"
        }

    def get_usage_metadata(self) -> Dict[str, Any]:
        return {}
