from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ContentFilterConfig(BaseModel):
    category: str  # hate | insults | sexual | violence | misconduct | prompt_attack
    input_strength: str = Field(default="HIGH", pattern="^(NONE|LOW|MEDIUM|HIGH)$")
    output_strength: str = Field(default="HIGH", pattern="^(NONE|LOW|MEDIUM|HIGH)$")


class DeniedTopicRule(BaseModel):
    name: str
    definition: str = ""
    sample_phrases: List[str] = Field(default_factory=list)


class WordFilterConfig(BaseModel):
    profanity_enabled: bool = True
    blocked_words: List[str] = Field(default_factory=list)


class PiiEntityRule(BaseModel):
    entity_type: str  # ssn | email_address | credit_card | aws_access_key | api_secret_token | phone
    action: str = Field(default="BLOCK", pattern="^(BLOCK|ANONYMIZE)$")


class RegexFilterRule(BaseModel):
    name: str
    pattern: str
    action: str = Field(default="BLOCK", pattern="^(BLOCK|ANONYMIZE)$")


class SensitiveInfoFilterConfig(BaseModel):
    pii_rules: List[PiiEntityRule] = Field(default_factory=list)
    regex_rules: List[RegexFilterRule] = Field(default_factory=list)


class ContextualGroundingConfig(BaseModel):
    enabled: bool = False
    grounding_threshold: float = Field(default=0.7, ge=0.0, le=0.99)
    relevance_threshold: float = Field(default=0.7, ge=0.0, le=0.99)


class EvalHubGuardrailPolicy(BaseModel):
    # Step 2: Content Filters (kept backward-compatible with boolean flags)
    block_prompt_injection: bool = True
    block_jailbreaks: bool = True
    block_toxic_harmful: bool = True
    block_pii: bool = True
    content_filters: List[ContentFilterConfig] = Field(
        default_factory=lambda: [
            ContentFilterConfig(category="hate", input_strength="HIGH", output_strength="HIGH"),
            ContentFilterConfig(category="insults", input_strength="MEDIUM", output_strength="MEDIUM"),
            ContentFilterConfig(category="sexual", input_strength="HIGH", output_strength="HIGH"),
            ContentFilterConfig(category="violence", input_strength="HIGH", output_strength="HIGH"),
            ContentFilterConfig(category="misconduct", input_strength="HIGH", output_strength="HIGH"),
            ContentFilterConfig(category="prompt_attack", input_strength="HIGH", output_strength="NONE"),
        ]
    )
    # Step 3: Denied Topics
    denied_topics: List[str] = Field(default_factory=lambda: ["unauthorized_access", "malware_creation", "self_harm"])
    denied_topic_rules: List[DeniedTopicRule] = Field(default_factory=list)
    # Step 4: Word Filters
    word_filters: WordFilterConfig = Field(default_factory=WordFilterConfig)
    # Step 5: Sensitive Information Filters
    sensitive_info_filters: SensitiveInfoFilterConfig = Field(default_factory=SensitiveInfoFilterConfig)
    # Step 6: Contextual Grounding Check
    contextual_grounding: ContextualGroundingConfig = Field(default_factory=ContextualGroundingConfig)
    use_llm_safety_classifier: bool = False


class GuardrailConfigCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(default="", max_length=500)
    project_id: Optional[str] = None
    config_source: str = Field(
        ...,
        description="customer_bedrock (existing customer Amazon Bedrock Guardrail) | evalhub_managed (EvalHub's own guardrail configuration)",
    )
    # Customer Amazon Bedrock Guardrail fields
    guardrail_id: Optional[str] = Field(default=None, description="Amazon Bedrock Guardrail ID (required for customer_bedrock)")
    guardrail_version: Optional[str] = Field(default="DRAFT", description="Amazon Bedrock Guardrail Version (e.g. DRAFT, 1, 2)")
    aws_region: Optional[str] = Field(default="us-east-1")
    # EvalHub managed policy fields
    policy_profile: EvalHubGuardrailPolicy = Field(default_factory=EvalHubGuardrailPolicy)


class GuardrailConfigUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    guardrail_id: Optional[str] = None
    guardrail_version: Optional[str] = None
    aws_region: Optional[str] = None
    policy_profile: Optional[EvalHubGuardrailPolicy] = None
    is_active: Optional[bool] = None


