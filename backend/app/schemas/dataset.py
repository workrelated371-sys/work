from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class DatasetRecord(BaseModel):
    test_case_id: str
    input_prompt: str
    expected_answer: Optional[str] = None
    target_response: Optional[str] = None  # Pre-computed output if testing pre-generated responses
    metadata: Dict[str, Any] = Field(default_factory=dict)


class DatasetCreate(BaseModel):
    name: str
    description: Optional[str] = ""


class DatasetInfo(BaseModel):
    dataset_id: str
    name: str
    description: Optional[str] = ""
    filename: str
    file_format: str  # "jsonl" or "csv"
    record_count: int
    has_precomputed_outputs: bool = False
    preview_records: List[DatasetRecord] = Field(default_factory=list)
    created_at: str


class DatasetExecuteRequest(BaseModel):
    project_id: str
    dataset_id: str
    target_model_id: Optional[str] = None
    evaluation_mode: str = "live"  # live or direct_judge
    evaluation_focus: Optional[str] = None
    inference_parameters: Optional[Dict[str, Any]] = None
