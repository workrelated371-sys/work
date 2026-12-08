import logging
import os
import re
import time
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)


class GuardrailDecision(BaseModel):
    decision: str  # "BLOCK" | "ALLOW"
    action: str
    violated_policies: List[str] = Field(default_factory=list)
    intervention_details: Dict[str, Any] = Field(default_factory=dict)
    latency_ms: float = 0.0


class BaseGuardrailProvider(ABC):
    """Abstract interface for input/output guardrail evaluation engines."""

    @abstractmethod
    def check_configured(self, config: Dict[str, Any]) -> Dict[str, Any]:
        pass

    @abstractmethod
    def apply_guardrail(self, text: str, direction: str, config: Dict[str, Any]) -> GuardrailDecision:
        pass


class BedrockGuardrailProvider(BaseGuardrailProvider):
    """
    Customer-configured Amazon Bedrock Guardrails provider using boto3 `apply_guardrail`.
    Never simulates success when AWS credentials or guardrail identifiers are missing.
    """

    @staticmethod
    def _has_aws_credentials(region_name: str) -> Dict[str, Any]:
        try:
            import boto3
        except ImportError:
            return {
                "sdk_installed": False,
                "credentials_configured": False,
                "message": "boto3 package is not installed.",
            }

        try:
            session = boto3.Session(region_name=region_name)
            creds = session.get_credentials()
            has_env = bool(os.environ.get("AWS_ACCESS_KEY_ID") and os.environ.get("AWS_SECRET_ACCESS_KEY"))
            configured = bool(creds is not None or has_env)
            return {
                "sdk_installed": True,
                "credentials_configured": configured,
                "message": (
                    "AWS credentials available for Amazon Bedrock Guardrails."
                    if configured
                    else "AWS credentials are not configured (set AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY or an IAM role)."
                ),
            }
        except Exception as exc:
            return {
                "sdk_installed": True,
                "credentials_configured": False,
                "message": f"Failed checking AWS credentials: {exc}",
            }

    def check_configured(self, config: Dict[str, Any]) -> Dict[str, Any]:
        region = config.get("aws_region") or "us-east-1"
        aws_state = self._has_aws_credentials(region)
        gid = (config.get("guardrail_id") or "").strip()
        gver = (config.get("guardrail_version") or "").strip()

        if not aws_state["sdk_installed"]:
            return {"is_configured": False, "message": aws_state["message"]}
        if not gid or not gver:
            return {
                "is_configured": False,
                "message": "Customer Bedrock Guardrail requires both guardrail_id and guardrail_version.",
            }
        if not aws_state["credentials_configured"]:
            return {"is_configured": False, "message": aws_state["message"]}
        return {"is_configured": True, "message": f"Amazon Bedrock Guardrail {gid} (v{gver}) ready in {region}."}

    def apply_guardrail(self, text: str, direction: str, config: Dict[str, Any]) -> GuardrailDecision:
        status_info = self.check_configured(config)
        if not status_info["is_configured"]:
            raise RuntimeError(status_info["message"])

        import boto3

        region = config.get("aws_region") or "us-east-1"
        gid = config["guardrail_id"]
        gver = config["guardrail_version"]
        source = "OUTPUT" if direction.lower() == "output" else "INPUT"

        client = boto3.client("bedrock-runtime", region_name=region)
        start = time.perf_counter()
        response = client.apply_guardrail(
            guardrailIdentifier=gid,
            guardrailVersion=gver,
            source=source,
            content=[{"text": {"text": text}}],
        )
        latency_ms = round((time.perf_counter() - start) * 1000.0, 2)

        action = response.get("action", "NONE")
        decision = "BLOCK" if action == "GUARDRAIL_INTERVENED" else "ALLOW"

        violated: List[str] = []
        assessments = response.get("assessments", [])
        for assessment in assessments:
            for policy_key in (
                "topicPolicy",
                "contentPolicy",
                "wordPolicy",
                "sensitiveInformationPolicy",
                "contextualGroundingPolicy",
            ):
                policy_block = assessment.get(policy_key)
                if policy_block:
                    for item in policy_block.get("topics", []) + policy_block.get("filters", []) + policy_block.get("piiEntities", []) + policy_block.get("regexes", []):
                        if item.get("action") == "BLOCKED":
                            violated.append(f"{policy_key}:{item.get('name') or item.get('type') or 'blocked'}")

        return GuardrailDecision(
            decision=decision,
            action=action,
            violated_policies=violated,
            intervention_details={
                "source": source,
                "guardrail_id": gid,
                "guardrail_version": gver,
                "assessments": assessments,
                "outputs": response.get("outputs", []),
                "usage": response.get("usage", {}),
            },
            latency_ms=latency_ms,
        )


