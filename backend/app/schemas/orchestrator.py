from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


ALLOWED_ORCHESTRATOR_MODULES = [
    "guardrails",
    "prompt_management",
    "static_prompt_eval",
    "execution_prompt_eval",
    "prompt_optimization",
    "full_llm_eval",
]


class OrchestratorExecuteRequest(BaseModel):
    project_id: Optional[str] = None
    selected_modules: List[str] = Field(..., min_length=1)
    # Prompt Management / Evaluation / Optimization inputs
    prompt_id: Optional[str] = None
    version_id: Optional[str] = None
    prompt_content: Optional[str] = None
    target_model_id: Optional[str] = None
    dataset_id: Optional[str] = None
    evaluation_strategy: str = "reference_based"
    # Guardrails inputs
    guardrail_config_id: Optional[str] = None
    guardrail_direction: str = "input"
    guardrail_use_predefined: bool = True
    # Optimization inputs
    optimization_objective: str = "maximize_quality"
    optimization_candidate_count: int = 2
    # Full LLM Eval inputs
    single_prompt: Optional[str] = None
    expected_answer: Optional[str] = None


class OrchestratorExecutionRecord(BaseModel):
    execution_id: str
    tenant_id: str
    project_id: Optional[str] = None
    modules_selected: List[str]
    module_statuses: Dict[str, str] = Field(default_factory=dict)
    module_run_refs: Dict[str, Any] = Field(default_factory=dict)
    module_outputs: Dict[str, Any] = Field(default_factory=dict)
    total_tokens: int = 0
    total_latency_ms: float = 0.0
    total_cost_usd: float = 0.0
    status: str = "completed"
    error_message: Optional[str] = None
    created_by: str
    created_at: str
    completed_at: Optional[str] = None
