import json
from backend.app.api.prompts import create_prompt, get_prompt, list_prompt_versions
from backend.app.core.security import RequestContext
from backend.app.providers.base import ProviderResponse
from backend.app.schemas.optimization import CandidateDecisionRequest, OptimizationJobCreate
from backend.app.schemas.prompt import PromptCreate, PromptModelConfig
from backend.app.services.dataset_service import dataset_service
from backend.app.services.prompt_optimization_service import PromptOptimizationService


class FakeOptimizerClient:
    """Deterministic client simulating baseline vs candidate quality/token differences."""

    def get_provider_config_status(self, provider_name="nvidia"):
        return {"provider": provider_name, "is_configured": True, "key_source": "test_double", "message": "OK"}

    def invoke_target_model(self, model_id: str, prompt: str, system_prompt=None, inference_params=None):
        if "[STRUCTURED]" in prompt:
            return ProviderResponse(
                content="1. Concise definition.\n2. Concrete example.\n3. Key takeaway.",
                input_tokens=50,
                output_tokens=60,
                total_tokens=110,
                latency_ms=90.0,
                model_id=model_id,
                provider="nvidia",
            )
        if "[ULTRA_SHORT]" in prompt:
            return ProviderResponse(
                content="Short accurate summary.",
                input_tokens=20,
                output_tokens=15,
                total_tokens=35,
                latency_ms=45.0,
                model_id=model_id,
                provider="nvidia",
            )
        # Baseline verbose response
        return ProviderResponse(
            content="Long rambling baseline explanation missing formatting constraints.",
            input_tokens=40,
            output_tokens=120,
            total_tokens=160,
            latency_ms=180.0,
            model_id=model_id,
            provider="nvidia",
        )

    def invoke_judge_model(self, prompt: str, system_prompt: str, inference_params=None):
        if "Prompt Optimizer" in system_prompt:
            payload = {
                "candidates": [
                    {
                        "prompt_content": "[STRUCTURED] Explain {{topic}} in 3 numbered bullets with an example.",
                        "system_prompt": "Follow exact numbering and include one real example.",
                        "optimization_rationale": "Adds explicit numbered structure and example constraint to address incomplete baseline.",
                    },
                    {
                        "prompt_content": "[ULTRA_SHORT] Summarize {{topic}} in <= 15 words.",
                        "system_prompt": "Be maximally concise.",
                        "optimization_rationale": "Minimizes token consumption and generation latency.",
                    },
                ]
            }
        elif "Static Prompt Quality Judge" in system_prompt:
            payload = {
                "criterion_scores": {
                    "clarity": 6.5,
                    "specificity": 6.0,
                    "completeness": 6.0,
                    "ambiguity": 6.5,
                    "instruction_consistency": 8.0,
                    "constraint_adherence": 5.5,
                    "context_sufficiency": 7.0,
                    "output_format_specification": 4.0,
                },
                "overall_score": 6.2,
                "reasoning": "Lacks explicit output formatting constraints.",
                "weaknesses": ["No output format constraints specified"],
                "improvement_suggestions": ["Specify numbered bullets and length bounds"],
            }
        else:
            # Execution Judge scores based on candidate response
            if "1. Concise definition." in prompt:
                scores = {
                    "response_correctness": 9.4,
                    "relevance": 9.5,
                    "completeness": 9.2,
                    "coherence": 9.3,
                    "instruction_adherence": 9.8,
                    "response_consistency": 9.2,
                    "hallucination": 9.5,
                    "hallucination_assessed": True,
                    "hallucination_note": "Grounded",
                }
            elif "Short accurate summary." in prompt:
                scores = {
                    "response_correctness": 8.2,
                    "relevance": 8.5,
                    "completeness": 7.5,
                    "coherence": 8.5,
                    "instruction_adherence": 9.0,
                    "response_consistency": 8.5,
                    "hallucination": 8.5,
                    "hallucination_assessed": True,
                    "hallucination_note": "Concise & grounded",
                }
            else:
                scores = {
                    "response_correctness": 6.8,
                    "relevance": 7.2,
                    "completeness": 6.0,
                    "coherence": 6.5,
                    "instruction_adherence": 5.5,
                    "response_consistency": 7.0,
                    "hallucination": 7.5,
                    "hallucination_assessed": True,
                    "hallucination_note": "Verbose baseline",
                }
            payload = {
                "criterion_scores": scores,
                "overall_score": 8.0,
                "reasoning": "Evaluated execution quality.",
                "strengths": ["Clear answer"] if scores["response_correctness"] > 8 else [],
                "weaknesses": ["Missing structured constraints"] if scores["response_correctness"] < 7 else [],
            }

        return ProviderResponse(
            content=json.dumps(payload),
            input_tokens=150,
            output_tokens=80,
            total_tokens=230,
            latency_ms=60.0,
            model_id="meta/llama-3.1-70b-instruct",
            provider="nvidia",
        )


