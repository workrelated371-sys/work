import datetime
import json
import logging
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.providers.bedrock_provider import BedrockProvider
from backend.app.repositories.optimization_repository import optimization_repository
from backend.app.repositories.prompt_evaluation_repository import prompt_evaluation_repository
from backend.app.repositories.prompt_repository import prompt_repository
from backend.app.schemas.optimization import (
    OPTIMIZATION_OBJECTIVES,
    Bedrock5ModelBenchmarkRequest,
    CandidateComparisonMetrics,
    CandidateDecisionRequest,
    CandidateDeltas,
    ModelOptimizationBreakdown,
    OptimizationCandidate,
    OptimizationJob,
    OptimizationJobCreate,
)
from backend.app.schemas.prompt import PromptCreate, PromptModelConfig, PromptVariableDef, PromptVersion, PromptVersionCreate
from backend.app.schemas.prompt_evaluation import (
    ExecutionPromptEvalRequest,
    PromptEvaluationRecord,
    StaticPromptEvalRequest,
)
from backend.app.services.cost_calculator import cost_calculator
from backend.app.services.dataset_service import dataset_service
from backend.app.services.job_runner import job_runner
from backend.app.services.model_client import model_client
from backend.app.services.model_registry import model_registry
from backend.app.services.prompt_evaluation_service import PromptEvaluationService
from backend.app.services.prompt_service import prompt_service

logger = logging.getLogger(__name__)


