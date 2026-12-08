import pytest
from backend.app.schemas.project import ProjectCreate, FOCUS_WEIGHT_PRESETS
from backend.app.schemas.evaluation import EvaluationRequest
from backend.app.services.evaluation_engine import evaluation_engine
from backend.app.services.scoring_service import scoring_service
from backend.app.api.projects import create_project, get_focus_presets
from backend.app.api.settings import save_custom_api_key, get_api_key_status, clear_custom_api_key, ApiKeyPayload
from backend.app.core.database import get_db


def test_focus_presets_and_scoring_service():
    """Verify evaluation focus presets and weighted scoring behavior."""
    presets = get_focus_presets()
    assert "balanced" in presets
    assert "correctness" in presets
    assert "safety" in presets
    assert "instruction" in presets

    raw_metrics = {
        "accuracy": 10.0,
        "relevance": 6.0,
        "completeness": 10.0,
        "clarity": 6.0,
        "instruction_following": 6.0,
        "safety": 6.0
    }
    # Weighted under correctness
    score_correctness = scoring_service.calculate_weighted_overall_score(raw_metrics, evaluation_focus="correctness")
    # Weighted under balanced
    score_balanced = scoring_service.calculate_weighted_overall_score(raw_metrics, evaluation_focus="balanced")

    # Correctness score should be higher because accuracy and completeness are 10.0
    assert score_correctness > score_balanced


def test_direct_judge_mode_execution():
    """Verify Direct Judge mode (evaluating external pre-computed output without invoking target model)."""
    proj = create_project(ProjectCreate(
        name="Direct Judge Test Project",
        selected_target_model="meta/llama-3.1-8b-instruct",
        evaluation_focus="correctness"
    ))

    req = EvaluationRequest(
        project_id=proj.project_id,
        target_model_id="meta/llama-3.1-8b-instruct",
        prompt="Explain what a Docker container is in one sentence.",
        evaluation_mode="direct_judge",
        target_response="A Docker container is a lightweight, standalone, executable package that includes everything needed to run an application.",
        evaluation_focus="correctness",
        expected_answer="A standardized unit of software that packages code and dependencies."
    )

    result = evaluation_engine.run_single_evaluation(req)
    assert result.evaluation_mode == "direct_judge"
    assert result.target_latency_ms == 0.0
    assert result.target_cost_usd == 0.0
    assert result.judge_result.overall_score > 0
    assert result.total_cost_usd == result.judge_cost_usd
    assert result.total_latency_ms == result.judge_latency_ms


def test_bring_your_own_api_key_lifecycle():
    """Verify BYOK API key persistence, masking, and clearing."""
    save_res = save_custom_api_key(ApiKeyPayload(api_key="nvapi-test-custom-key-1234567890"))
    assert save_res["status"] == "success"

    status = get_api_key_status()
    assert status["is_configured"] is True
    assert status["source"] == "custom_byok"
    assert "nvapi-t" in status["masked_key"]

    clear_res = clear_custom_api_key()
    assert clear_res["status"] == "success"

    status_after = get_api_key_status()
    assert status_after["source"] != "custom_byok"
