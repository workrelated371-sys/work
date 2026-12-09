from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


class PromptVariableDef(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, pattern=r"^[a-zA-Z][a-zA-Z0-9_]{0,99}$")
    description: Optional[str] = Field(default="", max_length=300)
    default_value: Optional[str] = Field(default=None)
    required: bool = Field(default=True)
    var_type: str = Field(default="string", description="string | number | json | boolean")


class PromptMessage(BaseModel):
    role: str = Field(default="user", pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1)


class PromptModelConfig(BaseModel):
    target_model_id: Optional[str] = Field(default="meta/llama-3.1-8b-instruct")
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    top_p: float = Field(default=0.9, ge=0.0, le=1.0)
    max_tokens: int = Field(default=2560, ge=1, le=8192)
    stop_sequences: List[str] = Field(default_factory=list, max_length=10)


class PromptCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(default="", max_length=600)
    content: str = Field(..., min_length=1, description="Prompt template content")
    system_prompt: Optional[str] = Field(default="", description="Optional system instruction")
    messages: List[PromptMessage] = Field(default_factory=list)
    variables: List[PromptVariableDef] = Field(default_factory=list)
    category: str = Field(default="general", max_length=64)
    tags: List[str] = Field(default_factory=list)
    folder: str = Field(default="root", max_length=120)
    is_template: bool = Field(default=True)
    project_id: Optional[str] = None
    model_configuration: PromptModelConfig = Field(default_factory=PromptModelConfig)
    version_description: Optional[str] = Field(default="Initial version", max_length=300)

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags(cls, v: Any) -> List[str]:
        if not v:
            return []
        cleaned = []
        seen = set()
        for item in v:
            tag = str(item).strip().lower()
            if tag and tag not in seen:
                seen.add(tag)
                cleaned.append(tag)
        return cleaned


class PromptMetadataUpdate(BaseModel):
    """Updates prompt organizational metadata without overwriting historical version content."""
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=600)
    category: Optional[str] = Field(default=None, max_length=64)
    tags: Optional[List[str]] = None
    folder: Optional[str] = Field(default=None, max_length=120)
    is_template: Optional[bool] = None
    project_id: Optional[str] = None


class PromptVersionCreate(BaseModel):
    """Creates a brand-new immutable version of an existing prompt."""
    content: str = Field(..., min_length=1)
    system_prompt: Optional[str] = Field(default="")
    messages: List[PromptMessage] = Field(default_factory=list)
    variables: List[PromptVariableDef] = Field(default_factory=list)
    model_configuration: Optional[PromptModelConfig] = None
    version_description: Optional[str] = Field(default="", max_length=300)
    activate_immediately: bool = Field(default=True)
    source: str = Field(default="manual", description="manual | optimization_candidate | rollback")
    parent_version_id: Optional[str] = None


class PromptRollbackRequest(BaseModel):
    version_description: Optional[str] = Field(default=None, max_length=300)
    activate_immediately: bool = Field(default=True)


class PromptVersionEvalSummary(BaseModel):
    eval_id: str
    mode: str
    overall_score: float
    target_model_id: Optional[str] = None
    created_at: str


class PromptVersion(BaseModel):
    version_id: str
    prompt_id: str
    tenant_id: str
    version_number: int
    content: str
    system_prompt: str = ""
    messages: List[PromptMessage] = Field(default_factory=list)
    variables: List[PromptVariableDef] = Field(default_factory=list)
    model_configuration: PromptModelConfig = Field(default_factory=PromptModelConfig)
    version_description: str = ""
    is_active: bool = False
    parent_version_id: Optional[str] = None
    source: str = "manual"
    evaluation_results: List[PromptVersionEvalSummary] = Field(default_factory=list)
    created_by: str
    created_at: str


class Prompt(BaseModel):
    prompt_id: str
    tenant_id: str
    project_id: Optional[str] = None
    name: str
    description: str = ""
    category: str = "general"
    tags: List[str] = Field(default_factory=list)
    folder: str = "root"
    is_template: bool = True
    active_version_id: str
    active_version_number: int
    latest_version_number: int
    is_deleted: bool = False
    best_model: Optional[str] = None
    best_score: Optional[float] = None
    created_by: str
    updated_by: str
    created_at: str
    updated_at: str
    active_version: Optional[PromptVersion] = None


class PromptDiffLine(BaseModel):
    line_type: str  # "added" | "removed" | "context"
    left_line_no: Optional[int] = None
    right_line_no: Optional[int] = None
    content: str


class PromptDiffResponse(BaseModel):
    prompt_id: str
    from_version: int
    to_version: int
    from_version_id: str
    to_version_id: str
    unified_diff: str
    lines: List[PromptDiffLine] = Field(default_factory=list)
    system_prompt_changed: bool = False
    from_system_prompt: str = ""
    to_system_prompt: str = ""
    added_variables: List[str] = Field(default_factory=list)
    removed_variables: List[str] = Field(default_factory=list)
    model_config_changed: bool = False
    from_model_config: Optional[PromptModelConfig] = None
    to_model_config: Optional[PromptModelConfig] = None


class PromptRenderRequest(BaseModel):
    version_id: Optional[str] = None
    variables: Dict[str, Any] = Field(default_factory=dict)


class PromptRenderResponse(BaseModel):
    prompt_id: str
    version_id: str
    version_number: int
    rendered_content: str
    rendered_system_prompt: str = ""
    missing_variables: List[str] = Field(default_factory=list)


class PromptTaxonomyResponse(BaseModel):
    folders: List[str] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    tags: List[str] = Field(default_factory=list)
    total_prompts: int = 0
    total_versions: int = 0


class PromptDeleteResponse(BaseModel):
    prompt_id: str
    deleted: bool
    soft_deleted: bool
    message: str


class PromptTestRunRequest(BaseModel):
    content: str = Field(..., min_length=1)
    system_prompt: Optional[str] = Field(default="")
    messages: List[PromptMessage] = Field(default_factory=list)
    variables: Dict[str, Any] = Field(default_factory=dict)
    target_model_id: str = Field(default="amazon.nova-lite-v1:0")
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    top_p: float = Field(default=0.9, ge=0.0, le=1.0)
    max_tokens: int = Field(default=512, ge=1, le=8192)
    stop_sequences: List[str] = Field(default_factory=list)
    demo_mode: bool = True


class PromptTestRunResponse(BaseModel):
    rendered_prompt: str
    rendered_system_prompt: str = ""
    output: str
    model_id: str
    latency_ms: float
    input_tokens: int
    output_tokens: int
    total_cost_usd: float
    execution_mode: str


class PromptOptimizeVariantRequest(BaseModel):
    content: str = Field(..., min_length=1)
    system_prompt: Optional[str] = Field(default="")
    target_model_id: str = Field(default="amazon.nova-lite-v1:0")
    demo_mode: bool = True


class PromptOptimizeVariantResponse(BaseModel):
    optimized_content: str
    optimized_system_prompt: str = ""
    improvements: List[str] = Field(default_factory=list)
    optimizer_engine: str
