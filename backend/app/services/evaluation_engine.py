import uuid
import datetime
import logging
from typing import Dict, Any, Optional

from backend.app.schemas.evaluation import (
    EvaluationRequest,
    EvaluationResult,
    EvaluationRun,
    TokenUsageDetail
)
from backend.app.services.model_registry import model_registry
from backend.app.services.model_client import model_client
from backend.app.services.judge_service import judge_service
from backend.app.services.token_tracker import TokenTracker
from backend.app.services.cost_calculator import cost_calculator
from backend.app.core.database import get_db

logger = logging.getLogger(__name__)


class EvaluationEngine:
    def __init__(self):
        pass

    def run_single_evaluation(self, request: EvaluationRequest) -> EvaluationResult:
        db = get_db()

        project = db.projects.find_one({"project_id": request.project_id})
        if not project:
            raise ValueError(f"Project with ID '{request.project_id}' does not exist.")

        target_model_id = request.target_model_id or project.get("selected_target_model")
        eval_focus = request.evaluation_focus or project.get("evaluation_focus", "balanced")
        custom_weights = request.custom_dimension_weights or project.get("custom_dimension_weights")

        from backend.app.schemas.project import DEFAULT_SELECTED_METRICS
        selected_metrics = request.selected_metrics or project.get("selected_metrics") or list(DEFAULT_SELECTED_METRICS)
        raw_custom_metrics = (
            [cm.model_dump() for cm in request.custom_metrics]
            if request.custom_metrics is not None
            else (project.get("custom_metrics") or [])
        )
        # Resolve any selected custom metrics stored in the global custom_metrics library
        known_cm_ids = {cm.get("metric_id") for cm in raw_custom_metrics}
        missing_cm_ids = [
            m for m in selected_metrics
            if m not in known_cm_ids and m not in (
                "accuracy", "relevance", "completeness", "clarity", "instruction_following", "safety",
                "hallucination_resistance", "conciseness", "tone_empathy", "format_compliance"
            )
        ]
        if missing_cm_ids:
            extra_cms = list(db.custom_metrics.find({"metric_id": {"$in": missing_cm_ids}}, {"_id": 0}))
            raw_custom_metrics = list(raw_custom_metrics) + extra_cms

        is_direct_judge = (
            request.evaluation_mode == "direct_judge" or
            (request.target_response and len(request.target_response.strip()) > 0 and request.evaluation_mode != "live")
        )

        model_profile = model_registry.get_model(target_model_id) if target_model_id else None

        if not is_direct_judge:
            if not model_registry.is_valid_target_model(target_model_id):
                raise ValueError(
                    f"Selected model '{target_model_id}' is invalid or inactive. "
                    "You must select one of the 5 active target model profiles."
                )

        inference_params = request.inference_parameters or project.get("model_inference_parameters", {
            "temperature": 0.7,
            "top_p": 0.9,
            "max_tokens": 1024
        })

        config_snapshot = {
            "model_id": target_model_id or "external-inference-output",
            "model_name": model_profile.get("model_name") if model_profile else "External / Pre-computed Output",
            "provider": model_profile.get("provider", "external") if model_profile else "external",
            "evaluation_mode": "direct_judge" if is_direct_judge else "live",
            "evaluation_focus": eval_focus,
            "selected_metrics": selected_metrics,
            "custom_metrics_count": len(raw_custom_metrics),
            "inference_parameters": inference_params,
            "project_version": project.get("version", 1)
        }

        # Step 4 & 5: Determine Target Model response & metrics
        if is_direct_judge:
            logger.info("Executing Direct Judge evaluation on user-provided output (Target invocation skipped).")
            target_content = request.target_response or ""
            target_token_usage = TokenTracker.estimate_from_text(request.prompt, target_content)
            target_latency_ms = 0.0
            target_cost = 0.0  # User ran it externally, zero target inference cost billed in EvalHub
        else:
            logger.info("Step 4: Invoking single target model '%s' via NVIDIA Build...", target_model_id)
            target_resp = model_client.invoke_target_model(
                model_id=target_model_id,
                prompt=request.prompt,
                inference_params=inference_params
            )
            target_content = target_resp.content
            target_token_usage = TokenTracker.track(
                input_tokens=target_resp.input_tokens,
                output_tokens=target_resp.output_tokens,
                is_estimated=target_resp.is_estimated_tokens
            )
            target_latency_ms = target_resp.latency_ms
            target_cost = cost_calculator.calculate_cost(
                target_model_id,
                target_token_usage.input_tokens,
                target_token_usage.output_tokens
            )

        # Step 6 & 7 & 8: Send to Judge LLM, capture metrics, validate via Pydantic
        rubric_version = request.rubric_version or project.get("evaluation_rubric_version", "v1.0")
        logger.info("Step 6: Sending target response to fixed Judge LLM (Focus: %s, Rubric: %s)...", eval_focus, rubric_version)

        judge_result = judge_service.evaluate_response(
            prompt=request.prompt,
            target_response=target_content,
            expected_answer=request.expected_answer,
            rubric_version=rubric_version,
            evaluation_focus=eval_focus,
            custom_weights=custom_weights,
            selected_metrics=selected_metrics,
            custom_metrics=raw_custom_metrics,
        )

        judge_token_usage = TokenTracker.track(
            input_tokens=judge_result.input_tokens,
            output_tokens=judge_result.output_tokens,
            is_estimated=judge_result.is_estimated_tokens
        )
        judge_latency_ms = judge_result.latency_ms

        # Calculate Judge Cost & Total Cost
        judge_cost = cost_calculator.calculate_cost(
            judge_result.judge_model_id,
            judge_token_usage.input_tokens,
            judge_token_usage.output_tokens
        )
        total_cost = round(target_cost + judge_cost, 7)
        total_latency = round(target_latency_ms + judge_latency_ms, 2)

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        run_id = f"eval_run_{uuid.uuid4().hex[:12]}"
        result_id = f"eval_res_{uuid.uuid4().hex[:12]}"

        eval_result = EvaluationResult(
            result_id=result_id,
            run_id=run_id,
            project_id=request.project_id,
            selected_model_id=target_model_id or "external-output",
            provider=model_profile.get("provider", "nvidia") if model_profile else "external",
            evaluation_mode="direct_judge" if is_direct_judge else "live",
            evaluation_focus=eval_focus,
            selected_metrics=selected_metrics,
            custom_metrics=raw_custom_metrics,
            original_prompt=request.prompt,
            expected_answer=request.expected_answer,
            target_response=target_content,
            judge_model_id=judge_result.judge_model_id,
            judge_result=judge_result.output,
            target_token_usage=target_token_usage,
            judge_token_usage=judge_token_usage,
            target_latency_ms=target_latency_ms,
            judge_latency_ms=judge_latency_ms,
            total_latency_ms=total_latency,
            target_cost_usd=target_cost,
            judge_cost_usd=judge_cost,
            total_cost_usd=total_cost,
            rubric_version=rubric_version,
            model_configuration_snapshot=config_snapshot,
            execution_status="completed",
            test_case_id=request.test_case_id,
            dataset_id=request.dataset_id,
            created_at=now_str
        )

        run_record = EvaluationRun(
            run_id=run_id,
            project_id=request.project_id,
            run_type="single" if not request.dataset_id else "dataset_item",
            evaluation_mode="direct_judge" if is_direct_judge else "live",
            target_model_id=target_model_id or "external-output",
            status="completed",
            total_test_cases=1,
            completed_test_cases=1,
            average_score=judge_result.output.overall_score,
            total_tokens=target_token_usage.total_tokens + judge_token_usage.total_tokens,
            total_cost_usd=total_cost,
            total_latency_ms=total_latency,
            dataset_id=request.dataset_id,
            results=[eval_result],
            created_at=now_str,
            completed_at=now_str
        )

        try:
            db.evaluation_results.insert_one(eval_result.model_dump())
            db.evaluation_runs.insert_one(run_record.model_dump())
            db.projects.update_one({"project_id": request.project_id}, {"$inc": {"evaluation_count": 1}})
        except Exception as e:
            logger.error("Error persisting evaluation to MongoDB: %s", e)

        return eval_result


evaluation_engine = EvaluationEngine()
