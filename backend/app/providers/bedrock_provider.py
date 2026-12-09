import logging
import os
import time
from typing import Any, Dict, Optional

import boto3
from botocore.exceptions import BotoCoreError, ClientError, NoCredentialsError

from backend.app.providers.base import BaseLLMProvider, ProviderResponse

logger = logging.getLogger(__name__)


class BedrockProvider(BaseLLMProvider):
    """
    Amazon Bedrock Provider using boto3 Converse API and Prompt Optimization API.
    Supports Bedrock Guardrails and automatic fallback for legacy models (e.g. Mistral 7B / Llama 2)
    that do not accept a separate system prompt block.
    """

    def __init__(self, region_name: Optional[str] = None, credentials: Optional[Dict[str, Any]] = None):
        self.region_name = region_name or os.getenv("AWS_REGION", "us-east-1")
        self.credentials = credentials or {}
        self.guardrail_id = os.getenv("BEDROCK_GUARDRAIL_ID", "")
        self.guardrail_version = os.getenv("BEDROCK_GUARDRAIL_VERSION", "1")
        self._last_usage: Dict[str, Any] = {}

    def is_configured(self) -> bool:
        try:
            session = boto3.Session(region_name=self.region_name)
            return session.get_credentials() is not None
        except Exception:
            return False

    def generate(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model_id: Optional[str] = None,
        inference_params: Optional[Dict[str, Any]] = None,
        use_guardrail: bool = False,
    ) -> ProviderResponse:
        target_model = model_id or "amazon.nova-lite-v1:0"
        params = inference_params or {}
        temperature = float(params.get("temperature", 0.2))
        max_tokens = int(params.get("max_tokens", 1024))

        client = boto3.client("bedrock-runtime", region_name=self.region_name)
        kwargs: Dict[str, Any] = {
            "modelId": target_model,
            "messages": [{"role": "user", "content": [{"text": prompt}]}],
            "inferenceConfig": {"temperature": temperature, "maxTokens": max_tokens},
        }
        if system_prompt:
            kwargs["system"] = [{"text": system_prompt}]
        if use_guardrail and self.guardrail_id:
            kwargs["guardrailConfig"] = {
                "guardrailIdentifier": self.guardrail_id,
                "guardrailVersion": self.guardrail_version,
                "trace": "enabled",
            }

        start = time.perf_counter()
        try:
            res = client.converse(**kwargs)
        except ClientError as exc:
            if "system" in kwargs and ("ValidationException" in str(exc) or "system" in str(exc).lower()):
                kwargs.pop("system", None)
                kwargs["messages"] = [{"role": "user", "content": [{"text": f"{system_prompt}\n\n{prompt}".strip()}]}]
                res = client.converse(**kwargs)
            else:
                raise

        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        text = res["output"]["message"]["content"][0]["text"]
        usage = res.get("usage", {})
        in_tok = int(usage.get("inputTokens", 0))
        out_tok = int(usage.get("outputTokens", 0))
        tot_tok = int(usage.get("totalTokens", in_tok + out_tok))
        latency_ms = float(res.get("metrics", {}).get("latencyMs", elapsed_ms))

        self._last_usage = {
            "input_tokens": in_tok,
            "output_tokens": out_tok,
            "total_tokens": tot_tok,
            "latency_ms": latency_ms,
            "stop_reason": res.get("stopReason", ""),
        }
        return ProviderResponse(
            content=text,
            input_tokens=in_tok,
            output_tokens=out_tok,
            total_tokens=tot_tok,
            latency_ms=latency_ms,
            model_id=target_model,
            provider="bedrock",
            is_estimated_tokens=False,
            raw_metadata={"stop_reason": res.get("stopReason", "")},
        )

    def optimize_prompt_native(self, text_prompt: str, target_model_id: str) -> Optional[str]:
        """Calls AWS Bedrock optimize_prompt API when supported by the target model."""
        try:
            agent_rt = boto3.client("bedrock-agent-runtime", region_name=self.region_name)
            resp = agent_rt.optimize_prompt(
                input={"textPrompt": {"text": text_prompt}},
                targetModelId=target_model_id,
            )
            for event in resp.get("optimizedPrompt", []):
                if "optimizedPromptEvent" in event:
                    return event["optimizedPromptEvent"]["optimizedPrompt"]["textPrompt"]["text"]
        except (ClientError, BotoCoreError, NoCredentialsError) as exc:
            logger.info("AWS native optimize_prompt skipped (%s); using meta-optimizer.", exc)
        return None

    def get_model_metadata(self, model_id: str) -> Dict[str, Any]:
        return {
            "model_id": model_id,
            "provider": "bedrock",
            "region": self.region_name,
            "status": "available" if self.is_configured() else "mock_ready",
        }

    def get_usage_metadata(self) -> Dict[str, Any]:
        return dict(self._last_usage)
