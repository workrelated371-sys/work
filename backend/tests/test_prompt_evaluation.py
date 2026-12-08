import json
import time
import pytest

from backend.app.api.prompts import create_prompt, list_prompt_versions
from backend.app.core.security import RequestContext
from backend.app.providers.base import ProviderResponse
from backend.app.schemas.prompt import PromptCreate, PromptModelConfig
from backend.app.schemas.prompt_evaluation import ExecutionPromptEvalRequest, StaticPromptEvalRequest
from backend.app.services.dataset_service import dataset_service
from backend.app.services.prompt_evaluation_service import PromptEvaluationService, ProviderNotConfiguredError


class FakeTestModelClient:
    """Deterministic test double for verifying PromptEvaluationService without hardcoded production mocks."""

    def __init__(self, fail_first_json: bool = False):
        self.target_calls = []
        self.judge_calls = []
        self.fail_first_json = fail_first_json
        self._attempt = 0

    def get_provider_config_status(self, provider_name: str = "nvidia"):
        return {"provider": provider_name, "is_configured": True, "key_source": "test_double", "message": "OK"}

    def invoke_target_model(self, model_id: str, prompt: str, system_prompt=None, inference_params=None):
        self.target_calls.append({"model_id": model_id, "prompt": prompt, "system_prompt": system_prompt})
        return ProviderResponse(
            content=f"Generated answer for: {prompt[:60]}",
            input_tokens=45,
            output_tokens=80,
            total_tokens=125,
            latency_ms=110.5,
            model_id=model_id,
            provider="nvidia",
            is_estimated_tokens=False,
        )

    def invoke_judge_model(self, prompt: str, system_prompt: str, inference_params=None):
        self.judge_calls.append({"prompt": prompt, "system_prompt": system_prompt})
        self._attempt += 1
        if self.fail_first_json and self._attempt == 1:
            return ProviderResponse(
                content="not valid json at all",
                input_tokens=100,
                output_tokens=10,
                total_tokens=110,
                latency_ms=25.0,
                model_id="meta/llama-3.1-70b-instruct",
                provider="nvidia",
            )

        if "Static Prompt Quality Judge" in system_prompt:
            payload = {
                "criterion_scores": {
                    "clarity": 8.5,
                    "specificity": 7.5,
                    "completeness": 8.0,
                    "ambiguity": 8.0,
                    "instruction_consistency": 9.0,
                    "constraint_adherence": 7.0,
                    "context_sufficiency": 8.0,
                    "output_format_specification": 6.5,
                },
                "overall_score": 7.9,
                "reasoning": "Prompt clearly states the topic but lacks explicit output schema instructions.",
                "weaknesses": ["No explicit output word count or JSON structure specified"],
                "improvement_suggestions": ["Add an explicit output format section with bullet limits"],
            }
        else:
            has_ref = "Reference Ground Truth Provided: YES" in prompt
            payload = {
                "criterion_scores": {
                    "response_correctness": 9.0,
                    "relevance": 9.5,
                    "completeness": 8.5,
                    "coherence": 9.0,
                    "instruction_adherence": 8.5,
                    "response_consistency": 9.0,
                    "hallucination": 9.5 if has_ref else None,
                    "hallucination_assessed": has_ref,
                    "hallucination_note": "Grounded in reference." if has_ref else "No reference answer to verify claims.",
                },
                "overall_score": 9.0,
                "reasoning": "Target response accurately addressed the rendered prompt.",
                "strengths": ["Clear technical explanation"],
                "weaknesses": ["Could include a concrete code snippet"],
            }

        return ProviderResponse(
            content=json.dumps(payload),
            input_tokens=200,
            output_tokens=90,
            total_tokens=290,
            latency_ms=85.0,
            model_id="meta/llama-3.1-70b-instruct",
            provider="nvidia",
            is_estimated_tokens=False,
        )


def test_unconfigured_provider_does_not_fake_success():
    class UnconfiguredClient:
        def get_provider_config_status(self, provider_name="nvidia"):
            return {"provider": provider_name, "is_configured": False, "key_source": "none", "message": "No API key"}

    svc = PromptEvaluationService(client=UnconfiguredClient())
    st = svc.get_status()
    assert st.is_configured is False

    with pytest.raises(ProviderNotConfiguredError):
        svc.evaluate_static(
            StaticPromptEvalRequest(prompt_content="Explain Kubernetes pods."),
            tenant_id="tenant-unconf",
            actor="tester",
        )


