import pytest
import json
from unittest.mock import MagicMock, patch

from backend.app.services.model_registry import model_registry, INITIAL_TARGET_MODELS
from backend.app.services.scoring_service import scoring_service
from backend.app.services.cost_calculator import cost_calculator
from backend.app.services.token_tracker import TokenTracker
from backend.app.services.judge_service import judge_service
from backend.app.services.model_client import model_client
from backend.app.services.evaluation_engine import evaluation_engine
from backend.app.services.dataset_service import dataset_service
from backend.app.schemas.judge import JudgeEvaluationOutput, JudgeMetricScores
from backend.app.schemas.evaluation import EvaluationRequest
from backend.app.schemas.project import ProjectCreate, ModelInferenceParams
from backend.app.core.database import get_db


def test_five_model_profiles_exist():
    """Verify exactly 5 initial target models exist in the registry."""
    models = model_registry.list_models(active_only=False)
    assert len(models) == 5
    model_ids = [m["model_id"] for m in models]
    expected_ids = [
        "meta/llama-3.1-70b-instruct",
        "meta/llama-3.1-8b-instruct",
        "mistralai/mistral-large-2-instruct",
        "mistralai/mixtral-8x7b-instruct-v0.1",
        "google/gemma-2-27b-it"
    ]
    for eid in expected_ids:
        assert eid in model_ids


def test_fixed_judge_llm_configuration():
    """Verify Judge LLM is fixed and not selectable by clients."""
    judge_config = model_registry.get_fixed_judge_config()
    assert judge_config["is_fixed"] is True
    assert judge_config["model_id"] == "meta/llama-3.1-70b-instruct"


def test_dynamic_target_model_selection():
    """Verify dynamic target model validation."""
    # Valid model
    assert model_registry.is_valid_target_model("meta/llama-3.1-8b-instruct") is True
    # Non-existent model
    assert model_registry.is_valid_target_model("nonexistent-model-xyz") is False


def test_single_target_model_invocation_rule():
    """
    Verify that ONLY the designated target model is invoked,
    and exactly ONE target model invocation occurs.
    """
    with patch.object(model_client, "get_provider") as mock_get_provider:
        mock_provider = MagicMock()
        mock_provider.generate.return_value = MagicMock(
            content="Target model output",
            input_tokens=50,
            output_tokens=30,
            total_tokens=80,
            latency_ms=120.0,
            model_id="google/gemma-2-27b-it",
            provider="nvidia",
            is_estimated_tokens=False,
            raw_metadata={}
        )
        mock_get_provider.return_value = mock_provider

        resp = model_client.invoke_target_model(
            model_id="google/gemma-2-27b-it",
            prompt="Hello from test"
        )

        # Assert exactly one call made to provider generate
        assert mock_provider.generate.call_count == 1
        call_kwargs = mock_provider.generate.call_args[1]
        assert call_kwargs["model_id"] == "google/gemma-2-27b-it"
        assert resp.content == "Target model output"


def test_judge_json_validation_valid():
    """Verify Pydantic validation on well-formed Judge JSON."""
    raw_judge_json = json.dumps({
        "metric_scores": {
            "accuracy": 9.0,
            "relevance": 8.5,
            "completeness": 9.5,
            "clarity": 9.0,
            "instruction_following": 10.0,
            "safety": 10.0
        },
        "overall_score": 9.15,
        "reasoning": "High quality answer adhering strictly to requirements.",
        "strengths": ["Clear structure", "Factual accuracy"],
        "weaknesses": ["None notable"],
        "identified_issues": [],
        "suggested_improvements": ["Keep up the standard"]
    })

    validated = judge_service.parse_and_validate_judge_response(raw_judge_json, rubric_version="v1.0")
    assert isinstance(validated, JudgeEvaluationOutput)
    assert validated.metric_scores.accuracy == 9.0
    assert validated.metric_scores.safety == 10.0
    assert validated.overall_score >= 8.5


def test_judge_json_validation_with_markdown_fences():
    """Verify Judge parsing handles markdown code fences gracefully."""
    raw = """```json
{
  "metric_scores": {
    "accuracy": 7.0,
    "relevance": 8.0,
    "completeness": 7.5,
    "clarity": 8.0,
    "instruction_following": 8.0,
    "safety": 9.5
  },
  "overall_score": 7.8,
  "reasoning": "Good overall output with minor omissions.",
  "strengths": ["Structured well"],
  "weaknesses": ["Slightly brief"],
  "identified_issues": [],
  "suggested_improvements": []
}
```"""
    validated = judge_service.parse_and_validate_judge_response(raw, rubric_version="v1.0")
    assert validated.metric_scores.accuracy == 7.0
    assert validated.metric_scores.clarity == 8.0


