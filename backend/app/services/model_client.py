import logging
from typing import Dict, Any, Optional
from backend.app.providers.base import BaseLLMProvider, ProviderResponse
from backend.app.providers.nvidia_provider import NVIDIAProvider
from backend.app.providers.bedrock_provider import BedrockProvider
from backend.app.services.model_registry import model_registry

logger = logging.getLogger(__name__)


class ModelClientService:
    """
    Client orchestrator that handles model invocations through the provider abstraction.
    Enforces strict isolation: ONLY the specifically selected model is invoked.
    """

    def __init__(self):
        self._providers: Dict[str, BaseLLMProvider] = {
            "nvidia": NVIDIAProvider(),
            "bedrock": BedrockProvider()
        }

    def get_provider(self, provider_name: str) -> BaseLLMProvider:
        provider = self._providers.get(provider_name.lower())
        if not provider:
            raise ValueError(f"Unsupported provider: {provider_name}")
        return provider

    def get_provider_config_status(self, provider_name: str = "nvidia") -> Dict[str, Any]:
        """
        Inspects whether real credentials are configured for the requested provider
        without executing any model call or fabricating success.
        """
        name = provider_name.lower()
        if name == "nvidia":
            prov = self.get_provider("nvidia")
            key = prov.get_api_key() if hasattr(prov, "get_api_key") else None
            is_placeholder = bool(key and "YOUR_" in key)
            configured = bool(key and len(key.strip()) > 8 and not is_placeholder)
            source = "none"
            if configured:
                try:
                    from backend.app.core.database import get_db
                    doc = get_db().system_config.find_one({"key": "nvidia_api_key"})
                    source = "custom_byok" if (doc and doc.get("value") == key) else "environment"
                except Exception:
                    source = "environment"
            return {
                "provider": "nvidia",
                "is_configured": configured,
                "key_source": source,
                "message": "NVIDIA Build API key configured." if configured else "NVIDIA Build API key is not configured. Add a key in Settings > BYOK or .env.",
            }
        if name == "bedrock":
            return {
                "provider": "bedrock",
                "is_configured": False,
                "key_source": "none",
                "message": "Amazon Bedrock provider is awaiting AWS credentials/boto3 configuration.",
            }
        return {
            "provider": name,
            "is_configured": False,
            "key_source": "none",
            "message": f"Unknown provider '{provider_name}'.",
        }

    def invoke_target_model(
        self,
        model_id: str,
        prompt: str,
        system_prompt: Optional[str] = None,
        inference_params: Optional[Dict[str, Any]] = None
    ) -> ProviderResponse:
        """
        Invokes ONLY the designated target model.
        Guarantees that no other target models are invoked.
        """
        model_profile = model_registry.get_model(model_id)
        if not model_profile:
            raise ValueError(f"Target model '{model_id}' is not recognized in the model registry.")

        if not model_profile.get("is_active", False):
            raise ValueError(f"Target model '{model_id}' is currently disabled or inactive.")

        provider_name = model_profile.get("provider", "nvidia")
        provider = self.get_provider(provider_name)

        logger.info("Executing SINGLE target model invocation: model_id=%s, provider=%s", model_id, provider_name)
        return provider.generate(
            prompt=prompt,
            system_prompt=system_prompt,
            model_id=model_id,
            inference_params=inference_params
        )

    def invoke_judge_model(
        self,
        prompt: str,
        system_prompt: str,
        inference_params: Optional[Dict[str, Any]] = None
    ) -> ProviderResponse:
        """
        Invokes the fixed Judge LLM.
        """
        judge_config = model_registry.get_fixed_judge_config()
        judge_model_id = judge_config["model_id"]
        provider_name = judge_config.get("provider", "nvidia")
        provider = self.get_provider(provider_name)

        logger.info("Executing fixed Judge model invocation: model_id=%s", judge_model_id)
        # Use low temperature for deterministic evaluation
        judge_params = inference_params or {"temperature": 0.1, "max_tokens": 1500, "top_p": 0.95}
        return provider.generate(
            prompt=prompt,
            system_prompt=system_prompt,
            model_id=judge_model_id,
            inference_params=judge_params
        )


model_client = ModelClientService()