def test_static_prompt_evaluation_does_not_call_target_llm_and_retries_invalid_json():
    ctx = RequestContext(tenant_id="tenant-pe", user_id="evaluator")
    prompt = create_prompt(
        PromptCreate(
            name="Static Eval Target Prompt",
            content="Summarize {{article}} in 3 bullets.",
            system_prompt="Be factual.",
        ),
        ctx=ctx,
    )

    fake_client = FakeTestModelClient(fail_first_json=True)
    svc = PromptEvaluationService(client=fake_client)

    record = svc.evaluate_static(
        StaticPromptEvalRequest(prompt_id=prompt.prompt_id),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )

    # Mode A must NEVER invoke target LLM
    assert len(fake_client.target_calls) == 0
    # Retried once on bad JSON -> 2 judge calls
    assert len(fake_client.judge_calls) == 2
    assert record.mode == "static"
    assert record.static_output is not None
    assert record.execution_summary is None
    assert record.static_output.criterion_scores.clarity == 8.5
    assert record.static_output.overall_score > 7.0
    assert record.cost_usd > 0

    # Attached to version summary automatically
    versions = list_prompt_versions(prompt.prompt_id, ctx=ctx)
    assert len(versions[0].evaluation_results) == 1
    assert versions[0].evaluation_results[0].mode == "static"


def test_execution_based_prompt_evaluation_and_report_export():
    ctx = RequestContext(tenant_id="tenant-pe-exec", user_id="evaluator")
    prompt = create_prompt(
        PromptCreate(
            name="Execution Eval Template",
            content="Explain {{topic}} to a {{audience}}.",
            model_configuration=PromptModelConfig(target_model_id="meta/llama-3.1-8b-instruct"),
        ),
        ctx=ctx,
    )

    csv_bytes = (
        "test_case_id,input_prompt,expected_answer,audience\n"
        "tc_1,AWS Lambda,Serverless compute service.,beginner\n"
        "tc_2,Amazon S3,,architect\n"
    ).encode("utf-8")
    records, fmt, has_pre = dataset_service.parse_and_validate_dataset(csv_bytes, "prompt_eval.csv")
    ds = dataset_service.save_dataset("Prompt Eval Golden", "2 cases", "prompt_eval.csv", records, fmt, has_pre)

    fake_client = FakeTestModelClient()
    svc = PromptEvaluationService(client=fake_client)

    exec_rec = svc.evaluate_execution(
        ExecutionPromptEvalRequest(
            prompt_id=prompt.prompt_id,
            target_model_id="meta/llama-3.1-8b-instruct",
            dataset_id=ds.dataset_id,
            evaluation_strategy="reference_based",
            async_run=False,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )

    assert exec_rec.mode == "execution"
    assert exec_rec.static_output is None
    assert exec_rec.execution_summary is not None
    assert exec_rec.execution_summary.completed_test_cases == 2
    # tc_1 had reference -> hallucination assessed; tc_2 had no reference -> hallucination_assessed_count == 1
    assert exec_rec.execution_summary.hallucination_assessed_count == 1
    assert exec_rec.execution_summary.hallucination == 9.5
    assert len(fake_client.target_calls) == 2
    assert "Explain AWS Lambda to a beginner." in fake_client.target_calls[0]["prompt"]

    csv_report, media = svc.generate_report(exec_rec.eval_id, ctx.tenant_id, fmt="csv")
    assert media == "text/csv"
    assert "tc_1" in csv_report and "tc_2" in csv_report


def test_async_execution_prompt_evaluation():
    ctx = RequestContext(tenant_id="tenant-pe-async", user_id="evaluator")
    prompt = create_prompt(
        PromptCreate(
            name="Async Prompt",
            content="Define {{term}}.",
            model_configuration=PromptModelConfig(target_model_id="meta/llama-3.1-8b-instruct"),
        ),
        ctx=ctx,
    )
    csv_bytes = b"test_case_id,input_prompt,expected_answer\ntc_a,Idempotency,Same result on retries.\n"
    records, fmt, has_pre = dataset_service.parse_and_validate_dataset(csv_bytes, "async.csv")
    ds = dataset_service.save_dataset("Async DS", "1 case", "async.csv", records, fmt, has_pre)

    fake_client = FakeTestModelClient()
    svc = PromptEvaluationService(client=fake_client)

    queued_rec = svc.evaluate_execution(
        ExecutionPromptEvalRequest(
            prompt_id=prompt.prompt_id,
            dataset_id=ds.dataset_id,
            async_run=True,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )

    # Poll briefly until background worker finishes
    final_rec = queued_rec
    for _ in range(30):
        final_rec = svc.get_evaluation(queued_rec.eval_id, ctx.tenant_id)
        if final_rec.status in ("completed", "failed"):
            break
        time.sleep(0.05)

    assert final_rec.status == "completed"
    assert final_rec.execution_summary is not None
    assert final_rec.execution_summary.completed_test_cases == 1