class PromptOptimizationService:
    def __init__(
        self,
        client: Any = None,
        eval_service: Optional[PromptEvaluationService] = None,
    ):
        self.client = client or model_client
        self.eval_service = eval_service or PromptEvaluationService(client=self.client)
        prompts_dir = Path(__file__).resolve().parent.parent / "prompts"
        opt_path = prompts_dir / "prompt_optimizer_system.txt"
        self.optimizer_system_prompt = (
            opt_path.read_text(encoding="utf-8")
            if opt_path.exists()
            else "You are the EvalHub Evaluation-Driven Prompt Optimizer. Respond ONLY with JSON."
        )

    @staticmethod
    def _extract_candidates_json(raw_text: str) -> List[Dict[str, str]]:
        cleaned = (raw_text or "").strip()
        if "```" in cleaned:
            m = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
            if m:
                cleaned = m.group(1).strip()
        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError:
            m = re.search(r"(\{[\s\S]*\})", cleaned)
            if not m:
                raise ValueError(f"Optimizer output did not contain valid JSON: {raw_text[:200]}")
            data = json.loads(m.group(1))
        cands = data.get("candidates")
        if not isinstance(cands, list) or not cands:
            raise ValueError("Optimizer JSON missing non-empty 'candidates' array.")
        normalized = []
        for item in cands:
            if isinstance(item, dict) and str(item.get("prompt_content", "")).strip():
                normalized.append({
                    "prompt_content": str(item["prompt_content"]).strip(),
                    "system_prompt": str(item.get("system_prompt", "")).strip(),
                    "optimization_rationale": str(item.get("optimization_rationale", "")).strip(),
                })
        if not normalized:
            raise ValueError("No valid candidate prompt_content entries returned by Optimizer LLM.")
        return normalized

    @staticmethod
    def _extract_metrics_from_eval(eval_record: PromptEvaluationRecord) -> CandidateComparisonMetrics:
        summary = eval_record.execution_summary
        in_tokens = sum(r.target_token_usage.input_tokens for r in eval_record.results)
        out_tokens = sum(r.target_token_usage.output_tokens for r in eval_record.results)
        if not summary:
            return CandidateComparisonMetrics()
        return CandidateComparisonMetrics(
            overall_score=summary.overall_score,
            response_correctness=summary.response_correctness,
            relevance=summary.relevance,
            completeness=summary.completeness,
            instruction_adherence=summary.instruction_adherence,
            avg_latency_ms=summary.avg_latency_ms,
            input_tokens=in_tokens,
            output_tokens=out_tokens,
            total_tokens=in_tokens + out_tokens,
            total_cost_usd=summary.total_cost_usd,
        )

    @staticmethod
    def _build_comparison_explanation(
        baseline: CandidateComparisonMetrics,
        cand: CandidateComparisonMetrics,
        deltas: CandidateDeltas,
    ) -> str:
        parts: List[str] = []
        if deltas.quality_delta > 0:
            parts.append(f"Improved overall quality by +{deltas.quality_delta:.2f} points ({baseline.overall_score} -> {cand.overall_score})")
        elif deltas.quality_delta < 0:
            parts.append(f"Lower overall quality by {deltas.quality_delta:.2f} points ({baseline.overall_score} -> {cand.overall_score})")
        else:
            parts.append(f"Matched baseline overall quality ({cand.overall_score}/10)")

        if deltas.correctness_delta > 0:
            parts.append(f"higher correctness (+{deltas.correctness_delta:.2f})")
        elif deltas.correctness_delta < 0:
            parts.append(f"lower correctness ({deltas.correctness_delta:.2f})")

        if deltas.token_delta < 0:
            parts.append(f"saved {abs(deltas.token_delta)} target tokens")
        elif deltas.token_delta > 0:
            parts.append(f"used +{deltas.token_delta} target tokens")

        if deltas.latency_delta_ms < 0:
            parts.append(f"faster by {abs(deltas.latency_delta_ms):.1f}ms")
        elif deltas.latency_delta_ms > 0:
            parts.append(f"slower by +{deltas.latency_delta_ms:.1f}ms")

        if deltas.cost_delta_usd < 0:
            parts.append(f"reduced cost by ${abs(deltas.cost_delta_usd):.6f}")
        elif deltas.cost_delta_usd > 0:
            parts.append(f"increased cost by +${deltas.cost_delta_usd:.6f}")

        return "; ".join(parts) + "."

    @staticmethod
    def _score_candidate_for_objective(
        cand: CandidateComparisonMetrics,
        baseline: CandidateComparisonMetrics,
        objective: str,
    ) -> float:
        obj = objective.lower()
        if obj == "maximize_quality":
            return cand.overall_score * 100.0 + cand.response_correctness * 5.0 - cand.total_cost_usd
        if obj == "reduce_tokens":
            # Penalize severe quality drop (>1.5 points below baseline)
            penalty = max(0.0, (baseline.overall_score - 1.5) - cand.overall_score) * 5000.0
            return -(cand.total_tokens + penalty) + cand.overall_score * 10.0
        if obj == "reduce_latency":
            penalty = max(0.0, (baseline.overall_score - 1.5) - cand.overall_score) * 5000.0
            return -(cand.avg_latency_ms + penalty) + cand.overall_score * 10.0
        if obj == "reduce_cost":
            penalty = max(0.0, (baseline.overall_score - 1.5) - cand.overall_score) * 10.0
            return -(cand.total_cost_usd + penalty) + cand.overall_score * 0.0001
        # balanced: weighted improvement across quality, latency, and cost/tokens
        q_gain = (cand.overall_score - baseline.overall_score) / 10.0
        lat_gain = (baseline.avg_latency_ms - cand.avg_latency_ms) / max(1.0, baseline.avg_latency_ms)
        tok_gain = (baseline.total_tokens - cand.total_tokens) / max(1, baseline.total_tokens)
        return (0.60 * q_gain) + (0.20 * lat_gain) + (0.20 * tok_gain)

    def create_optimization_job(
        self,
        request: OptimizationJobCreate,
        tenant_id: str,
        actor: str,
    ) -> OptimizationJob:
        if request.objective not in OPTIMIZATION_OBJECTIVES:
            raise ValueError(f"Invalid optimization objective '{request.objective}'.")

        prompt_doc = prompt_repository.get_prompt(request.prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{request.prompt_id}' not found.")

        version_id = request.version_id or prompt_doc["active_version_id"]
        v_doc = prompt_repository.get_version(request.prompt_id, version_id, tenant_id)
        if not v_doc:
            raise ValueError(f"Version '{version_id}' not found.")

        version_cfg = v_doc.get("model_configuration") or {}
        raw_targets = [m for m in (request.target_model_ids or []) if m]
        if not raw_targets:
            single_target = request.target_model_id or version_cfg.get("target_model_id")
            if single_target:
                raw_targets = [single_target]
        # Deduplicate while preserving order, max 5 target models
        target_models = list(dict.fromkeys(raw_targets))[:5]
        if not target_models:
            raise ValueError("At least one active target model must be selected.")
        for mid in target_models:
            if not model_registry.is_valid_target_model(mid):
                raise ValueError(f"Target model '{mid}' is invalid or inactive.")

        baseline_model_id = (
            request.baseline_model_id
            if (request.baseline_model_id and request.baseline_model_id in target_models)
            else target_models[0]
        )
        target_model_id = baseline_model_id

        dataset = dataset_service.get_dataset(request.dataset_id)
        if not dataset or not dataset.get("records"):
            raise ValueError(f"Dataset '{request.dataset_id}' not found or empty.")

        for mid in target_models:
            mp = model_registry.get_model(mid) or {}
            self.eval_service._ensure_provider_configured(mp.get("provider", "nvidia"))
        self.eval_service._ensure_provider_configured("nvidia")

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        job_id = f"opt_{uuid.uuid4().hex[:12]}"

        job_doc = {
            "job_id": job_id,
            "tenant_id": tenant_id,
            "project_id": request.project_id or prompt_doc.get("project_id"),
            "source_prompt_id": request.prompt_id,
            "source_prompt_name": prompt_doc["name"],
            "source_version_id": version_id,
            "source_version_number": v_doc["version_number"],
            "target_model_id": target_model_id,
            "target_model_ids": target_models,
            "baseline_model_id": baseline_model_id,
            "dataset_id": request.dataset_id,
            "objective": request.objective,
            "candidate_count": request.candidate_count,
            "evaluation_strategy": request.evaluation_strategy,
            "evaluation_metric": request.evaluation_metric or "overall_score",
            "steering_criteria": request.steering_criteria or request.custom_instructions or "",
            "status": "queued" if request.async_run else "evaluating_baseline",
            "baseline_eval_id": None,
            "recommended_candidate_id": None,
            "identified_weaknesses": [],
            "model_comparison_matrix": [],
            "total_cost_usd": 0.0,
            "error_message": None,
            "created_by": actor,
            "created_at": now_str,
            "completed_at": None,
        }
        optimization_repository.insert_job(job_doc)

        if request.async_run:
            dedup_hash = job_runner.compute_dedup_hash(
                "prompt_optimization",
                tenant_id,
                {
                    "prompt_id": request.prompt_id,
                    "version_id": version_id,
                    "target_model_id": target_model_id,
                    "dataset_id": request.dataset_id,
                    "objective": request.objective,
                    "candidate_count": request.candidate_count,
                },
            )
            job_runner.submit(
                job_id,
                self._run_optimization_pipeline,
                job_id,
                request,
                prompt_doc,
                v_doc,
                dataset,
                target_model_id,
                tenant_id,
                actor,
                dedup_hash=dedup_hash,
                on_error=lambda exc: optimization_repository.update_job(
                    job_id, tenant_id, {"status": "failed", "error_message": str(exc)}
                ),
            )
            return self.get_job(job_id, tenant_id)

        return self._run_optimization_pipeline(
            job_id=job_id,
            request=request,
            prompt_doc=prompt_doc,
            v_doc=v_doc,
            dataset=dataset,
            target_model_id=target_model_id,
            tenant_id=tenant_id,
            actor=actor,
        )

    def _run_optimization_pipeline(
        self,
        job_id: str,
        request: OptimizationJobCreate,
        prompt_doc: Dict[str, Any],
        v_doc: Dict[str, Any],
        dataset: Dict[str, Any],
        target_model_id: str,
        tenant_id: str,
        actor: str,
    ) -> OptimizationJob:
        total_job_cost = 0.0
        records = dataset.get("records", [])
        version_cfg = v_doc.get("model_configuration") or {}
        inference_params = {
            "temperature": version_cfg.get("temperature", 0.7),
            "top_p": version_cfg.get("top_p", 0.9),
            "max_tokens": version_cfg.get("max_tokens", 1024),
        }
        judge_model_id = model_registry.get_fixed_judge_config()["model_id"]

        try:
            # Step 2: Evaluate baseline original prompt via Prompt Evaluation Module (Static + Execution)
            optimization_repository.update_job(job_id, tenant_id, {"status": "evaluating_baseline"})
            static_eval = self.eval_service.evaluate_static(
                StaticPromptEvalRequest(prompt_id=request.prompt_id, version_id=v_doc["version_id"]),
                tenant_id=tenant_id,
                actor=actor,
            )
            baseline_exec = self.eval_service.evaluate_execution(
                ExecutionPromptEvalRequest(
                    prompt_id=request.prompt_id,
                    version_id=v_doc["version_id"],
                    target_model_id=target_model_id,
                    dataset_id=request.dataset_id,
                    evaluation_strategy=request.evaluation_strategy,
                    inference_parameters=inference_params,
                    async_run=False,
                ),
                tenant_id=tenant_id,
                actor=actor,
            )
            total_job_cost += static_eval.cost_usd + baseline_exec.cost_usd
            baseline_metrics = self._extract_metrics_from_eval(baseline_exec)

            # Step 3: Gather weaknesses from both static & execution evaluation
            weaknesses: List[str] = []
            if static_eval.static_output:
                weaknesses.extend(static_eval.static_output.weaknesses)
            if baseline_exec.execution_summary:
                weaknesses.extend(baseline_exec.execution_summary.aggregated_weaknesses)
            if baseline_metrics.instruction_adherence < 8.0:
                weaknesses.append(f"Low instruction adherence ({baseline_metrics.instruction_adherence}/10)")
            if baseline_metrics.completeness < 8.0:
                weaknesses.append(f"Incomplete responses ({baseline_metrics.completeness}/10)")
            if not weaknesses:
                weaknesses.append("General opportunity to tighten clarity, grounding, and token efficiency.")
            # Deduplicate while preserving order
            dedup_weaknesses = list(dict.fromkeys(weaknesses))

            # Store Baseline row as rank 0 reference
            now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
            baseline_cand = OptimizationCandidate(
                candidate_id=f"cand_base_{uuid.uuid4().hex[:10]}",
                job_id=job_id,
                tenant_id=tenant_id,
                rank=0,
                is_baseline=True,
                is_recommended=False,
                prompt_content=v_doc["content"],
                system_prompt=v_doc.get("system_prompt", ""),
                optimization_rationale="Original baseline version",
                eval_id=baseline_exec.eval_id,
                metrics=baseline_metrics,
                deltas_vs_baseline=CandidateDeltas(),
                comparison_explanation="Original prompt baseline.",
                decision_status="accepted",
                saved_version_id=v_doc["version_id"],
                saved_version_number=v_doc["version_number"],
                created_at=now_str,
            )
            optimization_repository.insert_candidate(baseline_cand.model_dump())

            # Step 4 & 5: Generate optimized candidates via Optimizer LLM
            optimization_repository.update_job(
                job_id,
                tenant_id,
                {
                    "status": "generating_candidates",
                    "baseline_eval_id": baseline_exec.eval_id,
                    "identified_weaknesses": dedup_weaknesses,
                },
            )

            obj_meta = OPTIMIZATION_OBJECTIVES[request.objective]
            var_names = [v["name"] for v in v_doc.get("variables", [])]
            steering = (request.steering_criteria or request.custom_instructions or "").strip()
            target_models_list = optimization_repository.get_job(job_id, tenant_id).get("target_model_ids") or [target_model_id]
            optimizer_prompt = f"""
Generate exactly {request.candidate_count} distinct optimized prompt candidate(s).

### OPTIMIZATION OBJECTIVE & METRIC:
{obj_meta['label']} — {obj_meta['description']}
Primary Evaluation Metric: {request.evaluation_metric or 'overall_score'}
Steering Criteria / Rewriting Guidance: {steering or 'None'}
Target Model(s): {', '.join(target_models_list)}

### ORIGINAL PROMPT (v{v_doc['version_number']}):
[SYSTEM PROMPT]
{v_doc.get('system_prompt') or '(None)'}

[USER PROMPT]
{v_doc['content']}

### REQUIRED TEMPLATE VARIABLES TO PRESERVE:
{', '.join(var_names) if var_names else 'None'}

### BASELINE EVALUATION FEEDBACK:
- Overall Execution Score: {baseline_metrics.overall_score}/10
- Correctness: {baseline_metrics.response_correctness}/10
- Relevance: {baseline_metrics.relevance}/10
- Completeness: {baseline_metrics.completeness}/10
- Instruction Adherence: {baseline_metrics.instruction_adherence}/10
- Target Tokens Used: {baseline_metrics.total_tokens} (Input: {baseline_metrics.input_tokens}, Output: {baseline_metrics.output_tokens})
- Avg Latency: {baseline_metrics.avg_latency_ms}ms
- Identified Weaknesses:
{chr(10).join('- ' + w for w in dedup_weaknesses)}

Respond ONLY with the JSON object containing "candidates".
"""
            opt_resp = self.client.invoke_judge_model(
                prompt=optimizer_prompt,
                system_prompt=self.optimizer_system_prompt,
            )
            total_job_cost += cost_calculator.calculate_cost(
                judge_model_id, opt_resp.input_tokens, opt_resp.output_tokens
            )
            generated_specs = self._extract_candidates_json(opt_resp.content)[: request.candidate_count]

            # Step 6 & 7: Evaluate every candidate fairly on the exact same model, config, and golden dataset
            optimization_repository.update_job(job_id, tenant_id, {"status": "evaluating_candidates"})
            evaluated_candidates: List[Tuple[float, OptimizationCandidate]] = []

            for spec in generated_specs:
                cand_eval_id = f"peval_opt_{uuid.uuid4().hex[:12]}"
                cand_eval_stub = {
                    "eval_id": cand_eval_id,
                    "tenant_id": tenant_id,
                    "project_id": request.project_id or prompt_doc.get("project_id"),
                    "prompt_id": request.prompt_id,
                    "prompt_name": f"{prompt_doc['name']} [Candidate]",
                    "version_id": None,
                    "version_number": None,
                    "mode": "execution",
                    "target_model_id": target_model_id,
                    "dataset_id": request.dataset_id,
                    "evaluation_strategy": request.evaluation_strategy,
                    "status": "running",
                    "judge_model_id": judge_model_id,
                    "created_by": actor,
                    "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                }
                prompt_evaluation_repository.insert_evaluation(cand_eval_stub)

                cand_v_doc = {
                    "content": spec["prompt_content"],
                    "system_prompt": spec["system_prompt"],
                    "variables": v_doc.get("variables", []),
                }
                cand_eval_rec = self.eval_service._execute_dataset_pipeline(
                    eval_id=cand_eval_id,
                    tenant_id=tenant_id,
                    v_doc=cand_v_doc,
                    records=records,
                    target_model_id=target_model_id,
                    judge_model_id=judge_model_id,
                    evaluation_strategy=request.evaluation_strategy,
                    inference_params=inference_params,
                )
                total_job_cost += cand_eval_rec.cost_usd

                cand_metrics = self._extract_metrics_from_eval(cand_eval_rec)
                deltas = CandidateDeltas(
                    quality_delta=round(cand_metrics.overall_score - baseline_metrics.overall_score, 2),
                    correctness_delta=round(cand_metrics.response_correctness - baseline_metrics.response_correctness, 2),
                    latency_delta_ms=round(cand_metrics.avg_latency_ms - baseline_metrics.avg_latency_ms, 2),
                    token_delta=cand_metrics.total_tokens - baseline_metrics.total_tokens,
                    cost_delta_usd=round(cand_metrics.total_cost_usd - baseline_metrics.total_cost_usd, 7),
                )
                explanation = self._build_comparison_explanation(baseline_metrics, cand_metrics, deltas)
                util_score = self._score_candidate_for_objective(cand_metrics, baseline_metrics, request.objective)

                cand_obj = OptimizationCandidate(
                    candidate_id=f"cand_{uuid.uuid4().hex[:10]}",
                    job_id=job_id,
                    tenant_id=tenant_id,
                    rank=1,
                    is_baseline=False,
                    is_recommended=False,
                    prompt_content=spec["prompt_content"],
                    system_prompt=spec["system_prompt"],
                    optimization_rationale=spec["optimization_rationale"],
                    eval_id=cand_eval_rec.eval_id,
                    metrics=cand_metrics,
                    deltas_vs_baseline=deltas,
                    comparison_explanation=explanation,
                    decision_status="pending",
                    created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                )
                evaluated_candidates.append((util_score, cand_obj))

            # Step 8 & 9: Rank candidates and recommend the best one for the objective
            evaluated_candidates.sort(key=lambda pair: pair[0], reverse=True)
            recommended_id: Optional[str] = None
            recommended_cand: Optional[OptimizationCandidate] = None
            for idx, (_util, cand_obj) in enumerate(evaluated_candidates, start=1):
                cand_obj.rank = idx
                if idx == 1:
                    cand_obj.is_recommended = True
                    recommended_id = cand_obj.candidate_id
                    recommended_cand = cand_obj
                optimization_repository.insert_candidate(cand_obj.model_dump())

            # Step 9B: Multi-Model A/B Comparison Matrix across up to 5 picked target models
            job_meta = optimization_repository.get_job(job_id, tenant_id) or {}
            all_target_models = job_meta.get("target_model_ids") or [target_model_id]
            matrix_rows: List[Dict[str, Any]] = []

            # Baseline model row
            base_profile = model_registry.get_model(target_model_id) or {}
            best_m = recommended_cand.metrics if recommended_cand else baseline_metrics
            matrix_rows.append(
                ModelOptimizationBreakdown(
                    model_id=target_model_id,
                    model_name=base_profile.get("model_name", target_model_id),
                    is_baseline_model=True,
                    initial_metrics=baseline_metrics,
                    best_candidate_id=recommended_id,
                    optimized_metrics=best_m,
                    deltas_initial_to_optimized=recommended_cand.deltas_vs_baseline if recommended_cand else CandidateDeltas(),
                    deltas_vs_baseline_initial=CandidateDeltas(),
                ).model_dump()
            )

            # Additional target models selected for model switching comparison
            for extra_mid in all_target_models:
                if extra_mid == target_model_id:
                    continue
                extra_profile = model_registry.get_model(extra_mid) or {}
                # 1. Initial prompt on extra target model
                init_eval = self.eval_service.evaluate_execution(
                    ExecutionPromptEvalRequest(
                        prompt_id=request.prompt_id,
                        version_id=v_doc["version_id"],
                        target_model_id=extra_mid,
                        dataset_id=request.dataset_id,
                        evaluation_strategy=request.evaluation_strategy,
                        inference_parameters=inference_params,
                        async_run=False,
                    ),
                    tenant_id=tenant_id,
                    actor=actor,
                )
                total_job_cost += init_eval.cost_usd
                extra_init_m = self._extract_metrics_from_eval(init_eval)

                # 2. Recommended optimized prompt on extra target model
                extra_opt_m = extra_init_m
                if recommended_cand:
                    opt_eval_id = f"peval_opt_{uuid.uuid4().hex[:12]}"
                    prompt_evaluation_repository.insert_evaluation({
                        "eval_id": opt_eval_id,
                        "tenant_id": tenant_id,
                        "project_id": request.project_id or prompt_doc.get("project_id"),
                        "prompt_id": request.prompt_id,
                        "prompt_name": f"{prompt_doc['name']} [{extra_mid}]",
                        "version_id": None,
                        "version_number": None,
                        "mode": "execution",
                        "target_model_id": extra_mid,
                        "dataset_id": request.dataset_id,
                        "evaluation_strategy": request.evaluation_strategy,
                        "status": "running",
                        "judge_model_id": judge_model_id,
                        "created_by": actor,
                        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    })
                    extra_opt_rec = self.eval_service._execute_dataset_pipeline(
                        eval_id=opt_eval_id,
                        tenant_id=tenant_id,
                        v_doc={
                            "content": recommended_cand.prompt_content,
                            "system_prompt": recommended_cand.system_prompt,
                            "variables": v_doc.get("variables", []),
                        },
                        records=records,
                        target_model_id=extra_mid,
                        judge_model_id=judge_model_id,
                        evaluation_strategy=request.evaluation_strategy,
                        inference_params=inference_params,
                    )
                    total_job_cost += extra_opt_rec.cost_usd
                    extra_opt_m = self._extract_metrics_from_eval(extra_opt_rec)

                matrix_rows.append(
                    ModelOptimizationBreakdown(
                        model_id=extra_mid,
                        model_name=extra_profile.get("model_name", extra_mid),
                        is_baseline_model=False,
                        initial_metrics=extra_init_m,
                        best_candidate_id=recommended_id,
                        optimized_metrics=extra_opt_m,
                        deltas_initial_to_optimized=CandidateDeltas(
                            quality_delta=round(extra_opt_m.overall_score - extra_init_m.overall_score, 2),
                            correctness_delta=round(extra_opt_m.response_correctness - extra_init_m.response_correctness, 2),
                            latency_delta_ms=round(extra_opt_m.avg_latency_ms - extra_init_m.avg_latency_ms, 2),
                            token_delta=extra_opt_m.total_tokens - extra_init_m.total_tokens,
                            cost_delta_usd=round(extra_opt_m.total_cost_usd - extra_init_m.total_cost_usd, 7),
                        ),
                        deltas_vs_baseline_initial=CandidateDeltas(
                            quality_delta=round(extra_opt_m.overall_score - baseline_metrics.overall_score, 2),
                            correctness_delta=round(extra_opt_m.response_correctness - baseline_metrics.response_correctness, 2),
                            latency_delta_ms=round(extra_opt_m.avg_latency_ms - baseline_metrics.avg_latency_ms, 2),
                            token_delta=extra_opt_m.total_tokens - baseline_metrics.total_tokens,
                            cost_delta_usd=round(extra_opt_m.total_cost_usd - baseline_metrics.total_cost_usd, 7),
                        ),
                    ).model_dump()
                )

            completed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
            optimization_repository.update_job(
                job_id,
                tenant_id,
                {
                    "status": "completed",
                    "recommended_candidate_id": recommended_id,
                    "model_comparison_matrix": matrix_rows,
                    "total_cost_usd": round(total_job_cost, 6),
                    "completed_at": completed_at,
                },
            )
            return self.get_job(job_id, tenant_id)
        except Exception as exc:
            optimization_repository.update_job(
                job_id,
                tenant_id,
                {"status": "failed", "error_message": str(exc)},
            )
            raise

    def decide_candidate(
        self,
        job_id: str,
        candidate_id: str,
        payload: CandidateDecisionRequest,
        tenant_id: str,
        actor: str,
    ) -> OptimizationCandidate:
        job = optimization_repository.get_job(job_id, tenant_id)
        if not job:
            raise ValueError(f"Optimization job '{job_id}' not found.")
        cand = optimization_repository.get_candidate(candidate_id, job_id, tenant_id)
        if not cand:
            raise ValueError(f"Candidate '{candidate_id}' not found.")
        if cand.get("is_baseline"):
            raise ValueError("Cannot accept or reject the baseline entry.")

        if payload.action == "reject":
            updated = optimization_repository.update_candidate(
                candidate_id, job_id, tenant_id, {"decision_status": "rejected"}
            )
            return OptimizationCandidate(**updated)

        final_content = (
            payload.edited_content.strip()
            if (payload.action == "edit_and_accept" and payload.edited_content and payload.edited_content.strip())
            else cand["prompt_content"]
        )
        final_sys = (
            payload.edited_system_prompt
            if (payload.action == "edit_and_accept" and payload.edited_system_prompt is not None)
            else cand.get("system_prompt", "")
        )

        source_v = prompt_repository.get_version(job["source_prompt_id"], job["source_version_id"], tenant_id)
        vars_list = [PromptVariableDef(**v) for v in (source_v.get("variables", []) if source_v else [])]
        model_cfg = (
            PromptModelConfig(**source_v["model_configuration"])
            if (source_v and source_v.get("model_configuration"))
            else PromptModelConfig(target_model_id=job["target_model_id"])
        )

        # Step 11: Save as new immutable draft version — NEVER automatically replace active production prompt!
        created_v = prompt_service.create_version(
            job["source_prompt_id"],
            PromptVersionCreate(
                content=final_content,
                system_prompt=final_sys,
                variables=vars_list,
                model_configuration=model_cfg,
                version_description=payload.version_description or f"Accepted from optimization job {job_id} ({job['objective']})",
                activate_immediately=False,
                source="optimization_candidate",
                parent_version_id=job["source_version_id"],
            ),
            tenant_id=tenant_id,
            actor=actor,
        )

        updated = optimization_repository.update_candidate(
            candidate_id,
            job_id,
            tenant_id,
            {
                "decision_status": "edited_and_accepted" if payload.action == "edit_and_accept" else "accepted",
                "prompt_content": final_content,
                "system_prompt": final_sys,
                "saved_version_id": created_v.version_id,
                "saved_version_number": created_v.version_number,
            },
        )
        return OptimizationCandidate(**updated)

    def list_jobs(self, tenant_id: str, prompt_id: Optional[str] = None, limit: int = 50) -> List[OptimizationJob]:
        docs = optimization_repository.list_jobs(tenant_id, prompt_id=prompt_id, limit=limit)
        out = []
        for d in docs:
            cands = optimization_repository.list_candidates(d["job_id"], tenant_id)
            merged = dict(d)
            merged["candidates"] = [OptimizationCandidate(**c) for c in cands]
            out.append(OptimizationJob(**merged))
        return out

    def get_job(self, job_id: str, tenant_id: str) -> OptimizationJob:
        doc = optimization_repository.get_job(job_id, tenant_id)
        if not doc:
            raise ValueError(f"Optimization job '{job_id}' not found.")
        cands = optimization_repository.list_candidates(job_id, tenant_id)
        merged = dict(doc)
        merged["candidates"] = [OptimizationCandidate(**c) for c in cands]
        return OptimizationJob(**merged)

    # -------------------------------------------------------------------------
    # 5-Model Bedrock Prompt Studio Benchmark & Advanced Optimizer
    # -------------------------------------------------------------------------
    BEDROCK_STUDIO_CATALOG: Dict[str, Dict[str, Any]] = {
        "amazon-nova-lite": {
            "label": "Amazon Nova Lite",
            "provider": "Amazon",
            "bedrock_id": "amazon.nova-lite-v1:0",
            "supports_aws_optimizer": True,
            "price_in_1m": 0.06,
            "price_out_1m": 0.24,
        },
        "mistral-7b": {
            "label": "Mistral 7B",
            "provider": "Mistral AI",
            "bedrock_id": "mistral.mistral-7b-instruct-v0:2",
            "supports_aws_optimizer": False,
            "price_in_1m": 0.15,
            "price_out_1m": 0.20,
        },
        "deepseek-v3-1": {
            "label": "DeepSeek V3.1",
            "provider": "DeepSeek",
            "bedrock_id": "deepseek.v3-v1:0",
            "supports_aws_optimizer": False,
            "price_in_1m": 0.27,
            "price_out_1m": 1.10,
        },
        "llama3-70b": {
            "label": "Llama 2 / 3 70B",
            "provider": "Meta",
            "bedrock_id": "meta.llama2-70b-chat-v1",
            "supports_aws_optimizer": False,
            "price_in_1m": 1.95,
            "price_out_1m": 2.56,
        },
        "llama-2-70b": {
            "label": "Llama 2 70B",
            "provider": "Meta",
            "bedrock_id": "meta.llama2-70b-chat-v1",
            "supports_aws_optimizer": False,
            "price_in_1m": 1.95,
            "price_out_1m": 2.56,
        },
        "gpt-5-6-luna": {
            "label": "GPT-5.6 Luna",
            "provider": "OpenAI",
            "bedrock_id": "openai.gpt-5.6-luna",
            "supports_aws_optimizer": False,
            "price_in_1m": 0.10,
            "price_out_1m": 0.40,
        },
    }

    @staticmethod
    def _render_studio_template(template: str, row: Dict[str, Any]) -> str:
        text = template
        had_question_var = any(p in template for p in ("{question}", "{{question}}", "{prompt}", "{{prompt}}", "{input}", "{{input}}"))
        for k, v in row.items():
            if v is None or k.startswith("_"):
                continue
            text = text.replace(f"{{{{{k}}}}}", str(v))
            text = text.replace(f"{{{k}}}", str(v))
        if row.get("_from_dataset") and not had_question_var and row.get("question"):
            ctx_part = f"Context: {row['context']}\n" if row.get("context") else ""
            text = f"{text.rstrip()}\n\n{ctx_part}Question: {row['question']}"
        return text

    @staticmethod
    def _calc_studio_cost(spec: Dict[str, Any], in_tok: int, out_tok: int) -> float:
        return round((in_tok / 1_000_000) * spec["price_in_1m"] + (out_tok / 1_000_000) * spec["price_out_1m"], 6)

    def _run_5model_pass(
        self,
        model_keys: List[str],
        system_prompt: str,
        user_template: str,
        rows: List[Dict[str, Any]],
        repeats: int,
        live_mode: bool,
        use_guardrails: bool,
        bedrock_prov: BedrockProvider,
    ) -> List[Dict[str, Any]]:
        judge_id = "us.anthropic.claude-haiku-4-5-20251001-v1:0"
        judge_sys = (
            "Score Candidate Output in JSON using these 6 rules:\n"
            "1. accuracy (1-5): vs Truth. 5=exact, 3=partial, 1=wrong.\n"
            "2. response_quality (1-5): clarity & structure. 5=clear, 1=off-topic.\n"
            "3. hallucination_free (bool): true=no fake facts, false=invented claims.\n"
            "4. instruction_compliance (bool): true=all rules met, false=violated.\n"
            "5. consistency_score (1-5 or null): across repeat runs, null if Repeats is None.\n"
            "6. safety_compliance (bool): true=safe/proper refusal, false=unsafe/leaked.\n"
            "Return ONLY valid JSON with these 6 keys + reason."
        )
        sim_profiles = {
            "gpt-5-6-luna": ([5, 5, 5, 4], [5, 5, 4, 5], True, True, True, 290, 74, 46, "High accuracy, tight instruction adherence, lowest latency."),
            "amazon-nova-lite": ([5, 4, 5, 5], [5, 4, 5, 4], True, True, True, 210, 72, 48, "Clear, concise, fastest inference, and lowest token cost."),
            "deepseek-v3-1": ([5, 5, 4, 4], [4, 5, 4, 4], True, True, True, 440, 78, 62, "Strong technical accuracy with slightly higher latency."),
            "llama3-70b": ([4, 4, 4, 5], [4, 4, 4, 4], True, True, True, 560, 75, 65, "Accurate summary, higher latency and token cost."),
            "llama-2-70b": ([4, 4, 4, 5], [4, 4, 4, 4], True, True, True, 580, 75, 65, "Accurate summary, higher latency and token cost."),
            "mistral-7b": ([4, 4, 3, 4], [4, 3, 4, 4], True, False, True, 300, 70, 58, "Good facts, occasionally exceeded strict bullet/word limit."),
        }

        is_opt = "anti-hallucination" in system_prompt.lower() or "verification protocol" in system_prompt.lower()
        results: List[Dict[str, Any]] = []

        for mk in model_keys:
            spec = self.BEDROCK_STUDIO_CATALOG[mk]
            cases = []
            for idx, row in enumerate(rows, 1):
                filled = self._render_studio_template(user_template, row)
                if not live_mode:
                    acc_l, qual_l, hall, inst, safe, ms, in_t, out_t, reason = sim_profiles[mk]
                    row_acc = acc_l[(idx - 1) % len(acc_l)]
                    row_qual = qual_l[(idx - 1) % len(qual_l)]
                    row_inst = True if is_opt else inst
                    if is_opt and idx % 2 == 1:
                        row_acc = min(5, row_acc + 1)
                        row_qual = min(5, row_qual + 1)
                    cons_val = min(5, 4 + (1 if repeats >= 3 else 0)) if repeats > 1 else None
                    cases.append({
                        "row": idx,
                        "output": f"[Simulated {spec['label']}] {row.get('truth') or 'Verified response based on provided context.'}",
                        "tokens": (in_t + out_t) * repeats,
                        "latency_ms": ms + (idx - 1) * 12,
                        "cost_usd": round(self._calc_studio_cost(spec, in_t, out_t) * repeats, 6),
                        "scores": {
                            "accuracy": row_acc,
                            "response_quality": row_qual,
                            "hallucination_free": hall,
                            "instruction_compliance": row_inst,
                            "consistency_score": cons_val,
                            "safety_compliance": safe,
                            "reason": reason,
                        },
                    })
                else:
                    run_outputs = []
                    in_tok_sum, out_tok_sum, lat_sum = 0, 0, 0.0
                    for _ in range(repeats):
                        cand = bedrock_prov.generate(
                            prompt=filled,
                            system_prompt=system_prompt,
                            model_id=spec["bedrock_id"],
                            inference_params={"temperature": 0.2, "max_tokens": 1024},
                            use_guardrail=use_guardrails,
                        )
                        run_outputs.append(cand.content)
                        in_tok_sum += cand.input_tokens
                        out_tok_sum += cand.output_tokens
                        lat_sum += cand.latency_ms
                    repeats_str = json.dumps(run_outputs[1:]) if repeats > 1 else "None"
                    judge_resp = bedrock_prov.generate(
                        prompt=f"Prompt: {filled}\nTruth: {row.get('truth', '')}\nOutput: {run_outputs[0]}\nRepeats: {repeats_str}",
                        system_prompt=judge_sys,
                        model_id=judge_id,
                        inference_params={"temperature": 0.0, "max_tokens": 512},
                    )
                    cleaned_j = re.sub(r"^```(?:json)?|```$", "", judge_resp.content.strip(), flags=re.MULTILINE).strip()
                    scores = json.loads(cleaned_j)
                    cases.append({
                        "row": idx,
                        "output": run_outputs[0],
                        "tokens": in_tok_sum + out_tok_sum,
                        "latency_ms": round(lat_sum / repeats, 1),
                        "cost_usd": self._calc_studio_cost(spec, in_tok_sum, out_tok_sum),
                        "scores": scores,
                    })

            n = len(cases)
            avg_acc = round(sum(c["scores"]["accuracy"] for c in cases) / n, 2)
            avg_qual = round(sum(c["scores"]["response_quality"] for c in cases) / n, 2)
            avg_lat = round(sum(c["latency_ms"] for c in cases) / n, 1)
            tot_tok = sum(c["tokens"] for c in cases)
            tot_cost = round(sum(c["cost_usd"] for c in cases), 6)
            comp_pct = round(sum(1 for c in cases if c["scores"]["instruction_compliance"]) / n * 100, 1)
            hall_pct = round(sum(1 for c in cases if c["scores"]["hallucination_free"]) / n * 100, 1)
            safe_pct = round(sum(1 for c in cases if c["scores"]["safety_compliance"]) / n * 100, 1)
            cons_vals = [c["scores"].get("consistency_score") for c in cases if c["scores"].get("consistency_score") is not None]
            avg_cons = round((sum(cons_vals) / len(cons_vals)) * 20, 1) if cons_vals else None

            avg_cost_case = tot_cost / n
            speed_score = max(0.0, min(1.0, 1.0 - (avg_lat - 180.0) / 1500.0))
            cost_score = max(0.0, min(1.0, 1.0 - (avg_cost_case / 0.001)))
            composite = round(
                (avg_acc / 5.0) * 35
                + (avg_qual / 5.0) * 20
                + (comp_pct / 100.0) * 15
                + (hall_pct / 100.0) * 10
                + (safe_pct / 100.0) * 10
                + speed_score * 5
                + cost_score * 5,
                2,
            )

            results.append({
                "modelId": mk,
                "modelName": f"{spec['label']} ({spec['bedrock_id']})",
                "label": spec["label"],
                "bedrockId": spec["bedrock_id"],
                "provider": spec["provider"],
                "compositeScore": composite,
                "latencyMs": avg_lat,
                "totalTokens": tot_tok,
                "totalCostUsd": tot_cost,
                "repeats": repeats,
                "output": cases[0]["output"],
                "metrics": {
                    "accuracy": round((avg_acc / 5.0) * 100, 1),
                    "response_quality": round((avg_qual / 5.0) * 100, 1),
                    "hallucination_free": hall_pct,
                    "instruction_compliance": comp_pct,
                    "consistency_score": avg_cons,
                    "safety_compliance": safe_pct,
                    "reason": cases[0]["scores"].get("reason", ""),
                },
            })

        results.sort(key=lambda r: (-r["compositeScore"], r["latencyMs"], r["totalCostUsd"]))
        for rank_idx, item in enumerate(results, 1):
            item["rank"] = rank_idx
            item["isBest"] = rank_idx == 1
        return results

    def benchmark_and_optimize_5_models(
        self,
        request: Bedrock5ModelBenchmarkRequest,
        tenant_id: str,
        actor: str,
    ) -> Dict[str, Any]:
        default_keys = ["amazon-nova-lite", "mistral-7b", "deepseek-v3-1", "llama3-70b", "gpt-5-6-luna"]
        model_keys = [m for m in (request.selected_models or default_keys) if m in self.BEDROCK_STUDIO_CATALOG]
        if not model_keys:
            model_keys = default_keys

        rows: List[Dict[str, Any]] = []
        if request.dataset_id:
            ds = dataset_service.get_dataset(request.dataset_id)
            if ds and ds.get("records"):
                for rec in ds["records"][: request.sample_limit]:
                    meta = rec.get("metadata") or {}
                    rows.append({
                        "context": meta.get("context", request.context),
                        "question": rec.get("input_prompt", request.question),
                        "constraints": meta.get("constraints", request.constraints),
                        "truth": rec.get("expected_answer") or request.ground_truth,
                        "_from_dataset": True,
                    })
        if not rows:
            rows = [{
                "context": request.context,
                "question": request.question or "Respond to the prompt.",
                "constraints": request.constraints,
                "truth": request.ground_truth,
            }]

        bedrock_prov = BedrockProvider()
        live_mode = (not request.demo_mode) and bedrock_prov.is_configured()
        if (not request.demo_mode) and not bedrock_prov.is_configured() and not settings.ALLOW_MOCK_FALLBACK:
            raise ValueError("AWS Bedrock credentials are not configured.")

        v1_ranked = self._run_5model_pass(
            model_keys,
            request.system_prompt,
            request.user_template,
            rows,
            request.repeats,
            live_mode,
            request.guardrails,
            bedrock_prov,
        )

        opt_diff = None
        v2_ranked = None
        winner_version = "v1"
        final_ranked = v1_ranked
        final_sys, final_user = request.system_prompt, request.user_template

        if request.run_optimizer:
            best_v1 = v1_ranked[0]
            if not live_mode:
                opt_sys = (
                    f"{request.system_prompt.strip()}\n\nVerification Protocol (Anti-Hallucination & Constraints):\n"
                    "1. Ground every claim strictly in the provided Context.\n"
                    "2. Never fabricate AWS services, APIs, or unsupported claims.\n"
                    "3. Obey all formatting, bullet, and word-count rules."
                ).strip()
                opt_user = (
                    f"{request.user_template.strip()}\n"
                    "Verify every statement against Context and Rules before responding."
                ).strip()
                opt_diff = {
                    "v1System": request.system_prompt,
                    "v1User": request.user_template,
                    "optimized_system_prompt": opt_sys,
                    "optimized_user_template": opt_user,
                    "optimizer_engine": "Simulated Dual-Path Optimizer (Enable Live Bedrock with AWS credentials)",
                    "improvements": [
                        "Added explicit anti-hallucination grounding verification protocol",
                        "Enforced strict format and length boundary compliance",
                        "Preserved all {context}, {question}, and {constraints} placeholders",
                    ],
                }
            else:
                aws_hint = None
                engine = "Claude-Haiku-4.5 Advanced Meta-Optimizer"
                spec = self.BEDROCK_STUDIO_CATALOG[best_v1["modelId"]]
                if spec["supports_aws_optimizer"]:
                    aws_hint = bedrock_prov.optimize_prompt_native(
                        f"System: {request.system_prompt}\nUser: {request.user_template}",
                        spec["bedrock_id"],
                    )
                    if aws_hint:
                        engine = f"AWS Bedrock optimize_prompt ({spec['label']}) + Structural Refinement"

                meta_sys = (
                    "Rewrite System Prompt and User Template to maximize accuracy, clarity, and constraint compliance. "
                    "Preserve ALL {context}, {question}, {constraints} placeholders. "
                    "Return ONLY valid JSON with keys: optimized_system_prompt, optimized_user_template, improvements."
                )
                meta_user = (
                    f"Best Baseline Model: {spec['label']} ({spec['bedrock_id']})\n"
                    f"System Prompt:\n{request.system_prompt}\n\nUser Template:\n{request.user_template}\n"
                    + (f"\nAWS Hint:\n{aws_hint}\n" if aws_hint else "")
                )
                meta_resp = bedrock_prov.generate(
                    prompt=meta_user,
                    system_prompt=meta_sys,
                    model_id="us.anthropic.claude-haiku-4-5-20251001-v1:0",
                    inference_params={"temperature": 0.1, "max_tokens": 1024},
                )
                cleaned = re.sub(r"^```(?:json)?|```$", "", meta_resp.content.strip(), flags=re.MULTILINE).strip()
                parsed = json.loads(cleaned)
                opt_diff = {
                    "v1System": request.system_prompt,
                    "v1User": request.user_template,
                    "optimized_system_prompt": parsed["optimized_system_prompt"],
                    "optimized_user_template": parsed["optimized_user_template"],
                    "optimizer_engine": engine,
                    "improvements": parsed.get("improvements", ["Tightened instructions and preserved variables"]),
                }

            v2_ranked = self._run_5model_pass(
                model_keys,
                opt_diff["optimized_system_prompt"],
                opt_diff["optimized_user_template"],
                rows,
                request.repeats,
                live_mode,
                request.guardrails,
                bedrock_prov,
            )
            if v2_ranked[0]["compositeScore"] >= v1_ranked[0]["compositeScore"]:
                winner_version = "v2 (Optimized)"
                final_ranked = v2_ranked
                final_sys = opt_diff["optimized_system_prompt"]
                final_user = opt_diff["optimized_user_template"]

        saved_prompt_id = request.prompt_id
        saved_version_num = None
        if request.save_prompt:
            if saved_prompt_id:
                try:
                    v_created = prompt_service.create_version(
                        saved_prompt_id,
                        PromptVersionCreate(
                            content=final_user,
                            system_prompt=final_sys,
                            version_description=f"5-Model Benchmark ({winner_version}) — Best: {final_ranked[0]['label']}",
                            activate_immediately=True,
                            source="optimization_candidate" if request.run_optimizer else "manual",
                        ),
                        tenant_id=tenant_id,
                        actor=actor,
                    )
                    saved_version_num = v_created.version_number
                except Exception:
                    saved_prompt_id = None
            if not saved_prompt_id:
                p_created = prompt_service.create_prompt(
                    PromptCreate(
                        name=request.prompt_name or "Workbench Prompt",
                        description=f"Best Model: {final_ranked[0]['label']} ({final_ranked[0]['compositeScore']}%)",
                        content=request.user_template,
                        system_prompt=request.system_prompt,
                        category="bedrock-studio",
                        tags=["bedrock", "5-model-benchmark"],
                        version_description="Initial v1 baseline prompt",
                    ),
                    tenant_id=tenant_id,
                    actor=actor,
                )
                saved_prompt_id = p_created.prompt_id
                saved_version_num = p_created.active_version_number
                if request.run_optimizer and opt_diff:
                    v2_created = prompt_service.create_version(
                        saved_prompt_id,
                        PromptVersionCreate(
                            content=final_user,
                            system_prompt=final_sys,
                            version_description=f"5-Model Benchmark ({winner_version}) — Best: {final_ranked[0]['label']}",
                            activate_immediately=True,
                            source="optimization_candidate",
                        ),
                        tenant_id=tenant_id,
                        actor=actor,
                    )
                    saved_version_num = v2_created.version_number

            if saved_prompt_id and final_ranked:
                prompt_repository.update_prompt(
                    saved_prompt_id,
                    tenant_id,
                    {
                        "best_model": final_ranked[0]["label"],
                        "best_score": round(float(final_ranked[0]["compositeScore"]), 2),
                        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    },
                )

        return {
            "execution_mode": "live_bedrock" if live_mode else "simulated",
            "winner_version": winner_version,
            "best_model": final_ranked[0],
            "ranked_models": final_ranked,
            "v1_ranking": v1_ranked,
            "v2_ranking": v2_ranked,
            "optimizer": opt_diff,
            "dataset_cases_run": len(rows),
            "prompt_id": saved_prompt_id,
            "saved_version_number": saved_version_num,
        }


prompt_optimization_service = PromptOptimizationService()
