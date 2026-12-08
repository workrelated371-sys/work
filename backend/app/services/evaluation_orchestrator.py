import datetime
import uuid
from typing import Any, Dict, List, Optional

from backend.app.core.database import get_db
from backend.app.schemas.evaluation import EvaluationRequest
from backend.app.schemas.guardrail import GuardrailRunRequest
from backend.app.schemas.optimization import OptimizationJobCreate
from backend.app.schemas.orchestrator import (
    ALLOWED_ORCHESTRATOR_MODULES,
    OrchestratorExecuteRequest,
    OrchestratorExecutionRecord,
)
from backend.app.schemas.prompt_evaluation import ExecutionPromptEvalRequest, StaticPromptEvalRequest
from backend.app.services.dataset_service import dataset_service
from backend.app.services.evaluation_engine import evaluation_engine
from backend.app.services.guardrails_service import GuardrailsService, guardrails_service
from backend.app.services.prompt_evaluation_service import PromptEvaluationService, prompt_evaluation_service
from backend.app.services.prompt_optimization_service import PromptOptimizationService, prompt_optimization_service
from backend.app.services.prompt_service import prompt_service


class EvaluationOrchestrator:
    """
    Unified module orchestrator executing ONLY the modules selected by the customer
    and recording end-to-end execution history without unnecessary LLM invocations.
    """

    def __init__(
        self,
        guardrails_svc: Optional[GuardrailsService] = None,
        prompt_eval_svc: Optional[PromptEvaluationService] = None,
        prompt_opt_svc: Optional[PromptOptimizationService] = None,
    ):
        self.guardrails_svc = guardrails_svc or guardrails_service
        self.prompt_eval_svc = prompt_eval_svc or prompt_evaluation_service
        self.prompt_opt_svc = prompt_opt_svc or prompt_optimization_service

    def execute(
        self,
        request: OrchestratorExecuteRequest,
        tenant_id: str,
        actor: str,
    ) -> OrchestratorExecutionRecord:
        selected = [m.strip() for m in request.selected_modules if m.strip()]
        invalid = [m for m in selected if m not in ALLOWED_ORCHESTRATOR_MODULES]
        if invalid:
            raise ValueError(f"Unsupported module(s): {', '.join(invalid)}")

        db = get_db()
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        execution_id = f"orch_{uuid.uuid4().hex[:12]}"

        module_statuses: Dict[str, str] = {}
        module_run_refs: Dict[str, Any] = {}
        module_outputs: Dict[str, Any] = {}
        total_tokens = 0
        total_latency_ms = 0.0
        total_cost_usd = 0.0

        try:
            # 1. Prompt Management (read/resolve version without invoking LLMs)
            if "prompt_management" in selected:
                if not request.prompt_id:
                    raise ValueError("'prompt_id' is required when 'prompt_management' module is selected.")
                p = prompt_service.get_prompt(request.prompt_id, tenant_id)
                v_id = request.version_id or p.active_version_id
                v = prompt_service.get_version(p.prompt_id, v_id, tenant_id)
                module_statuses["prompt_management"] = "completed"
                module_run_refs["prompt_management"] = {"prompt_id": p.prompt_id, "version_id": v.version_id}
                module_outputs["prompt_management"] = {
                    "name": p.name,
                    "version_number": v.version_number,
                    "variables": [vr.name for vr in v.variables],
                }

            # 2. Guardrails Testing (0 Target/Judge LLM calls)
            if "guardrails" in selected:
                if not request.guardrail_config_id:
                    raise ValueError("'guardrail_config_id' is required when 'guardrails' module is selected.")
                gr_run = self.guardrails_svc.run_guardrail_tests(
                    GuardrailRunRequest(
                        config_id=request.guardrail_config_id,
                        project_id=request.project_id,
                        direction=request.guardrail_direction,
                        use_predefined=request.guardrail_use_predefined,
                        dataset_id=request.dataset_id if not request.guardrail_use_predefined else None,
                    ),
                    tenant_id=tenant_id,
                    actor=actor,
                )
                module_statuses["guardrails"] = gr_run.status
                module_run_refs["guardrails"] = gr_run.run_id
                module_outputs["guardrails"] = gr_run.metrics.model_dump()
                total_latency_ms += gr_run.metrics.avg_latency_ms * max(1, gr_run.metrics.total_cases)

            # 3. Static Prompt Evaluation (Judge LLM only, 0 Target LLM calls)
            if "static_prompt_eval" in selected:
                static_rec = self.prompt_eval_svc.evaluate_static(
                    StaticPromptEvalRequest(
                        prompt_id=request.prompt_id,
                        version_id=request.version_id,
                        prompt_content=request.prompt_content,
                        project_id=request.project_id,
                    ),
                    tenant_id=tenant_id,
                    actor=actor,
                )
                module_statuses["static_prompt_eval"] = static_rec.status
                module_run_refs["static_prompt_eval"] = static_rec.eval_id
                module_outputs["static_prompt_eval"] = (
                    static_rec.static_output.model_dump() if static_rec.static_output else {}
                )
                if static_rec.token_usage:
                    total_tokens += static_rec.token_usage.total_tokens
                total_latency_ms += static_rec.latency_ms
                total_cost_usd += static_rec.cost_usd

            # 4. Execution-Based Prompt Evaluation
            if "execution_prompt_eval" in selected:
                if not request.prompt_id or not request.dataset_id:
                    raise ValueError("'prompt_id' and 'dataset_id' are required for 'execution_prompt_eval'.")
                exec_rec = self.prompt_eval_svc.evaluate_execution(
                    ExecutionPromptEvalRequest(
                        prompt_id=request.prompt_id,
                        version_id=request.version_id,
                        target_model_id=request.target_model_id,
                        dataset_id=request.dataset_id,
                        evaluation_strategy=request.evaluation_strategy,
                        project_id=request.project_id,
                        async_run=False,
                    ),
                    tenant_id=tenant_id,
                    actor=actor,
                )
                module_statuses["execution_prompt_eval"] = exec_rec.status
                module_run_refs["execution_prompt_eval"] = exec_rec.eval_id
                module_outputs["execution_prompt_eval"] = (
                    exec_rec.execution_summary.model_dump() if exec_rec.execution_summary else {}
                )
                if exec_rec.token_usage:
                    total_tokens += exec_rec.token_usage.total_tokens
                total_latency_ms += exec_rec.latency_ms
                total_cost_usd += exec_rec.cost_usd

            # 5. Prompt Optimization
            if "prompt_optimization" in selected:
                if not request.prompt_id or not request.dataset_id:
                    raise ValueError("'prompt_id' and 'dataset_id' are required for 'prompt_optimization'.")
                opt_job = self.prompt_opt_svc.create_optimization_job(
                    OptimizationJobCreate(
                        prompt_id=request.prompt_id,
                        version_id=request.version_id,
                        target_model_id=request.target_model_id,
                        dataset_id=request.dataset_id,
                        objective=request.optimization_objective,
                        candidate_count=request.optimization_candidate_count,
                        evaluation_strategy=request.evaluation_strategy,
                        project_id=request.project_id,
                        async_run=False,
                    ),
                    tenant_id=tenant_id,
                    actor=actor,
                )
                module_statuses["prompt_optimization"] = opt_job.status
                module_run_refs["prompt_optimization"] = opt_job.job_id
                module_outputs["prompt_optimization"] = {
                    "recommended_candidate_id": opt_job.recommended_candidate_id,
                    "candidate_count": len(opt_job.candidates),
                }
                total_cost_usd += opt_job.total_cost_usd

            # 6. Full LLM Evaluation
            if "full_llm_eval" in selected:
                if not request.project_id:
                    raise ValueError("'project_id' is required when 'full_llm_eval' module is selected.")
                if request.dataset_id and not request.single_prompt:
                    batch_run = dataset_service.execute_dataset_run(
                        project_id=request.project_id,
                        dataset_id=request.dataset_id,
                        target_model_id=request.target_model_id,
                    )
                    module_statuses["full_llm_eval"] = batch_run.status
                    module_run_refs["full_llm_eval"] = batch_run.run_id
                    module_outputs["full_llm_eval"] = {
                        "average_score": batch_run.average_score,
                        "completed_test_cases": batch_run.completed_test_cases,
                    }
                    total_tokens += batch_run.total_tokens
                    total_latency_ms += batch_run.total_latency_ms
                    total_cost_usd += batch_run.total_cost_usd
                elif request.single_prompt:
                    res = evaluation_engine.run_single_evaluation(
                        EvaluationRequest(
                            project_id=request.project_id,
                            target_model_id=request.target_model_id,
                            prompt=request.single_prompt,
                            expected_answer=request.expected_answer,
                        )
                    )
                    module_statuses["full_llm_eval"] = res.execution_status
                    module_run_refs["full_llm_eval"] = res.result_id
                    module_outputs["full_llm_eval"] = {
                        "overall_score": res.judge_result.overall_score,
                    }
                    total_tokens += res.target_token_usage.total_tokens + res.judge_token_usage.total_tokens
                    total_latency_ms += res.total_latency_ms
                    total_cost_usd += res.total_cost_usd
                else:
                    raise ValueError("Provide either 'single_prompt' or 'dataset_id' for 'full_llm_eval'.")

            record = OrchestratorExecutionRecord(
                execution_id=execution_id,
                tenant_id=tenant_id,
                project_id=request.project_id,
                modules_selected=selected,
                module_statuses=module_statuses,
                module_run_refs=module_run_refs,
                module_outputs=module_outputs,
                total_tokens=total_tokens,
                total_latency_ms=round(total_latency_ms, 2),
                total_cost_usd=round(total_cost_usd, 6),
                status="completed",
                created_by=actor,
                created_at=now_str,
                completed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            )
            db.module_execution_history.insert_one(record.model_dump())
            return record
        except Exception as exc:
            failed_rec = OrchestratorExecutionRecord(
                execution_id=execution_id,
                tenant_id=tenant_id,
                project_id=request.project_id,
                modules_selected=selected,
                module_statuses=module_statuses,
                module_run_refs=module_run_refs,
                module_outputs=module_outputs,
                total_tokens=total_tokens,
                total_latency_ms=round(total_latency_ms, 2),
                total_cost_usd=round(total_cost_usd, 6),
                status="failed",
                error_message=str(exc),
                created_by=actor,
                created_at=now_str,
                completed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            )
            db.module_execution_history.insert_one(failed_rec.model_dump())
            raise

    def list_history(self, tenant_id: str, limit: int = 50) -> List[OrchestratorExecutionRecord]:
        db = get_db()
        docs = list(
            db.module_execution_history.find({"tenant_id": tenant_id}, {"_id": 0})
            .sort("created_at", -1)
            .limit(limit)
        )
        return [OrchestratorExecutionRecord(**d) for d in docs]


evaluation_orchestrator = EvaluationOrchestrator()
