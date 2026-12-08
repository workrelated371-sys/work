import datetime
import json
import logging
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from backend.app.repositories.optimization_repository import optimization_repository
from backend.app.repositories.prompt_evaluation_repository import prompt_evaluation_repository
from backend.app.repositories.prompt_repository import prompt_repository
from backend.app.schemas.optimization import (
    OPTIMIZATION_OBJECTIVES,
    CandidateComparisonMetrics,
    CandidateDecisionRequest,
    CandidateDeltas,
    ModelOptimizationBreakdown,
    OptimizationCandidate,
    OptimizationJob,
    OptimizationJobCreate,
)
from backend.app.schemas.prompt import PromptModelConfig, PromptVariableDef, PromptVersion, PromptVersionCreate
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


prompt_optimization_service = PromptOptimizationService()
