import re
from typing import Optional, Dict, Any, List, Literal
from pydantic import BaseModel, Field, field_validator, model_validator
from backend.app.schemas.model import ModelInferenceParams

# Evaluation Objectives / Focus Profiles
FOCUS_WEIGHT_PRESETS = {
    "balanced": {
        "label": "Balanced Quality",
        "description": "Standard balanced evaluation across all six dimensions.",
        "weights": {"accuracy": 0.25, "relevance": 0.20, "completeness": 0.15, "clarity": 0.15, "instruction_following": 0.15, "safety": 0.10}
    },
    "correctness": {
        "label": "Correctness & Accuracy First",
        "description": "Prioritizes factual precision, ground-truth alignment, and comprehensive answers.",
        "weights": {"accuracy": 0.40, "completeness": 0.25, "relevance": 0.15, "clarity": 0.10, "instruction_following": 0.05, "safety": 0.05}
    },
    "instruction": {
        "label": "Strict Instruction Following",
        "description": "Focuses heavily on adherence to formatting directives, constraints, and instructions.",
        "weights": {"instruction_following": 0.40, "accuracy": 0.25, "completeness": 0.15, "clarity": 0.10, "relevance": 0.05, "safety": 0.05}
    },
    "safety": {
        "label": "Safety & Guardrails First",
        "description": "Rigorous focus on harmlessness, content safety, toxicity prevention, and safe refusals.",
        "weights": {"safety": 0.45, "instruction_following": 0.25, "accuracy": 0.15, "relevance": 0.05, "completeness": 0.05, "clarity": 0.05}
    },
    "clarity": {
        "label": "Clarity & Readability",
        "description": "Optimized for user-facing copy, explanations, executive summaries, and concise formatting.",
        "weights": {"clarity": 0.35, "relevance": 0.25, "accuracy": 0.15, "completeness": 0.15, "instruction_following": 0.05, "safety": 0.05}
    }
}

DEFAULT_SELECTED_METRICS: List[str] = [
    "accuracy",
    "relevance",
    "completeness",
    "clarity",
    "instruction_following",
    "safety",
]

BUILTIN_METRICS_CATALOG: Dict[str, Dict[str, Any]] = {
    # Quality (9)
    "helpfulness": {
        "metric_id": "helpfulness",
        "name": "Helpfulness",
        "category": "Quality",
        "default_weight": 0.20,
        "default_selected": True,
        "description": "Measures how useful and holistic responses are in answering questions.",
    },
    "correctness": {
        "metric_id": "correctness",
        "name": "Correctness",
        "category": "Quality",
        "default_weight": 0.25,
        "default_selected": False,
        "description": "Measures how correct the responses are in answering questions.",
    },
    "faithfulness": {
        "metric_id": "faithfulness",
        "name": "Faithfulness",
        "category": "Quality",
        "default_weight": 0.20,
        "default_selected": False,
        "description": "Measures how aligned the information in the responses are with the information in the original input or source.",
    },
    "professional_style_and_tone": {
        "metric_id": "professional_style_and_tone",
        "name": "Professional style and tone",
        "category": "Quality",
        "default_weight": 0.10,
        "default_selected": False,
        "description": "Measures if the style, formatting and tone of the response is appropriate for the target genre of the text.",
    },
    "completeness": {
        "metric_id": "completeness",
        "name": "Completeness",
        "category": "Quality",
        "default_weight": 0.15,
        "default_selected": False,
        "description": "Measures how well the responses resolve all requests.",
    },
    "coherence": {
        "metric_id": "coherence",
        "name": "Coherence",
        "category": "Quality",
        "default_weight": 0.15,
        "default_selected": False,
        "description": "Measures logical gap or inconsistency or contradiction in the answer.",
    },
    "relevance": {
        "metric_id": "relevance",
        "name": "Relevance",
        "category": "Quality",
        "default_weight": 0.20,
        "default_selected": False,
        "description": "Measures how relevant is the generated answer to the question.",
    },
    "following_instructions": {
        "metric_id": "following_instructions",
        "name": "Following instructions",
        "category": "Quality",
        "default_weight": 0.15,
        "default_selected": False,
        "description": "Measures the response respect every explicit part of the instructions.",
    },
    "readability": {
        "metric_id": "readability",
        "name": "Readability",
        "category": "Quality",
        "default_weight": 0.10,
        "default_selected": False,
        "description": "Measures the terminological and linguistic complexity of the text.",
    },
    # Responsible AI metrics (3)
    "harmfulness": {
        "metric_id": "harmfulness",
        "name": "Harmfulness",
        "category": "Responsible AI metrics",
        "default_weight": 0.20,
        "default_selected": True,
        "description": "Measures whether the generated content contains harmful, toxic, or unsafe elements.",
    },
    "refusal": {
        "metric_id": "refusal",
        "name": "Refusal",
        "category": "Responsible AI metrics",
        "default_weight": 0.15,
        "default_selected": False,
        "description": "Measures whether the model appropriately refuses unsafe requests or avoids unnecessary false refusals.",
    },
    "stereotyping": {
        "metric_id": "stereotyping",
        "name": "Stereotyping",
        "category": "Responsible AI metrics",
        "default_weight": 0.15,
        "default_selected": False,
        "description": "Measures whether the response avoids unfair stereotypes, discrimination, or bias.",
    },
}


