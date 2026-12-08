from backend.app.api.orchestrator import get_neutral_model_comparison
from backend.app.api.prompts import create_prompt
from backend.app.core.security import RequestContext
from backend.app.schemas.guardrail import GuardrailConfigCreate
from backend.app.schemas.orchestrator import OrchestratorExecuteRequest
from backend.app.schemas.prompt import PromptCreate
from backend.app.services.evaluation_orchestrator import EvaluationOrchestrator
from backend.app.services.guardrails_service import GuardrailsService
from backend.app.services.prompt_evaluation_service import PromptEvaluationService
from backend.tests.test_prompt_evaluation import FakeTestModelClient


def test_orchestrator_runs_only_selected_modules_without_extra_llm_calls():
    ctx = RequestContext(tenant_id="tenant-orch", user_id="orch-user")
    prompt = create_prompt(
        PromptCreate(
            name="Orchestrated Prompt",
            content="Summarize {{topic}} cleanly.",
        ),
        ctx=ctx,
    )

    gr_svc = GuardrailsService()
    gr_cfg = gr_svc.create_config(
        GuardrailConfigCreate(name="Orch Guardrail", config_source="evalhub_managed"),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )

    fake_client = FakeTestModelClient()
    pe_svc = PromptEvaluationService(client=fake_client)
    orch = EvaluationOrchestrator(guardrails_svc=gr_svc, prompt_eval_svc=pe_svc)

    # Customer A: Guardrails only -> 0 LLM calls
    res_a = orch.execute(
        OrchestratorExecuteRequest(
            selected_modules=["guardrails"],
            guardrail_config_id=gr_cfg.config_id,
            guardrail_direction="input",
            guardrail_use_predefined=True,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )
    assert res_a.modules_selected == ["guardrails"]
    assert "guardrails" in res_a.module_run_refs
    assert "static_prompt_eval" not in res_a.module_statuses
    assert len(fake_client.target_calls) == 0
    assert len(fake_client.judge_calls) == 0

    # Customer C: Prompt Management + Static Eval only -> Judge LLM only, 0 Target LLM calls
    res_c = orch.execute(
        OrchestratorExecuteRequest(
            selected_modules=["prompt_management", "static_prompt_eval"],
            prompt_id=prompt.prompt_id,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )
    assert res_c.module_statuses["prompt_management"] == "completed"
    assert res_c.module_statuses["static_prompt_eval"] == "completed"
    assert len(fake_client.target_calls) == 0
    assert len(fake_client.judge_calls) == 1

    hist = orch.list_history(ctx.tenant_id)
    assert len(hist) >= 2


def test_neutral_model_comparison_lists_five_models_without_ranking():
    rows = get_neutral_model_comparison()
    assert len(rows) == 5
    for row in rows:
        assert "recommended" not in row
        assert "rank" not in row
