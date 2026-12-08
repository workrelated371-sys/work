import pytest
from backend.app.main import health_check
from backend.app.api.models import list_models, get_judge_configuration, get_model
from backend.app.api.projects import create_project, get_project, update_project, list_projects
from backend.app.api.evaluations import run_evaluation, list_evaluation_results
from backend.app.api.dashboard import get_dashboard_metrics, get_dashboard_trends
from backend.app.api.settings import get_pricing_profiles, update_pricing_profile, get_rubric
from backend.app.api.datasets import list_datasets, execute_dataset
from backend.app.schemas.project import ProjectCreate, ProjectUpdate, ModelInferenceParams
from backend.app.schemas.evaluation import EvaluationRequest
from backend.app.schemas.pricing import ModelPricingUpdate
from backend.app.schemas.dataset import DatasetExecuteRequest
from backend.app.services.dataset_service import dataset_service
from backend.app.core.database import db_manager


@pytest.fixture(autouse=True)
def setup_db():
    db_manager.connect()


def test_health_check_endpoint():
    res = health_check()
    assert res["status"] == "healthy"
    assert res["database"] == "connected"


def test_list_models_endpoint():
    models = list_models(active_only=True)
    assert len(models) == 5
    for m in models:
        assert m.model_id
        assert m.model_name
        assert m.context_window > 0
        assert m.is_active is True


def test_judge_configuration_endpoint():
    cfg = get_judge_configuration()
    assert cfg["is_fixed"] is True
    assert cfg["model_id"] == "meta/llama-3.1-70b-instruct"


def test_project_crud_lifecycle():
    # 1. Create Project
    create_payload = ProjectCreate(
        name="Lifecycle Test Project",
        description="Testing API Project routes",
        selected_target_model="mistralai/mistral-large-2-instruct",
        model_inference_parameters=ModelInferenceParams(temperature=0.65, top_p=0.85, max_tokens=512),
        evaluation_rubric_version="v1.0"
    )
    proj = create_project(create_payload)
    assert proj.version == 1
    assert proj.selected_target_model == "mistralai/mistral-large-2-instruct"

    # 2. Get Project
    fetched = get_project(proj.project_id)
    assert fetched.project_id == proj.project_id
    assert fetched.name == "Lifecycle Test Project"

    # 3. Update Project (increments version)
    updated = update_project(
        proj.project_id,
        ProjectUpdate(name="Updated Lifecycle Project", description="New description")
    )
    assert updated.version == 2
    assert updated.name == "Updated Lifecycle Project"

    # 4. List Projects
    all_projs = list_projects()
    assert len(all_projs) >= 1


def test_evaluation_run_and_filtering():
    # Create project
    proj = create_project(ProjectCreate(
        name="Eval Filter Test Project",
        selected_target_model="google/gemma-2-27b-it"
    ))

    # Run evaluation
    req = EvaluationRequest(
        project_id=proj.project_id,
        target_model_id="google/gemma-2-27b-it",
        prompt="Discuss three guardrail principles for LLM applications.",
        expected_answer="Safety filters, prompt injection defense, and output grounding."
    )
    res = run_evaluation(req)
    assert res.selected_model_id == "google/gemma-2-27b-it"
    assert res.judge_model_id == "meta/llama-3.1-70b-instruct"
    assert res.judge_result.overall_score > 0
    assert res.total_cost_usd > 0
    assert res.total_latency_ms > 0

    # Filter results by project
    results = list_evaluation_results(project_id=proj.project_id)
    assert len(results) >= 1
    assert results[0].result_id == res.result_id


def test_dashboard_metrics_and_trends():
    # Ensure at least one evaluation exists
    proj = create_project(ProjectCreate(
        name="Dashboard Metric Project",
        selected_target_model="meta/llama-3.1-8b-instruct"
    ))
    run_evaluation(EvaluationRequest(
        project_id=proj.project_id,
        target_model_id="meta/llama-3.1-8b-instruct",
        prompt="Test prompt for dashboard metrics"
    ))

    metrics = get_dashboard_metrics()
    assert metrics["total_evaluations"] >= 1
    assert metrics["average_quality_score"] > 0
    assert metrics["total_token_consumption"] > 0

    trends = get_dashboard_trends()
    assert len(trends["dimension_averages"]) == 6


def test_settings_pricing_and_rubric():
    # Pricing
    pricing = get_pricing_profiles()
    assert len(pricing) >= 5

    updated_pricing = update_pricing_profile(
        "meta/llama-3.1-8b-instruct",
        ModelPricingUpdate(input_price_per_1m=0.25, output_price_per_1m=0.25)
    )
    assert updated_pricing.input_price_per_1m == 0.25

    # Rubric
    rubric = get_rubric("v1.0")
    assert rubric.version == "v1.0"
    assert "accuracy" in rubric.dimensions
    assert "safety" in rubric.dimensions


def test_dataset_execution_endpoint():
    # Create sample dataset in DB
    records, fmt, has_pre = dataset_service.parse_and_validate_dataset(
        b"test_case_id,input_prompt,expected_answer\ntc_1,Prompt 1,Answer 1\ntc_2,Prompt 2,Answer 2\n",
        "test.csv"
    )
    d_info = dataset_service.save_dataset("Batch Benchmark Test", "Test dataset", "test.csv", records, fmt, has_precomputed_outputs=has_pre)

    # Project
    proj = create_project(ProjectCreate(
        name="Dataset Exec Project",
        selected_target_model="meta/llama-3.1-8b-instruct"
    ))

    # Execute
    batch_run = execute_dataset(DatasetExecuteRequest(
        project_id=proj.project_id,
        dataset_id=d_info.dataset_id
    ))
    assert batch_run.total_test_cases == 2
    assert batch_run.completed_test_cases == 2
    assert len(batch_run.results) == 2