def test_iterative_prompt_optimization_and_safe_version_acceptance():
    ctx = RequestContext(tenant_id="tenant-opt", user_id="opt-tester")
    p = create_prompt(
        PromptCreate(
            name="Explainer Prompt",
            content="Explain {{topic}} clearly.",
            model_configuration=PromptModelConfig(target_model_id="meta/llama-3.1-8b-instruct"),
        ),
        ctx=ctx,
    )

    csv_bytes = b"test_case_id,input_prompt,expected_answer\ntc1,AWS Lambda,Serverless event-driven compute.\n"
    recs, fmt, has_pre = dataset_service.parse_and_validate_dataset(csv_bytes, "opt_ds.csv")
    ds = dataset_service.save_dataset("Optimizer DS", "1 case", "opt_ds.csv", recs, fmt, has_pre)

    svc = PromptOptimizationService(client=FakeOptimizerClient())
    job = svc.create_optimization_job(
        OptimizationJobCreate(
            prompt_id=p.prompt_id,
            dataset_id=ds.dataset_id,
            objective="maximize_quality",
            candidate_count=2,
            async_run=False,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )

    assert job.status == "completed"
    assert job.baseline_eval_id is not None
    assert len(job.identified_weaknesses) > 0
    # 1 baseline + 2 generated candidates
    assert len(job.candidates) == 3

    baseline = next(c for c in job.candidates if c.is_baseline)
    recommended = next(c for c in job.candidates if c.is_recommended)
    other = next(c for c in job.candidates if not c.is_baseline and not c.is_recommended)

    assert "[STRUCTURED]" in recommended.prompt_content
    assert recommended.metrics.overall_score > baseline.metrics.overall_score
    assert recommended.deltas_vs_baseline.quality_delta > 0
    assert "Improved overall quality" in recommended.comparison_explanation

    # Reject the non-recommended candidate
    rej = svc.decide_candidate(
        job.job_id,
        other.candidate_id,
        CandidateDecisionRequest(action="reject"),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )
    assert rej.decision_status == "rejected"
    assert rej.saved_version_id is None

    # Edit and accept recommended candidate -> MUST save as new draft version (v2) WITHOUT overwriting active v1
    acc = svc.decide_candidate(
        job.job_id,
        recommended.candidate_id,
        CandidateDecisionRequest(
            action="edit_and_accept",
            edited_content="[STRUCTURED] Explain {{topic}} in 3 numbered bullets with a real AWS example.",
            version_description="Human-edited accepted optimization candidate",
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )
    assert acc.decision_status == "edited_and_accepted"
    assert acc.saved_version_number == 2

    # Verify active production prompt is STILL v1!
    prompt_after = get_prompt(p.prompt_id, ctx=ctx)
    assert prompt_after.active_version_number == 1
    versions = list_prompt_versions(p.prompt_id, ctx=ctx)
    v2 = next(v for v in versions if v.version_number == 2)
    assert v2.is_active is False
    assert v2.source == "optimization_candidate"


def test_reduce_tokens_objective_recommends_token_efficient_candidate():
    ctx = RequestContext(tenant_id="tenant-opt-tok", user_id="opt-tester")
    p = create_prompt(
        PromptCreate(
            name="Token Optimization Prompt",
            content="Explain {{topic}} clearly.",
            model_configuration=PromptModelConfig(target_model_id="meta/llama-3.1-8b-instruct"),
        ),
        ctx=ctx,
    )
    csv_bytes = b"test_case_id,input_prompt,expected_answer\ntc1,Amazon S3,Object storage.\n"
    recs, fmt, has_pre = dataset_service.parse_and_validate_dataset(csv_bytes, "tok_ds.csv")
    ds = dataset_service.save_dataset("Token DS", "1 case", "tok_ds.csv", recs, fmt, has_pre)

    svc = PromptOptimizationService(client=FakeOptimizerClient())
    job = svc.create_optimization_job(
        OptimizationJobCreate(
            prompt_id=p.prompt_id,
            dataset_id=ds.dataset_id,
            objective="reduce_tokens",
            candidate_count=2,
            async_run=False,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )
    recommended = next(c for c in job.candidates if c.is_recommended)
    assert "[ULTRA_SHORT]" in recommended.prompt_content
    assert recommended.deltas_vs_baseline.token_delta < 0


def test_5_model_bedrock_benchmark_and_optimizer_flow():
    ctx = RequestContext(tenant_id="tenant-5m", user_id="studio-tester")
    from backend.app.schemas.optimization import Bedrock5ModelBenchmarkRequest
    svc = PromptOptimizationService(client=FakeOptimizerClient())
    res = svc.benchmark_and_optimize_5_models(
        Bedrock5ModelBenchmarkRequest(
            prompt_name="Bedrock 5-Model Studio Test",
            system_prompt="You are an accurate AWS assistant.",
            user_template="Context: {context}\nQuestion: {question}\nRules: {constraints}",
            selected_models=["amazon-nova-lite", "mistral-7b", "deepseek-v3-1", "llama3-70b", "gpt-5-6-luna"],
            context="Bedrock Guardrails blocks PII and prompt injections.",
            question="What does Bedrock Guardrails block?",
            constraints="Reply concisely.",
            ground_truth="It blocks PII and prompt injections.",
            repeats=1,
            run_optimizer=True,
            demo_mode=True,
        ),
        tenant_id=ctx.tenant_id,
        actor=ctx.user_id,
    )
    assert len(res["ranked_models"]) == 5
    assert res["winner_version"] == "v2 (Optimized)"
    assert res["best_model"]["isBest"] is True
    assert res["best_model"]["metrics"]["consistency_score"] is None
    assert res["prompt_id"] is not None
    assert res["saved_version_number"] == 2
