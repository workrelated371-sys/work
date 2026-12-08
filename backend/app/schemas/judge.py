from typing import Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class JudgeMetricScores(BaseModel):
    model_config = ConfigDict(extra="allow")

    @model_validator(mode="after")
    def validate_and_clamp_scores(self):
        extras = self.model_extra or {}
        for k, v in list(extras.items()):
            clamped = round(max(0.0, min(10.0, float(v))), 2)
            setattr(self, k, clamped)
        return self


class JudgeEvaluationOutput(BaseModel):
    metric_scores: JudgeMetricScores
    overall_score: float = Field(..., ge=0.0, le=10.0, description="Overall weighted score 0 to 10")
    reasoning: str = Field(..., min_length=10, description="Detailed reasoning explaining evaluation scores")
    strengths: List[str] = Field(default_factory=list, description="Specific strengths of the response")
    weaknesses: List[str] = Field(default_factory=list, description="Specific weaknesses of the response")
    identified_issues: List[str] = Field(default_factory=list, description="Specific factual, safety, or formatting issues found")
    suggested_improvements: List[str] = Field(default_factory=list, description="Actionable recommendations to improve response")

    @field_validator("overall_score", mode="before")
    def clamp_score(cls, v):
        if isinstance(v, (int, float)):
            return round(max(0.0, min(10.0, float(v))), 2)
        return v


class JudgeEvaluationResult(BaseModel):
    judge_model_id: str
    rubric_version: str
    output: JudgeEvaluationOutput
    input_tokens: int
    output_tokens: int
    total_tokens: int
    latency_ms: float
    is_estimated_tokens: bool = False
    raw_response: Optional[str] = None
