from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field
from backend.app.schemas.judge import JudgeEvaluationOutput
from backend.app.schemas.project import CustomMetricDefinition


class TokenUsageDetail(BaseModel):
    input_tokens: int
    output_tokens: int
    total_tokens: int
    is_estimated: bool = False


class EvaluationRequest(BaseModel):
    project_id: str
    target_model_id: Optional[str] = None
    prompt: str = Field(..., min_length=1, description="Evaluation prompt to evaluate")
    expected_answer: Optional[str] = Field(default=None, description="Optional ground truth reference")
    target_response: Optional[str] = Field(default=None, description="Pre-computed response if evaluating external output directly")
    evaluation_mode: str = Field(default="live", description="live (run inference + judge) or direct_judge (evaluate existing output)")
    evaluation_focus: Optional[str] = Field(default=None, description="Focus preset: balanced, correctness, instruction, safety, clarity, custom")
    custom_dimension_weights: Optional[Dict[str, float]] = None
    selected_metrics: Optional[List[str]] = None
    custom_metrics: Optional[List[CustomMetricDefinition]] = None
    inference_parameters: Optional[Dict[str, Any]] = None
    rubric_version: Optional[str] = "v1.0"
    test_case_id: Optional[str] = None
    dataset_id: Optional[str] = None


class EvaluationResult(BaseModel):
    result_id: str
    run_id: str
    project_id: str
    selected_model_id: str
    provider: str = "nvidia"
    evaluation_mode: str = "live"  # live or direct_judge
    evaluation_focus: str = "balanced"
    selected_metrics: List[str] = Field(default_factory=list)
    custom_metrics: List[CustomMetricDefinition] = Field(default_factory=list)
    original_prompt: str
    expected_answer: Optional[str] = None
    target_response: str
    judge_model_id: str
    judge_result: JudgeEvaluationOutput
    target_token_usage: TokenUsageDetail
    judge_token_usage: TokenUsageDetail
    target_latency_ms: float
    judge_latency_ms: float
    total_latency_ms: float
    target_cost_usd: float
    judge_cost_usd: float
    total_cost_usd: float
    rubric_version: str
    model_configuration_snapshot: Dict[str, Any]
    execution_status: str = "completed"  # completed, failed
    error_message: Optional[str] = None
    test_case_id: Optional[str] = None
    dataset_id: Optional[str] = None
    created_at: str


class EvaluationRun(BaseModel):
    run_id: str
    project_id: str
    run_type: str = "single"  # single or dataset
    evaluation_mode: str = "live"
    target_model_id: str
    status: str = "completed"  # running, completed, failed
    total_test_cases: int = 1
    completed_test_cases: int = 1
    average_score: float = 0.0
    total_tokens: int = 0
    total_cost_usd: float = 0.0
    total_latency_ms: float = 0.0
    dataset_id: Optional[str] = None
    results: List[EvaluationResult] = Field(default_factory=list)
    created_at: str
    completed_at: Optional[str] = None