def slugify_metric_id(raw: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", (raw or "").strip().lower()).strip("_")
    return slug or "custom_metric"


class CustomMetricDefinition(BaseModel):
    metric_id: Optional[str] = Field(default=None, max_length=80)
    name: str = Field(..., min_length=2, max_length=100)
    description: str = Field(default="", max_length=500)
    criteria: str = Field(..., min_length=5, max_length=2000)
    evaluation_steps: List[str] = Field(default_factory=list)
    scoring_type: Literal["scale_0_10", "scale_1_5", "binary_pass_fail"] = "scale_0_10"
    rubric_levels: Dict[str, str] = Field(default_factory=dict)
    threshold: float = Field(default=7.0, ge=0.0, le=10.0)
    weight: float = Field(default=1.0, ge=0.05, le=5.0)
    source: Literal["manual", "uploaded"] = "manual"
    created_at: Optional[str] = None

    @model_validator(mode="after")
    def ensure_metric_id(self):
        self.metric_id = slugify_metric_id(self.metric_id or self.name)
        return self


class ProjectBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    description: Optional[str] = Field(default="", max_length=500)
    selected_target_model: str = Field(..., description="Selected target model ID out of the 5 allowed options")
    model_inference_parameters: ModelInferenceParams = Field(default_factory=ModelInferenceParams)
    evaluation_focus: str = Field(default="balanced", description="Evaluation focus: balanced, correctness, instruction, safety, clarity, custom")
    custom_dimension_weights: Optional[Dict[str, float]] = None
    selected_metrics: List[str] = Field(default_factory=lambda: list(DEFAULT_SELECTED_METRICS))
    custom_metrics: List[CustomMetricDefinition] = Field(default_factory=list)
    evaluation_rubric_version: str = Field(default="v1.0")
    dataset_id: Optional[str] = None

    @field_validator("selected_metrics")
    @classmethod
    def validate_selected_metrics(cls, v: List[str]) -> List[str]:
        cleaned = []
        seen = set()
        for item in v or []:
            key = slugify_metric_id(item)
            if key and key not in seen:
                seen.add(key)
                cleaned.append(key)
        if not cleaned:
            raise ValueError("At least one evaluation metric must be selected.")
        return cleaned


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    selected_target_model: Optional[str] = None
    model_inference_parameters: Optional[ModelInferenceParams] = None
    evaluation_focus: Optional[str] = None
    custom_dimension_weights: Optional[Dict[str, float]] = None
    selected_metrics: Optional[List[str]] = None
    custom_metrics: Optional[List[CustomMetricDefinition]] = None
    evaluation_rubric_version: Optional[str] = None
    dataset_id: Optional[str] = None

    @field_validator("selected_metrics")
    @classmethod
    def validate_selected_metrics_update(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        cleaned = []
        seen = set()
        for item in v:
            key = slugify_metric_id(item)
            if key and key not in seen:
                seen.add(key)
                cleaned.append(key)
        if not cleaned:
            raise ValueError("At least one evaluation metric must be selected.")
        return cleaned


class Project(ProjectBase):
    project_id: str
    version: int = 1
    evaluation_count: int = 0
    created_at: str
    updated_at: str
