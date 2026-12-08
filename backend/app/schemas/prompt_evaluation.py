from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator
from backend.app.schemas.evaluation import TokenUsageDetail


STATIC_DEFAULT_WEIGHTS: Dict[str, float] = {
    "clarity": 0.15,
    "specificity": 0.15,
    "completeness": 0.125,
    "ambiguity": 0.125,
    "instruction_consistency": 0.125,
    "constraint_adherence": 0.125,
    "context_sufficiency": 0.10,
    "output_format_specification": 0.10,
}

EXECUTION_DEFAULT_WEIGHTS: Dict[str, float] = {
    "response_correctness": 0.22,
    "relevance": 0.16,
    "completeness": 0.16,
    "coherence": 0.12,
    "instruction_adherence": 0.14,
    "response_consistency": 0.10,
    "hallucination": 0.10,
}


class StaticCriterionScores(BaseModel):
    clarity: float = Field(..., ge=0.0, le=10.0)
    specificity: float = Field(..., ge=0.0, le=10.0)
    completeness: float = Field(..., ge=0.0, le=10.0)
    ambiguity: float = Field(..., ge=0.0, le=10.0)
    instruction_consistency: float = Field(..., ge=0.0, le=10.0)
    constraint_adherence: float = Field(..., ge=0.0, le=10.0)
    context_sufficiency: float = Field(..., ge=0.0, le=10.0)
    output_format_specification: float = Field(..., ge=0.0, le=10.0)


class StaticPromptEvaluationOutput(BaseModel):
    criterion_scores: StaticCriterionScores
    overall_score: float = Field(..., ge=0.0, le=10.0)
    reasoning: str = Field(..., min_length=5)
    weaknesses: List[str] = Field(default_factory=list)
    improvement_suggestions: List[str] = Field(default_factory=list)

    @field_validator("overall_score", mode="before")
    @classmethod
    def clamp_overall(cls, v: Any) -> float:
        if isinstance(v, (int, float)):
            return round(max(0.0, min(10.0, float(v))), 2)
        return v


class StaticPromptEvalRequest(BaseModel):
    prompt_id: Optional[str] = None
    version_id: Optional[str] = None
    prompt_content: Optional[str] = None
    system_prompt: Optional[str] = ""
    project_id: Optional[str] = None
    custom_weights: Optional[Dict[str, float]] = None


class ExecutionCriterionScores(BaseModel):
    response_correctness: float = Field(..., ge=0.0, le=10.0)
    relevance: float = Field(..., ge=0.0, le=10.0)
    completeness: float = Field(..., ge=0.0, le=10.0)
    coherence: float = Field(..., ge=0.0, le=10.0)
    instruction_adherence: float = Field(..., ge=0.0, le=10.0)
    response_consistency: float = Field(..., ge=0.0, le=10.0)
    hallucination: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    hallucination_assessed: bool = Field(default=True)
    hallucination_note: str = Field(default="")


class ExecutionJudgeOutput(BaseModel):
    criterion_scores: ExecutionCriterionScores
    overall_score: float = Field(..., ge=0.0, le=10.0)
    reasoning: str = Field(..., min_length=5)
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)

    @field_validator("overall_score", mode="before")
    @classmethod
    def clamp_overall(cls, v: Any) -> float:
        if isinstance(v, (int, float)):
            return round(max(0.0, min(10.0, float(v))), 2)
        return v


class ExecutionPromptEvalRequest(BaseModel):
    prompt_id: str
    version_id: Optional[str] = None
    target_model_id: Optional[str] = None
    dataset_id: str
    evaluation_strategy: str = Field(default="reference_based", description="reference_based | rubric_based")
    metric_weights: Optional[Dict[str, float]] = None
    inference_parameters: Optional[Dict[str, Any]] = None
    project_id: Optional[str] = None
    async_run: bool = Field(default=False)


class PromptEvaluationResultItem(BaseModel):
    eval_result_id: str
    eval_id: str
    tenant_id: str
    test_case_id: str
    rendered_prompt: str
    rendered_system_prompt: str = ""
    expected_answer: Optional[str] = None
    target_response: str
    scores: ExecutionCriterionScores
    overall_score: float
    judge_reasoning: str
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    target_token_usage: TokenUsageDetail
    judge_token_usage: TokenUsageDetail
    target_latency_ms: float
    judge_latency_ms: float
    total_latency_ms: float
    cost_usd: float
    created_at: str


class ExecutionPromptSummary(BaseModel):
    response_correctness: float = 0.0
    relevance: float = 0.0
    completeness: float = 0.0
    coherence: float = 0.0
    instruction_adherence: float = 0.0
    response_consistency: float = 0.0
    hallucination: Optional[float] = None
    hallucination_assessed_count: int = 0
    overall_score: float = 0.0
    total_test_cases: int = 0
    completed_test_cases: int = 0
    total_tokens: int = 0
    total_cost_usd: float = 0.0
    avg_latency_ms: float = 0.0
    aggregated_strengths: List[str] = Field(default_factory=list)
    aggregated_weaknesses: List[str] = Field(default_factory=list)


class PromptEvaluationRecord(BaseModel):
    eval_id: str
    tenant_id: str
    project_id: Optional[str] = None
    prompt_id: Optional[str] = None
    prompt_name: Optional[str] = None
    version_id: Optional[str] = None
    version_number: Optional[int] = None
    mode: str  # "static" | "execution"
    target_model_id: Optional[str] = None
    dataset_id: Optional[str] = None
    evaluation_strategy: Optional[str] = None
    status: str = "completed"  # queued | running | completed | failed | unconfigured
    static_output: Optional[StaticPromptEvaluationOutput] = None
    execution_summary: Optional[ExecutionPromptSummary] = None
    results: List[PromptEvaluationResultItem] = Field(default_factory=list)
    judge_model_id: str
    token_usage: Optional[TokenUsageDetail] = None
    latency_ms: float = 0.0
    cost_usd: float = 0.0
    error_message: Optional[str] = None
    created_by: str
    created_at: str
    completed_at: Optional[str] = None


class PromptEvalStatusResponse(BaseModel):
    provider: str
    is_configured: bool
    key_source: str
    judge_model_id: str
    message: str
