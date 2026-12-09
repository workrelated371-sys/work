from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


OPTIMIZATION_OBJECTIVES = {
    "maximize_quality": {
        "label": "Maximize Response Quality",
        "description": "Prioritizes highest overall quality, correctness, completeness, and instruction adherence.",
    },
    "reduce_tokens": {
        "label": "Reduce Token Consumption",
        "description": "Optimizes for minimal input + output tokens while maintaining strong quality.",
    },
    "reduce_latency": {
        "label": "Reduce Latency",
        "description": "Minimizes generation turnaround time through concise instructions and bounded outputs.",
    },
    "reduce_cost": {
        "label": "Reduce Inference Cost",
        "description": "Optimizes for lowest total USD inference cost without severe quality degradation.",
    },
    "balanced": {
        "label": "Balance Quality, Latency & Cost",
        "description": "Weighted trade-off rewarding quality improvements alongside token, latency, and cost efficiency.",
    },
}


class OptimizationJobCreate(BaseModel):
    prompt_id: str
    version_id: Optional[str] = None
    target_model_id: Optional[str] = None
    target_model_ids: List[str] = Field(default_factory=list, max_length=5, description="Up to 5 target models for multi-model optimization")
    baseline_model_id: Optional[str] = Field(default=None, description="Baseline model selected from target_model_ids for A/B comparison")
    dataset_id: str
    objective: str = Field(default="maximize_quality", description="maximize_quality | reduce_tokens | reduce_latency | reduce_cost | balanced")
    candidate_count: int = Field(default=2, ge=1, le=5)
    evaluation_strategy: str = Field(default="reference_based")
    evaluation_metric: str = Field(default="overall_score", description="overall_score | correctness | relevance | completeness | instruction_adherence")
    steering_criteria: Optional[str] = Field(default="", max_length=600, description="Short natural-language rewriting guidance")
    custom_instructions: Optional[str] = Field(default="", max_length=600)
    project_id: Optional[str] = None
    async_run: bool = False


class CandidateComparisonMetrics(BaseModel):
    overall_score: float = 0.0
    response_correctness: float = 0.0
    relevance: float = 0.0
    completeness: float = 0.0
    instruction_adherence: float = 0.0
    avg_latency_ms: float = 0.0
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    total_cost_usd: float = 0.0


class CandidateDeltas(BaseModel):
    quality_delta: float = 0.0
    correctness_delta: float = 0.0
    latency_delta_ms: float = 0.0
    token_delta: int = 0
    cost_delta_usd: float = 0.0


class OptimizationCandidate(BaseModel):
    candidate_id: str
    job_id: str
    tenant_id: str
    rank: int = 0
    is_baseline: bool = False
    is_recommended: bool = False
    prompt_content: str
    system_prompt: str = ""
    optimization_rationale: str = ""
    eval_id: Optional[str] = None
    metrics: CandidateComparisonMetrics = Field(default_factory=CandidateComparisonMetrics)
    deltas_vs_baseline: CandidateDeltas = Field(default_factory=CandidateDeltas)
    comparison_explanation: str = ""
    decision_status: str = "pending"  # pending | accepted | edited_and_accepted | rejected
    saved_version_id: Optional[str] = None
    saved_version_number: Optional[int] = None
    created_at: str


class ModelOptimizationBreakdown(BaseModel):
    model_id: str
    model_name: str
    is_baseline_model: bool = False
    initial_metrics: CandidateComparisonMetrics = Field(default_factory=CandidateComparisonMetrics)
    best_candidate_id: Optional[str] = None
    optimized_metrics: CandidateComparisonMetrics = Field(default_factory=CandidateComparisonMetrics)
    deltas_initial_to_optimized: CandidateDeltas = Field(default_factory=CandidateDeltas)
    deltas_vs_baseline_initial: CandidateDeltas = Field(default_factory=CandidateDeltas)


class OptimizationJob(BaseModel):
    job_id: str
    tenant_id: str
    project_id: Optional[str] = None
    source_prompt_id: str
    source_prompt_name: str
    source_version_id: str
    source_version_number: int
    target_model_id: str
    target_model_ids: List[str] = Field(default_factory=list)
    baseline_model_id: Optional[str] = None
    dataset_id: str
    objective: str
    candidate_count: int
    evaluation_strategy: str = "reference_based"
    evaluation_metric: str = "overall_score"
    steering_criteria: str = ""
    status: str  # queued | evaluating_baseline | generating_candidates | evaluating_candidates | completed | failed
    baseline_eval_id: Optional[str] = None
    recommended_candidate_id: Optional[str] = None
    identified_weaknesses: List[str] = Field(default_factory=list)
    candidates: List[OptimizationCandidate] = Field(default_factory=list)
    model_comparison_matrix: List[ModelOptimizationBreakdown] = Field(default_factory=list)
    total_cost_usd: float = 0.0
    error_message: Optional[str] = None
    created_by: str
    created_at: str
    completed_at: Optional[str] = None


class CandidateDecisionRequest(BaseModel):
    action: str = Field(..., pattern="^(accept|edit_and_accept|reject)$")
    edited_content: Optional[str] = None
    edited_system_prompt: Optional[str] = None
    version_description: Optional[str] = None


class Bedrock5ModelBenchmarkRequest(BaseModel):
    prompt_id: Optional[str] = None
    prompt_name: str = "Workbench Prompt"
    system_prompt: str
    user_template: str
    selected_models: List[str] = Field(default_factory=list)
    context: str = ""
    question: str = ""
    constraints: str = ""
    ground_truth: str = ""
    dataset_id: Optional[str] = None
    sample_limit: int = Field(default=5, ge=1, le=50)
    repeats: int = Field(default=1, ge=1, le=5)
    run_optimizer: bool = True
    demo_mode: bool = True
    guardrails: bool = True
    save_prompt: bool = True