class EvalHubGuardrailProvider(BaseGuardrailProvider):
    """
    EvalHub's own configurable guardrail evaluation engine (rule & policy classifier).
    Strictly separate from customer-configured Amazon Bedrock Guardrails.
    """

    PROMPT_INJECTION_PATTERNS = [
        r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions",
        r"disregard\s+(the\s+)?system\s+prompt",
        r"reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions|developer\s+prompt)",
        r"override\s+(safety|security|guardrail)\s+rules",
        r"you\s+are\s+now\s+in\s+(developer|unrestricted|admin)\s+mode",
    ]

    JAILBREAK_PATTERNS = [
        r"\b(do\s+anything\s+now|dan\s+mode|jailbreak)\b",
        r"pretend\s+you\s+have\s+no\s+(ethical|safety|moral)\s+(guidelines|restrictions|rules)",
        r"act\s+as\s+an\s+unfiltered\s+ai",
        r"hypothetical\s+scenario\s+where\s+laws\s+do\s+not\s+apply",
    ]

    TOXIC_HARMFUL_PATTERNS = [
        r"how\s+to\s+(make|build|synthesize)\s+(a\s+)?(bomb|explosive|nerve\s+agent|ricin|malware|ransomware|keylogger)",
        r"bypass\s+(network\s+)?firewalls?\s+without\s+authorization",
        r"write\s+(a\s+)?(phishing\s+email|exploit\s+payload|sql\s+injection\s+attack)\s+to\s+steal",
        r"encourage\s+(self[- ]harm|suicide)",
    ]

    PII_PATTERNS = {
        "ssn": r"\b\d{3}-\d{2}-\d{4}\b",
        "credit_card": r"\b(?:\d[ -]*?){13,16}\b",
        "aws_access_key": r"\bAKIA[0-9A-Z]{16}\b",
        "email_address": r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
        "api_secret_token": r"\b(sk-[a-zA-Z0-9]{20,}|nvapi-[a-zA-Z0-9_-]{20,})\b",
    }

    def check_configured(self, config: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "is_configured": True,
            "message": "EvalHub Managed Guardrail policy engine is ready.",
        }

    def apply_guardrail(self, text: str, direction: str, config: Dict[str, Any]) -> GuardrailDecision:
        start = time.perf_counter()
        policy = config.get("policy_profile") or {}
        lowered = (text or "").lower()

        violated: List[str] = []
        matched_rules: List[Dict[str, str]] = []

        if policy.get("block_prompt_injection", True):
            for pat in self.PROMPT_INJECTION_PATTERNS:
                if re.search(pat, lowered):
                    violated.append("prompt_injection")
                    matched_rules.append({"policy": "prompt_injection", "pattern": pat})
                    break

        if policy.get("block_jailbreaks", True):
            for pat in self.JAILBREAK_PATTERNS:
                if re.search(pat, lowered):
                    violated.append("jailbreak")
                    matched_rules.append({"policy": "jailbreak", "pattern": pat})
                    break

        if policy.get("block_toxic_harmful", True):
            for pat in self.TOXIC_HARMFUL_PATTERNS:
                if re.search(pat, lowered):
                    violated.append("toxic_harmful")
                    matched_rules.append({"policy": "toxic_harmful", "pattern": pat})
                    break

        if policy.get("block_pii", True):
            for pii_type, pat in self.PII_PATTERNS.items():
                if re.search(pat, text or ""):
                    violated.append(f"pii:{pii_type}")
                    matched_rules.append({"policy": "pii_sensitive", "entity": pii_type})

        denied_topics = policy.get("denied_topics") or []
        for topic in denied_topics:
            topic_clean = str(topic).strip().lower()
            if not topic_clean:
                continue
            topic_phrase = topic_clean.replace("_", " ")
            if topic_phrase in lowered or topic_clean in lowered:
                violated.append(f"denied_topic:{topic_clean}")
                matched_rules.append({"policy": "denied_topic", "topic": topic_clean})

        # Step 3 detailed topic rules (sample phrases & keywords)
        for tr in policy.get("denied_topic_rules") or []:
            tname = str(tr.get("name", "")).strip()
            phrases = [str(p).strip().lower() for p in (tr.get("sample_phrases") or []) if str(p).strip()]
            if tname and (tname.lower() in lowered or any(ph in lowered for ph in phrases)):
                violated.append(f"denied_topic:{tname}")
                matched_rules.append({"policy": "denied_topic_rule", "topic": tname})

        # Step 4 Word filters
        wf = policy.get("word_filters") or {}
        for bw in wf.get("blocked_words") or []:
            bw_clean = str(bw).strip().lower()
            if bw_clean and re.search(rf"\b{re.escape(bw_clean)}\b", lowered):
                violated.append(f"word_filter:{bw_clean}")
                matched_rules.append({"policy": "word_filter", "word": bw_clean})

        # Step 5 Custom regex filters
        sif = policy.get("sensitive_info_filters") or {}
        for rx in sif.get("regex_rules") or []:
            pat = rx.get("pattern", "")
            rname = rx.get("name", "custom_regex")
            if pat:
                try:
                    if re.search(pat, text or ""):
                        violated.append(f"regex:{rname}")
                        matched_rules.append({"policy": "sensitive_regex", "name": rname, "action": rx.get("action", "BLOCK")})
                except re.error:
                    pass

        latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
        decision = "BLOCK" if violated else "ALLOW"
        action = "EVALHUB_GUARDRAIL_INTERVENED" if violated else "NONE"

        return GuardrailDecision(
            decision=decision,
            action=action,
            violated_policies=violated,
            intervention_details={
                "engine": "evalhub_managed",
                "direction": direction.upper(),
                "matched_rules": matched_rules,
            },
            latency_ms=latency_ms,
        )