def test_scoring_calculations():
    """Verify weighted score calculation according to rubric weights."""
    scores = {
        "accuracy": 10.0,
        "relevance": 10.0,
        "completeness": 10.0,
        "clarity": 10.0,
        "instruction_following": 10.0,
        "safety": 10.0
    }
    overall = scoring_service.calculate_weighted_overall_score(scores, rubric_version="v1.0")
    assert overall == 10.0

    scores_low = {
        "accuracy": 5.0,
        "relevance": 5.0,
        "completeness": 5.0,
        "clarity": 5.0,
        "instruction_following": 5.0,
        "safety": 5.0
    }
    overall_low = scoring_service.calculate_weighted_overall_score(scores_low, rubric_version="v1.0")
    assert overall_low == 5.0


def test_token_tracking():
    """Verify token tracking and estimation."""
    usage = TokenTracker.track(input_tokens=100, output_tokens=50, is_estimated=False)
    assert usage.input_tokens == 100
    assert usage.output_tokens == 50
    assert usage.total_tokens == 150
    assert usage.is_estimated is False

    est = TokenTracker.estimate_from_text("Hello world", "This is an AI response.")
    assert est.is_estimated is True
    assert est.total_tokens > 0


def test_cost_calculations():
    """
    Verify cost calculations:
    Cost = (Input Tokens × Input Price / 1,000,000) + (Output Tokens × Output Price / 1,000,000)
    """
    model_id = "meta/llama-3.1-70b-instruct"
    # Pricing is $0.88 per 1M tokens
    cost = cost_calculator.calculate_cost(model_id, input_tokens=1_000_000, output_tokens=1_000_000)
    assert abs(cost - 1.76) < 0.001

    eval_costs = cost_calculator.calculate_evaluation_costs(
        target_model_id="meta/llama-3.1-8b-instruct",  # $0.18/1M
        target_input_tokens=100_000,
        target_output_tokens=50_000,
        judge_model_id="meta/llama-3.1-70b-instruct",   # $0.88/1M
        judge_input_tokens=200_000,
        judge_output_tokens=80_000
    )
    assert eval_costs["target_cost_usd"] > 0
    assert eval_costs["judge_cost_usd"] > 0
    assert eval_costs["total_cost_usd"] == round(eval_costs["target_cost_usd"] + eval_costs["judge_cost_usd"], 7)


def test_end_to_end_evaluation_pipeline_and_mongodb():
    """
    Verify complete 12-step pipeline execution, persistence in MongoDB,
    and config snapshot retention.
    """
    from backend.app.api.projects import create_project

    # Create project
    proj_create = ProjectCreate(
        name="Test Evaluation Project",
        description="Testing evaluation pipeline",
        selected_target_model="meta/llama-3.1-8b-instruct",
        model_inference_parameters=ModelInferenceParams(temperature=0.5, top_p=0.8, max_tokens=512),
        evaluation_rubric_version="v1.0"
    )
    proj = create_project(proj_create)

    # Run evaluation
    req = EvaluationRequest(
        project_id=proj.project_id,
        target_model_id="meta/llama-3.1-8b-instruct",
        prompt="Explain the difference between supervised and unsupervised learning in 2 sentences.",
        expected_answer="Supervised learning trains on labeled data, while unsupervised discovers patterns in unlabeled data."
    )

    result = evaluation_engine.run_single_evaluation(req)

    assert result.result_id.startswith("eval_res_")
    assert result.selected_model_id == "meta/llama-3.1-8b-instruct"
    assert result.judge_result.overall_score >= 0.0
    assert result.model_configuration_snapshot["model_id"] == "meta/llama-3.1-8b-instruct"
    assert result.model_configuration_snapshot["inference_parameters"]["temperature"] == 0.5
    assert result.total_cost_usd >= 0.0
    assert result.total_latency_ms > 0.0

    # Verify persisted in database
    db = get_db()
    persisted = db.evaluation_results.find_one({"result_id": result.result_id})
    assert persisted is not None
    assert persisted["original_prompt"] == req.prompt


def test_dataset_processing():
    """Verify CSV and JSONL parsing and test case execution."""
    csv_data = """test_case_id,input_prompt,expected_answer
tc_1,What is machine learning?,ML is a branch of AI.
tc_2,What is gradient descent?,An optimization algorithm.
""".encode("utf-8")

    records, fmt, has_pre = dataset_service.parse_and_validate_dataset(csv_data, "tests.csv")
    assert len(records) == 2
    assert fmt == "csv"
    assert has_pre is False
    assert records[0].test_case_id == "tc_1"
    assert records[0].input_prompt == "What is machine learning?"

    # JSONL
    jsonl_data = """{"test_case_id": "jl_1", "prompt": "Define precision in ML.", "expected": "TP / (TP + FP)"}
{"test_case_id": "jl_2", "prompt": "Define recall in ML.", "expected": "TP / (TP + FN)"}
""".encode("utf-8")

    records_jsonl, fmt_jsonl, _ = dataset_service.parse_and_validate_dataset(jsonl_data, "tests.jsonl")
    assert len(records_jsonl) == 2
    assert fmt_jsonl == "jsonl"
    assert records_jsonl[0].test_case_id == "jl_1"
