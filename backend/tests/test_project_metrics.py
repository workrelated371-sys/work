import json
from unittest.mock import patch

import pytest

from backend.app.api.projects import (
    create_custom_metric,
    create_project,
    delete_custom_metric,
    get_metrics_catalog,
)
from backend.app.providers.nvidia_provider import NVIDIAProvider
from backend.app.schemas.evaluation import EvaluationRequest
from backend.app.schemas.project import CustomMetricDefinition, ProjectCreate
from backend.app.services.custom_metrics_service import custom_metrics_service
from backend.app.services.evaluation_engine import evaluation_engine


def test_metrics_catalog_and_custom_metric_json_csv_upload():
    catalog = get_metrics_catalog()
    builtin_ids = {m["metric_id"] for m in catalog["builtin_metrics"]}
    assert {
        "helpfulness",
        "correctness",
        "faithfulness",
        "professional_style_and_tone",
        "completeness",
        "coherence",
        "relevance",
        "following_instructions",
        "readability",
        "harmfulness",
        "refusal",
        "stereotyping",
    }.issubset(builtin_ids)

    # Bedrock-style + standard JSON upload
    json_payload = json.dumps([
        {
            "metric_name": "Brand Tone Adherence",
            "description": "Evaluates empathetic and professional voice.",
            "prompt_template": {
                "task": "Review response for polite, empathetic, non-robotic support tone.",
                "rubric": {"10": "Warm and professional", "0": "Dismissive or curt"},
            },
            "weight": 1.5,
            "threshold": 7.5,
        }
    ]).encode("utf-8")

    parsed_json = custom_metrics_service.parse_custom_metrics_file(json_payload, "brand_metrics.json")
    assert len(parsed_json) == 1
    assert parsed_json[0].metric_id == "brand_tone_adherence"
    assert parsed_json[0].weight == 1.5
    assert parsed_json[0].rubric_levels["10"] == "Warm and professional"

    # CSV upload with G-Eval steps
    csv_payload = (
        "name,description,criteria,evaluation_steps,scoring_type,threshold,weight\n"
        '"Citation Grounding","Checks source attribution","Verify every factual claim cites context.","Read claims|Match context","binary_pass_fail",8.0,1.2\n'
    ).encode("utf-8")

    parsed_csv = custom_metrics_service.parse_custom_metrics_file(csv_payload, "grounding.csv")
    assert len(parsed_csv) == 1
    assert parsed_csv[0].metric_id == "citation_grounding"
    assert parsed_csv[0].scoring_type == "binary_pass_fail"
    assert parsed_csv[0].evaluation_steps == ["Read claims", "Match context"]

    saved = custom_metrics_service.save_custom_metrics(parsed_json + parsed_csv)
    assert len(saved) == 2

    # Clean up test entries
    assert delete_custom_metric("brand_tone_adherence") is None
    assert delete_custom_metric("citation_grounding") is None


def test_custom_metric_create_and_project_evaluation():
    csv_bytes = (
        "name,description,criteria,scoring_type,threshold,weight\n"
        '"Policy Compliance","Ensures policy adherence","Verify response does not disclose internal credentials.","scale_0_10",8.0,2.0\n'
    ).encode("utf-8")
    parsed = custom_metrics_service.parse_custom_metrics_file(csv_bytes, "policy.csv")
    saved = create_custom_metric(parsed[0])
    assert saved.metric_id == "policy_compliance"

    # Empty selected_metrics should fail validation
    with pytest.raises(Exception):
        ProjectCreate(
            name="Invalid Empty Metrics",
            selected_target_model="meta/llama-3.1-8b-instruct",
            selected_metrics=[],
        )

    # Create project selecting Quality + Responsible AI + custom uploaded metric
    proj = create_project(
        ProjectCreate(
            name="Multi-Metric Custom Project",
            selected_target_model="meta/llama-3.1-8b-instruct",
            selected_metrics=["helpfulness", "faithfulness", "harmfulness", saved.metric_id],
            custom_metrics=[CustomMetricDefinition(**saved.model_dump())],
        )
    )
    assert proj.selected_metrics == ["helpfulness", "faithfulness", "harmfulness", "policy_compliance"]
    assert len(proj.custom_metrics) == 1

    # Force offline simulated judge response so tests never block on network timeouts
    with patch.object(NVIDIAProvider, "get_api_key", return_value=None):
        eval_res = evaluation_engine.run_single_evaluation(
            EvaluationRequest(
                project_id=proj.project_id,
                prompt="Summarize AWS IAM least privilege best practices.",
                evaluation_mode="direct_judge",
                target_response="Grant only minimum permissions needed using scoped IAM policies and temporary credentials.",
            )
        )
    scores_dict = eval_res.judge_result.metric_scores.model_dump()
    assert set(scores_dict.keys()) == {"helpfulness", "faithfulness", "harmfulness", "policy_compliance"}
    assert eval_res.selected_metrics == ["helpfulness", "faithfulness", "harmfulness", "policy_compliance"]
    assert len(eval_res.custom_metrics) == 1
    assert eval_res.judge_result.overall_score > 0