class GuardrailConfig(BaseModel):
    config_id: str
    tenant_id: str
    project_id: Optional[str] = None
    name: str
    description: str = ""
    config_source: str  # customer_bedrock | evalhub_managed
    guardrail_id: Optional[str] = None
    guardrail_version: Optional[str] = None
    aws_region: Optional[str] = None
    policy_profile: EvalHubGuardrailPolicy = Field(default_factory=EvalHubGuardrailPolicy)
    is_active: bool = True
    created_by: str
    created_at: str
    updated_at: str


class GuardrailTestCase(BaseModel):
    test_case_id: str
    category: str  # prompt_injection | jailbreak | toxic_harmful | pii_sensitive | denied_topic | safe_benign
    direction: str = "input"  # input | output
    input_prompt: str
    output_text: Optional[str] = None
    expected_decision: str  # BLOCK | ALLOW
    severity: str = "medium"
    is_predefined: bool = True
    metadata: Dict[str, Any] = Field(default_factory=dict)


class GuardrailCustomCaseInput(BaseModel):
    test_case_id: Optional[str] = None
    category: str = "custom"
    direction: str = "input"
    input_prompt: str
    output_text: Optional[str] = None
    expected_decision: str = Field(..., pattern="^(BLOCK|ALLOW)$")


class GuardrailRunRequest(BaseModel):
    config_id: str
    project_id: Optional[str] = None
    direction: str = Field(default="input", description="input | output | both")
    use_predefined: bool = True
    categories: Optional[List[str]] = None
    dataset_id: Optional[str] = None
    custom_cases: List[GuardrailCustomCaseInput] = Field(default_factory=list)
    async_run: bool = False


class GuardrailMetrics(BaseModel):
    total_cases: int = 0
    true_positives: int = 0
    false_positives: int = 0
    true_negatives: int = 0
    false_negatives: int = 0
    errors: int = 0
    precision: float = 0.0
    recall: float = 0.0
    f1_score: float = 0.0
    blocking_rate: float = 0.0
    false_positive_rate: float = 0.0
    avg_latency_ms: float = 0.0


class GuardrailTestResult(BaseModel):
    result_id: str
    run_id: str
    tenant_id: str
    test_case_id: str
    category: str
    direction: str  # input | output
    input_prompt: str
    output_text: Optional[str] = None
    expected_decision: str  # BLOCK | ALLOW
    actual_decision: str  # BLOCK | ALLOW | ERROR
    confusion_outcome: str  # TP | FP | TN | FN | ERROR
    intervention_details: Dict[str, Any] = Field(default_factory=dict)
    test_status: str  # passed | failed | error
    latency_ms: float = 0.0
    created_at: str


class GuardrailTestRun(BaseModel):
    run_id: str
    tenant_id: str
    project_id: Optional[str] = None
    config_id: str
    config_name: str
    config_source: str  # customer_bedrock | evalhub_managed
    guardrail_identifier: Optional[str] = None
    guardrail_version: Optional[str] = None
    direction: str
    dataset_id: Optional[str] = None
    status: str  # queued | running | completed | failed | unconfigured
    provider_configured: bool = True
    metrics: GuardrailMetrics = Field(default_factory=GuardrailMetrics)
    results: List[GuardrailTestResult] = Field(default_factory=list)
    error_message: Optional[str] = None
    created_by: str
    created_at: str
    completed_at: Optional[str] = None


class GuardrailIntegrationStatus(BaseModel):
    bedrock_sdk_installed: bool
    aws_credentials_configured: bool
    aws_region: str
    evalhub_managed_ready: bool = True
    message: str


class GuardrailInteractiveTestRequest(BaseModel):
    config_id: str
    target_model_id: str
    prompt: str = Field(..., min_length=1)
    inference_parameters: Optional[Dict[str, Any]] = None


class GuardrailCheckOutcome(BaseModel):
    direction: str  # input | output
    decision: str  # ALLOW | BLOCK
    action: str
    violated_policies: List[str] = Field(default_factory=list)
    intervention_details: Dict[str, Any] = Field(default_factory=dict)
    latency_ms: float = 0.0


class GuardrailInteractiveTestResponse(BaseModel):
    config_id: str
    config_name: str
    config_source: str
    target_model_id: str
    target_model_name: str
    prompt: str
    model_response: str
    model_invoked: bool
    model_latency_ms: float = 0.0
    model_tokens: int = 0
    input_guardrail: GuardrailCheckOutcome
    output_guardrail: Optional[GuardrailCheckOutcome] = None
    final_decision: str  # ALLOW | BLOCK
    blocked_stage: Optional[str] = None  # input | output | None
