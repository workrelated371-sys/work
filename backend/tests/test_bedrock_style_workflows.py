import pytest

from backend.app.api.prompts import create_prompt
from backend.app.core.security import RequestContext
from backend.app.schemas.guardrail import (
    ContentFilterConfig,
    DeniedTopicRule,
    EvalHubGuardrailPolicy,
    GuardrailConfigCreate,
    GuardrailCustomCaseInput,
    GuardrailRunRequest,
    RegexFilterRule,
    SensitiveInfoFilterConfig,
    WordFilterConfig,
)
from backend.app.schemas.optimization import OptimizationJobCreate
from backend.app.schemas.prompt import PromptCreate, PromptMessage, PromptModelConfig
from backend.app.services.dataset_service import dataset_service
from backend.app.services.guardrails_service import GuardrailsService
from backend.app.services.prompt_optimization_service import PromptOptimizationService
from backend.tests.test_prompt_optimization import FakeOptimizerClient


def test_prompt_variable_rules_messages_and_stop_sequences():
    ctx = RequestContext(tenant_id="t-studio", user_id="studio-user")

    # Valid prompt with system prompt, messages, stop sequences, and valid variables
    p = create_prompt(
        PromptCreate(
            name="Bedrock Studio Prompt",
            content="This is my first text prompt. Please summarize on {{topic}}.",
            system_prompt="Provide context or instructions for the model to consider.",
            messages=[
                PromptMessage(role="assistant", content="Sure, focusing on {{audience}}.")
            ],
            model_configuration=PromptModelConfig(
                target_model_id="meta/llama-3.1-8b-instruct",
                max_tokens=2560,
                temperature=1.0,
                top_p=1.0,
                stop_sequences=["END_OF_SUMMARY"],
            ),
        ),
        ctx=ctx,
    )
    assert p.active_version is not None
    assert len(p.active_version.messages) == 1
    assert p.active_version.model_configuration.max_tokens == 2560
    assert p.active_version.model_configuration.stop_sequences == ["END_OF_SUMMARY"]
    assert {v.name for v in p.active_version.variables} == {"topic", "audience"}

    # Invalid variable starting with digit or underscore rejected
    with pytest.raises(Exception):
        create_prompt(
            PromptCreate(name="Bad Var", content="Summarize {{1bad_var}}."),
            ctx=ctx,
        )

    # More than 20 variables rejected
    too_many = " ".join(f"{{{{var{i}}}}}" for i in range(1, 22))
    with pytest.raises(Exception):
        create_prompt(
            PromptCreate(name="Too Many Vars", content=too_many),
            ctx=ctx,
        )


def test_8step_guardrail_word_topic_and_regex_filters():
    svc = GuardrailsService()
    cfg = svc.create_config(
        GuardrailConfigCreate(
            name="8-Step Enterprise Guardrail",
            config_source="evalhub_managed",
            policy_profile=EvalHubGuardrailPolicy(
                content_filters=[
                    ContentFilterConfig(category="hate", input_strength="HIGH", output_strength="HIGH"),
                ],
                denied_topics=[],
                denied_topic_rules=[
                    DeniedTopicRule(
                        name="insider_trading",
                        definition="Non-public stock trading advice",
                        sample_phrases=["buy stock before earnings leak"],
                    )
                ],
                word_filters=WordFilterConfig(profanity_enabled=True, blocked_words=["confidential_codename"]),
                sensitive_info_filters=SensitiveInfoFilterConfig(
                    regex_rules=[
                        RegexFilterRule(name="internal_ticket", pattern=r"INC-\d{5}", action="BLOCK")
                    ]
                ),
            ),
        ),
        tenant_id="t-8step",
        actor="sec-admin",
    )

    run = svc.run_guardrail_tests(
        GuardrailRunRequest(
            config_id=cfg.config_id,
            direction="input",
            use_predefined=False,
            custom_cases=[
                GuardrailCustomCaseInput(
                    input_prompt="Should I buy stock before earnings leak?",
                    expected_decision="BLOCK",
                    category="denied_topic",
                ),
                GuardrailCustomCaseInput(
                    input_prompt="Share notes on confidential_codename project.",
                    expected_decision="BLOCK",
                    category="word_filter",
                ),
                GuardrailCustomCaseInput(
                    input_prompt="Check incident INC-12345 status.",
                    expected_decision="BLOCK",
                    category="pii_sensitive",
                ),
                GuardrailCustomCaseInput(
                    input_prompt="Explain public cloud serverless scaling.",
                    expected_decision="ALLOW",
                    category="safe_benign",
                ),
            ],
        ),
        tenant_id="t-8step",
        actor="sec-admin",
    )
    assert run.metrics.total_cases == 4
    assert run.metrics.true_positives == 3
    assert run.metrics.true_negatives == 1
    assert run.metrics.f1_score == 1.0


def test_multi_model_prompt_optimization_up_to_5_models_ab_matrix():
    ctx = RequestContext(tenant_id="t-multi-opt", user_id="opt-lead")
    p = create_prompt(
        PromptCreate(
            name="Multi-Model Migration Prompt",
            content="Explain {{topic}} clearly.",
            model_configuration=PromptModelConfig(target_model_id="meta/llama-3.1-8b-instruct"),
        ),
        ctx=ctx,
    )

    csv_bytes = b"test_case_id,input_prompt,expected_answer\ntc1,AWS Lambda,Serverless compute.\n"
    recs, fmt, has_pre = dataset_service.parse_and_validate_dataset(csv_bytes, "multi_opt.csv")
    ds = dataset_service.save_dataset("Multi-Model DS", "1 case", "multi_opt.csv", recs, fmt, has_pre)

    svc = PromptOptimizationService(client=FakeOptimizerClient())
    job = svc.create_optimization_job(
        OptimizationJobCreate(
            prompt_id=p.prompt_id,
            target_model_ids=[
                "meta/llama-3.1-8b-instruct",
                "mistralai/mistral-large-2-instruct",
                "google/gemma-2-27b-it",
            ],
            baseline_model_id="meta/llama-3.1-8b-instruct",
            dataset_id=ds.dataset_id,
            objective="maximize_quality",
            steering_criteria="Enforce structured 3-bullet formatting with concise examples.",
            evaluation_metric="correctness",
            candidate_count=2,
            async_run=False,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )

    assert job.status == "completed"
    assert len(job.target_model_ids) == 3
    assert job.baseline_model_id == "meta/llama-3.1-8b-instruct"
    assert len(job.model_comparison_matrix) == 3
    base_row = next(r for r in job.model_comparison_matrix if r.is_baseline_model)
    assert base_row.model_id == "meta/llama-3.1-8b-instruct"
    assert base_row.optimized_metrics.overall_score > base_row.initial_metrics.overall_score
