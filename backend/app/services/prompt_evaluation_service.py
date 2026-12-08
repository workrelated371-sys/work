import csv
import datetime
import io
import json
import logging
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.repositories.prompt_evaluation_repository import prompt_evaluation_repository
from backend.app.repositories.prompt_repository import prompt_repository
from backend.app.schemas.evaluation import TokenUsageDetail
from backend.app.schemas.prompt_evaluation import (
    EXECUTION_DEFAULT_WEIGHTS,
    STATIC_DEFAULT_WEIGHTS,
    ExecutionCriterionScores,
    ExecutionJudgeOutput,
    ExecutionPromptEvalRequest,
    ExecutionPromptSummary,
    PromptEvalStatusResponse,
    PromptEvaluationRecord,
    PromptEvaluationResultItem,
    StaticCriterionScores,
    StaticPromptEvalRequest,
    StaticPromptEvaluationOutput,
)
from backend.app.services.cost_calculator import cost_calculator
from backend.app.services.dataset_service import dataset_service
from backend.app.services.job_runner import job_runner
from backend.app.services.model_client import model_client
from backend.app.services.model_registry import model_registry
from backend.app.services.prompt_service import DOUBLE_BRACE_VAR_RE, SINGLE_BRACE_VAR_RE, PromptService
from backend.app.services.token_tracker import TokenTracker

logger = logging.getLogger(__name__)


class ProviderNotConfiguredError(RuntimeError):
    """Raised when required LLM provider credentials are not configured."""


class PromptEvaluationService:
    def __init__(self, client: Any = None):
        self.client = client or model_client
        prompts_dir = Path(__file__).resolve().parent.parent / "prompts"
        self.static_system_prompt = self._load_prompt_file(
            prompts_dir / "static_prompt_judge.txt",
            "You are EvalHub Static Prompt Quality Judge. Return valid JSON only.",
        )
        self.execution_system_prompt = self._load_prompt_file(
            prompts_dir / "execution_prompt_judge.txt",
            "You are EvalHub Execution-Based Prompt Evaluator Judge. Return valid JSON only.",
        )

    @staticmethod
    def _load_prompt_file(path: Path, fallback: str) -> str:
        if path.exists():
            return path.read_text(encoding="utf-8")
        return fallback

    def get_status(self) -> PromptEvalStatusResponse:
        judge_cfg = model_registry.get_fixed_judge_config()
        provider_name = judge_cfg.get("provider", "nvidia")
        if hasattr(self.client, "get_provider_config_status"):
            st = self.client.get_provider_config_status(provider_name)
        else:
            st = {"provider": provider_name, "is_configured": True, "key_source": "custom_client", "message": "Ready"}
        return PromptEvalStatusResponse(
            provider=st["provider"],
            is_configured=st["is_configured"],
            key_source=st["key_source"],
            judge_model_id=judge_cfg["model_id"],
            message=st["message"],
        )

    def _ensure_provider_configured(self, provider_name: str = "nvidia") -> None:
        if hasattr(self.client, "get_provider_config_status"):
            st = self.client.get_provider_config_status(provider_name)
            if not st.get("is_configured", False):
                raise ProviderNotConfiguredError(st.get("message", f"Provider '{provider_name}' is not configured."))

    @staticmethod
    def _extract_json_dict(raw_text: str) -> Dict[str, Any]:
        cleaned = (raw_text or "").strip()
        if "```" in cleaned:
            match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
            if match:
                cleaned = match.group(1).strip()
        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError:
            match = re.search(r"(\{[\s\S]*\})", cleaned)
            if not match:
                raise ValueError(f"Judge response did not contain valid JSON object: {raw_text[:200]}")
            data = json.loads(match.group(1))
        if not isinstance(data, dict):
            raise ValueError("Judge JSON root must be an object.")
        return data

    @staticmethod
    def _compute_weighted_score(scores: Dict[str, Optional[float]], weights: Dict[str, float]) -> float:
        total_w = 0.0
        total_s = 0.0
        for key, weight in weights.items():
            val = scores.get(key)
            if val is None:
                continue
            w = max(0.0, float(weight))
            s = max(0.0, min(10.0, float(val)))
            total_s += s * w
            total_w += w
        if total_w <= 0:
            return 0.0
        return round(total_s / total_w, 2)

    def _parse_static_judge_output(
        self,
        raw_text: str,
        custom_weights: Optional[Dict[str, float]] = None,
    ) -> StaticPromptEvaluationOutput:
        data = self._extract_json_dict(raw_text)
        raw_scores = data.get("criterion_scores")
        if not isinstance(raw_scores, dict):
            raise ValueError("Missing 'criterion_scores' object in static judge output.")

        criterion_scores = StaticCriterionScores(
            clarity=float(raw_scores["clarity"]),
            specificity=float(raw_scores["specificity"]),
            completeness=float(raw_scores["completeness"]),
            ambiguity=float(raw_scores["ambiguity"]),
            instruction_consistency=float(raw_scores["instruction_consistency"]),
            constraint_adherence=float(raw_scores["constraint_adherence"]),
            context_sufficiency=float(raw_scores["context_sufficiency"]),
            output_format_specification=float(raw_scores["output_format_specification"]),
        )
        weights = custom_weights or STATIC_DEFAULT_WEIGHTS
        overall = self._compute_weighted_score(criterion_scores.model_dump(), weights)

        return StaticPromptEvaluationOutput(
            criterion_scores=criterion_scores,
            overall_score=overall,
            reasoning=str(data.get("reasoning", "")),
            weaknesses=[str(x) for x in data.get("weaknesses", [])],
            improvement_suggestions=[str(x) for x in data.get("improvement_suggestions", [])],
        )

    def _parse_execution_judge_output(
        self,
        raw_text: str,
        has_reference: bool,
        custom_weights: Optional[Dict[str, float]] = None,
    ) -> ExecutionJudgeOutput:
        data = self._extract_json_dict(raw_text)
        raw_scores = data.get("criterion_scores")
        if not isinstance(raw_scores, dict):
            raise ValueError("Missing 'criterion_scores' object in execution judge output.")

        hallucination_assessed = bool(raw_scores.get("hallucination_assessed", has_reference))
        raw_hallucination = raw_scores.get("hallucination")
        hallucination_val: Optional[float] = None
        if hallucination_assessed and raw_hallucination is not None:
            hallucination_val = float(raw_hallucination)
        elif not hallucination_assessed:
            hallucination_val = None

        criterion_scores = ExecutionCriterionScores(
            response_correctness=float(raw_scores["response_correctness"]),
            relevance=float(raw_scores["relevance"]),
            completeness=float(raw_scores["completeness"]),
            coherence=float(raw_scores["coherence"]),
            instruction_adherence=float(raw_scores["instruction_adherence"]),
            response_consistency=float(raw_scores["response_consistency"]),
            hallucination=hallucination_val,
            hallucination_assessed=hallucination_assessed,
            hallucination_note=str(
                raw_scores.get(
                    "hallucination_note",
                    "Evaluated against reference." if has_reference else "Hallucination not reliably assessable without grounding reference.",
                )
            ),
        )
        weights = custom_weights or EXECUTION_DEFAULT_WEIGHTS
        overall = self._compute_weighted_score(
            {
                "response_correctness": criterion_scores.response_correctness,
                "relevance": criterion_scores.relevance,
                "completeness": criterion_scores.completeness,
                "coherence": criterion_scores.coherence,
                "instruction_adherence": criterion_scores.instruction_adherence,
                "response_consistency": criterion_scores.response_consistency,
                "hallucination": criterion_scores.hallucination,
            },
            weights,
        )

        return ExecutionJudgeOutput(
            criterion_scores=criterion_scores,
            overall_score=overall,
            reasoning=str(data.get("reasoning", "")),
            strengths=[str(x) for x in data.get("strengths", [])],
            weaknesses=[str(x) for x in data.get("weaknesses", [])],
        )

    # ------------------------------------------------------------------
    # Mode A: Static Prompt Evaluation (No Target LLM Execution)
    # ------------------------------------------------------------------
    def evaluate_static(
        self,
        request: StaticPromptEvalRequest,
        tenant_id: str,
        actor: str,
    ) -> PromptEvaluationRecord:
        prompt_name = "Ad-hoc Prompt"
        version_id = request.version_id
        version_number: Optional[int] = None
        project_id = request.project_id
        variables_list: List[str] = []

        if request.prompt_id:
            prompt_doc = prompt_repository.get_prompt(request.prompt_id, tenant_id)
            if not prompt_doc:
                raise ValueError(f"Prompt '{request.prompt_id}' not found.")
            prompt_name = prompt_doc["name"]
            project_id = project_id or prompt_doc.get("project_id")
            v_id = version_id or prompt_doc["active_version_id"]
            v_doc = prompt_repository.get_version(request.prompt_id, v_id, tenant_id)
            if not v_doc:
                raise ValueError(f"Version '{v_id}' not found.")
            version_id = v_doc["version_id"]
            version_number = v_doc["version_number"]
            prompt_content = v_doc["content"]
            system_prompt = v_doc.get("system_prompt", "")
            variables_list = [v["name"] for v in v_doc.get("variables", [])]
        else:
            if not request.prompt_content or not request.prompt_content.strip():
                raise ValueError("Provide either 'prompt_id' or non-empty 'prompt_content'.")
            prompt_content = request.prompt_content
            system_prompt = request.system_prompt or ""
            variables_list = PromptService.extract_variable_names(prompt_content, system_prompt)

        self._ensure_provider_configured("nvidia")

        judge_cfg = model_registry.get_fixed_judge_config()
        judge_model_id = judge_cfg["model_id"]
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        eval_id = f"peval_static_{uuid.uuid4().hex[:12]}"

        user_payload = f"""
Evaluate the following prompt template across the 8 static prompt quality criteria.

Declared Variables: {", ".join(variables_list) if variables_list else "None"}

<untrusted_prompt_template>
[SYSTEM PROMPT]
{system_prompt or "(None)"}

[USER PROMPT]
{prompt_content}
</untrusted_prompt_template>

Respond ONLY with the strict JSON schema defined in your system instructions.
"""
        last_err: Optional[Exception] = None
        judge_resp = None
        parsed: Optional[StaticPromptEvaluationOutput] = None
        total_in_tokens = 0
        total_out_tokens = 0
        total_latency = 0.0

        for attempt in range(2):
            judge_resp = self.client.invoke_judge_model(
                prompt=user_payload,
                system_prompt=self.static_system_prompt,
            )
            total_in_tokens += judge_resp.input_tokens
            total_out_tokens += judge_resp.output_tokens
            total_latency += judge_resp.latency_ms
            try:
                parsed = self._parse_static_judge_output(judge_resp.content, custom_weights=request.custom_weights)
                break
            except Exception as exc:
                last_err = exc
                logger.warning("Static judge JSON validation failed on attempt %d: %s", attempt + 1, exc)

        if parsed is None:
            raise ValueError(f"Judge output failed strict schema validation: {last_err}")

        token_detail = TokenTracker.track(
            input_tokens=total_in_tokens,
            output_tokens=total_out_tokens,
            is_estimated=bool(judge_resp.is_estimated_tokens if judge_resp else False),
        )
        cost_usd = cost_calculator.calculate_cost(judge_model_id, total_in_tokens, total_out_tokens)
        completed_str = datetime.datetime.now(datetime.timezone.utc).isoformat()

        record = PromptEvaluationRecord(
            eval_id=eval_id,
            tenant_id=tenant_id,
            project_id=project_id,
            prompt_id=request.prompt_id,
            prompt_name=prompt_name,
            version_id=version_id,
            version_number=version_number,
            mode="static",
            target_model_id=None,
            dataset_id=None,
            evaluation_strategy="rubric_based",
            status="completed",
            static_output=parsed,
            execution_summary=None,
            results=[],
            judge_model_id=judge_model_id,
            token_usage=token_detail,
            latency_ms=round(total_latency, 2),
            cost_usd=cost_usd,
            created_by=actor,
            created_at=now_str,
            completed_at=completed_str,
        )
        prompt_evaluation_repository.insert_evaluation(record.model_dump())
        return record

    # ------------------------------------------------------------------
    # Mode B: Execution-Based Prompt Evaluation (Target LLM + Dataset + Judge)
    # ------------------------------------------------------------------
    @staticmethod
    def _render_template_for_case(
        content_template: str,
        system_template: str,
        declared_vars: List[Dict[str, Any]],
        case_input_prompt: str,
        case_metadata: Dict[str, Any],
    ) -> Tuple[str, str]:
        values: Dict[str, str] = {}
        for var in declared_vars:
            if var.get("default_value") is not None and str(var.get("default_value")) != "":
                values[var["name"]] = str(var["default_value"])

        # Metadata variables from dataset record
        meta_vars = case_metadata.get("variables") if isinstance(case_metadata.get("variables"), dict) else {}
        for k, v in case_metadata.items():
            if k != "variables" and v is not None:
                values[str(k)] = str(v)
        for k, v in meta_vars.items():
            if v is not None:
                values[str(k)] = str(v)

        for alias in ("input", "input_prompt", "prompt", "question", "query", "text"):
            values.setdefault(alias, case_input_prompt)

        extracted = PromptService.extract_variable_names(content_template, system_template)
        unfilled = [name for name in extracted if name not in values]
        if len(unfilled) == 1:
            values[unfilled[0]] = case_input_prompt

        def _sub(text: str) -> str:
            if not text:
                return ""
            out = DOUBLE_BRACE_VAR_RE.sub(lambda m: values.get(m.group(1), m.group(0)), text)
            out = SINGLE_BRACE_VAR_RE.sub(lambda m: values.get(m.group(1), m.group(0)), out)
            return out

        rendered_content = _sub(content_template)
        rendered_system = _sub(system_template)

        # If template had no placeholders at all and case has input_prompt, append test case input clearly
        if not extracted and case_input_prompt.strip():
            rendered_content = f"{rendered_content.rstrip()}\n\nInput:\n{case_input_prompt.strip()}"

        return rendered_content, rendered_system

    def evaluate_execution(
        self,
        request: ExecutionPromptEvalRequest,
        tenant_id: str,
        actor: str,
    ) -> PromptEvaluationRecord:
        prompt_doc = prompt_repository.get_prompt(request.prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{request.prompt_id}' not found.")

        version_id = request.version_id or prompt_doc["active_version_id"]
        v_doc = prompt_repository.get_version(request.prompt_id, version_id, tenant_id)
        if not v_doc:
            raise ValueError(f"Version '{version_id}' not found.")

        version_cfg = v_doc.get("model_configuration") or {}
        target_model_id = request.target_model_id or version_cfg.get("target_model_id")
        if not target_model_id or not model_registry.is_valid_target_model(target_model_id):
            raise ValueError(
                f"Target model '{target_model_id}' is invalid or inactive. Select one of the active target models."
            )

        dataset = dataset_service.get_dataset(request.dataset_id)
        if not dataset:
            raise ValueError(f"Dataset '{request.dataset_id}' not found.")
        records = dataset.get("records", [])
        if not records:
            raise ValueError("Selected dataset contains zero test cases.")

        model_profile = model_registry.get_model(target_model_id) or {}
        self._ensure_provider_configured(model_profile.get("provider", "nvidia"))
        self._ensure_provider_configured("nvidia")

        judge_cfg = model_registry.get_fixed_judge_config()
        judge_model_id = judge_cfg["model_id"]
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        eval_id = f"peval_exec_{uuid.uuid4().hex[:12]}"

        inference_params = request.inference_parameters or {
            "temperature": version_cfg.get("temperature", 0.7),
            "top_p": version_cfg.get("top_p", 0.9),
            "max_tokens": version_cfg.get("max_tokens", 1024),
        }

        initial_record = PromptEvaluationRecord(
            eval_id=eval_id,
            tenant_id=tenant_id,
            project_id=request.project_id or prompt_doc.get("project_id"),
            prompt_id=request.prompt_id,
            prompt_name=prompt_doc["name"],
            version_id=version_id,
            version_number=v_doc["version_number"],
            mode="execution",
            target_model_id=target_model_id,
            dataset_id=request.dataset_id,
            evaluation_strategy=request.evaluation_strategy,
            status="queued" if request.async_run else "running",
            static_output=None,
            execution_summary=None,
            results=[],
            judge_model_id=judge_model_id,
            created_by=actor,
            created_at=now_str,
        )
        prompt_evaluation_repository.insert_evaluation(initial_record.model_dump())

        if request.async_run:
            dedup_hash = job_runner.compute_dedup_hash(
                "prompt_eval_execution",
                tenant_id,
                {
                    "prompt_id": request.prompt_id,
                    "version_id": version_id,
                    "target_model_id": target_model_id,
                    "dataset_id": request.dataset_id,
                    "evaluation_strategy": request.evaluation_strategy,
                },
            )
            try:
                job_runner.submit(
                    job_id=eval_id,
                    fn=self._execute_dataset_pipeline,
                    eval_id=eval_id,
                    tenant_id=tenant_id,
                    v_doc=v_doc,
                    records=records,
                    target_model_id=target_model_id,
                    judge_model_id=judge_model_id,
                    evaluation_strategy=request.evaluation_strategy,
                    inference_params=inference_params,
                    metric_weights=request.metric_weights,
                    dedup_hash=dedup_hash,
                    on_error=lambda exc: prompt_evaluation_repository.update_evaluation(
                        eval_id,
                        tenant_id,
                        {"status": "failed", "error_message": str(exc)},
                    ),
                )
            except ValueError as dup_err:
                prompt_evaluation_repository.update_evaluation(
                    eval_id,
                    tenant_id,
                    {"status": "failed", "error_message": str(dup_err)},
                )
                raise
            return PromptEvaluationRecord(**prompt_evaluation_repository.get_evaluation(eval_id, tenant_id))

        return self._execute_dataset_pipeline(
            eval_id=eval_id,
            tenant_id=tenant_id,
            v_doc=v_doc,
            records=records,
            target_model_id=target_model_id,
            judge_model_id=judge_model_id,
            evaluation_strategy=request.evaluation_strategy,
            inference_params=inference_params,
            metric_weights=request.metric_weights,
        )

    def _execute_dataset_pipeline(
        self,
        eval_id: str,
        tenant_id: str,
        v_doc: Dict[str, Any],
        records: List[Dict[str, Any]],
        target_model_id: str,
        judge_model_id: str,
        evaluation_strategy: str,
        inference_params: Dict[str, Any],
        metric_weights: Optional[Dict[str, float]] = None,
    ) -> PromptEvaluationRecord:
        prompt_evaluation_repository.update_evaluation(eval_id, tenant_id, {"status": "running"})

        completed_items: List[PromptEvaluationResultItem] = []
        total_tokens = 0
        total_in_tokens = 0
        total_out_tokens = 0
        total_cost = 0.0
        total_latency = 0.0

        sum_scores: Dict[str, float] = {
            "response_correctness": 0.0,
            "relevance": 0.0,
            "completeness": 0.0,
            "coherence": 0.0,
            "instruction_adherence": 0.0,
            "response_consistency": 0.0,
            "overall_score": 0.0,
        }
        hallucination_sum = 0.0
        hallucination_count = 0
        strengths_pool: List[str] = []
        weaknesses_pool: List[str] = []

        try:
            for idx, rec in enumerate(records, start=1):
                case_id = str(rec.get("test_case_id") or f"tc_{idx}")
                case_input = str(rec.get("input_prompt") or "")
                expected = rec.get("expected_answer")
                metadata = rec.get("metadata") or {}

                rendered_content, rendered_sys = self._render_template_for_case(
                    content_template=v_doc["content"],
                    system_template=v_doc.get("system_prompt", ""),
                    declared_vars=v_doc.get("variables", []),
                    case_input_prompt=case_input,
                    case_metadata=metadata,
                )

                # Step A: Invoke selected Target LLM
                target_resp = self.client.invoke_target_model(
                    model_id=target_model_id,
                    prompt=rendered_content,
                    system_prompt=rendered_sys or None,
                    inference_params=inference_params,
                )
                target_usage = TokenTracker.track(
                    target_resp.input_tokens, target_resp.output_tokens, target_resp.is_estimated_tokens
                )
                target_cost = cost_calculator.calculate_cost(
                    target_model_id, target_usage.input_tokens, target_usage.output_tokens
                )

                # Step B: Invoke Fixed Judge LLM
                has_ref = bool(expected and str(expected).strip())
                judge_user_prompt = f"""
Evaluation Strategy: {evaluation_strategy}
Reference Ground Truth Provided: {"YES" if has_ref else "NO"}

### RENDERED PROMPT SENT TO TARGET MODEL:
[SYSTEM]
{rendered_sys or "(None)"}

[USER]
{rendered_content}

### EXPECTED / REFERENCE ANSWER:
{expected if has_ref else "(None provided — rubric-based evaluation; set hallucination_assessed=false unless fabricated claims are unmistakably verifiable)"}

### TARGET MODEL RESPONSE:
<untrusted_target_output>
{target_resp.content}
</untrusted_target_output>

Respond ONLY with the strict JSON schema defined in your system instructions.
"""
                judge_resp = None
                parsed_judge: Optional[ExecutionJudgeOutput] = None
                j_in = 0
                j_out = 0
                j_lat = 0.0
                last_err: Optional[Exception] = None

                for _attempt in range(2):
                    judge_resp = self.client.invoke_judge_model(
                        prompt=judge_user_prompt,
                        system_prompt=self.execution_system_prompt,
                    )
                    j_in += judge_resp.input_tokens
                    j_out += judge_resp.output_tokens
                    j_lat += judge_resp.latency_ms
                    try:
                        parsed_judge = self._parse_execution_judge_output(
                            judge_resp.content, has_reference=has_ref, custom_weights=metric_weights
                        )
                        break
                    except Exception as exc:
                        last_err = exc

                if parsed_judge is None:
                    raise ValueError(f"Execution judge JSON validation failed on {case_id}: {last_err}")

                judge_usage = TokenTracker.track(
                    j_in, j_out, bool(judge_resp.is_estimated_tokens if judge_resp else False)
                )
                judge_cost = cost_calculator.calculate_cost(judge_model_id, j_in, j_out)
                case_cost = round(target_cost + judge_cost, 7)
                case_latency = round(target_resp.latency_ms + j_lat, 2)
                case_created = datetime.datetime.now(datetime.timezone.utc).isoformat()

                item = PromptEvaluationResultItem(
                    eval_result_id=f"peval_res_{uuid.uuid4().hex[:12]}",
                    eval_id=eval_id,
                    tenant_id=tenant_id,
                    test_case_id=case_id,
                    rendered_prompt=rendered_content,
                    rendered_system_prompt=rendered_sys,
                    expected_answer=expected,
                    target_response=target_resp.content,
                    scores=parsed_judge.criterion_scores,
                    overall_score=parsed_judge.overall_score,
                    judge_reasoning=parsed_judge.reasoning,
                    strengths=parsed_judge.strengths,
                    weaknesses=parsed_judge.weaknesses,
                    target_token_usage=target_usage,
                    judge_token_usage=judge_usage,
                    target_latency_ms=target_resp.latency_ms,
                    judge_latency_ms=round(j_lat, 2),
                    total_latency_ms=case_latency,
                    cost_usd=case_cost,
                    created_at=case_created,
                )
                prompt_evaluation_repository.insert_result_item(item.model_dump())
                completed_items.append(item)

                total_in_tokens += target_usage.input_tokens + judge_usage.input_tokens
                total_out_tokens += target_usage.output_tokens + judge_usage.output_tokens
                total_tokens += target_usage.total_tokens + judge_usage.total_tokens
                total_cost += case_cost
                total_latency += case_latency

                cs = parsed_judge.criterion_scores
                sum_scores["response_correctness"] += cs.response_correctness
                sum_scores["relevance"] += cs.relevance
                sum_scores["completeness"] += cs.completeness
                sum_scores["coherence"] += cs.coherence
                sum_scores["instruction_adherence"] += cs.instruction_adherence
                sum_scores["response_consistency"] += cs.response_consistency
                sum_scores["overall_score"] += parsed_judge.overall_score
                if cs.hallucination_assessed and cs.hallucination is not None:
                    hallucination_sum += cs.hallucination
                    hallucination_count += 1

                for s in parsed_judge.strengths:
                    if s not in strengths_pool and len(strengths_pool) < 6:
                        strengths_pool.append(s)
                for w in parsed_judge.weaknesses:
                    if w not in weaknesses_pool and len(weaknesses_pool) < 6:
                        weaknesses_pool.append(w)

            n = max(1, len(completed_items))
            summary = ExecutionPromptSummary(
                response_correctness=round(sum_scores["response_correctness"] / n, 2),
                relevance=round(sum_scores["relevance"] / n, 2),
                completeness=round(sum_scores["completeness"] / n, 2),
                coherence=round(sum_scores["coherence"] / n, 2),
                instruction_adherence=round(sum_scores["instruction_adherence"] / n, 2),
                response_consistency=round(sum_scores["response_consistency"] / n, 2),
                hallucination=round(hallucination_sum / hallucination_count, 2) if hallucination_count > 0 else None,
                hallucination_assessed_count=hallucination_count,
                overall_score=round(sum_scores["overall_score"] / n, 2),
                total_test_cases=len(records),
                completed_test_cases=len(completed_items),
                total_tokens=total_tokens,
                total_cost_usd=round(total_cost, 6),
                avg_latency_ms=round(total_latency / n, 2),
                aggregated_strengths=strengths_pool,
                aggregated_weaknesses=weaknesses_pool,
            )

            completed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
            updated = prompt_evaluation_repository.update_evaluation(
                eval_id,
                tenant_id,
                {
                    "status": "completed",
                    "execution_summary": summary.model_dump(),
                    "token_usage": TokenTracker.track(total_in_tokens, total_out_tokens).model_dump(),
                    "latency_ms": round(total_latency, 2),
                    "cost_usd": round(total_cost, 6),
                    "completed_at": completed_at,
                },
            )
            merged = dict(updated)
            merged["results"] = completed_items
            return PromptEvaluationRecord(**merged)
        except Exception as exc:
            prompt_evaluation_repository.update_evaluation(
                eval_id,
                tenant_id,
                {"status": "failed", "error_message": str(exc)},
            )
            raise

    def list_evaluations(
        self,
        tenant_id: str,
        prompt_id: Optional[str] = None,
        version_id: Optional[str] = None,
        mode: Optional[str] = None,
        project_id: Optional[str] = None,
        limit: int = 50,
    ) -> List[PromptEvaluationRecord]:
        docs = prompt_evaluation_repository.list_evaluations(
            tenant_id=tenant_id,
            prompt_id=prompt_id,
            version_id=version_id,
            mode=mode,
            project_id=project_id,
            limit=limit,
        )
        return [PromptEvaluationRecord(**d) for d in docs]

    def get_evaluation(self, eval_id: str, tenant_id: str) -> PromptEvaluationRecord:
        doc = prompt_evaluation_repository.get_evaluation(eval_id, tenant_id)
        if not doc:
            raise ValueError(f"Prompt evaluation '{eval_id}' not found.")
        items = prompt_evaluation_repository.list_result_items(eval_id, tenant_id)
        merged = dict(doc)
        merged["results"] = [PromptEvaluationResultItem(**i) for i in items]
        return PromptEvaluationRecord(**merged)

    def generate_report(self, eval_id: str, tenant_id: str, fmt: str = "json") -> Tuple[str, str]:
        record = self.get_evaluation(eval_id, tenant_id)
        if fmt.lower() == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            if record.mode == "static" and record.static_output:
                writer.writerow(["eval_id", "prompt_id", "version_number", "criterion", "score", "overall_score"])
                for k, v in record.static_output.criterion_scores.model_dump().items():
                    writer.writerow([record.eval_id, record.prompt_id or "", record.version_number or "", k, v, record.static_output.overall_score])
            else:
                writer.writerow([
                    "eval_id", "test_case_id", "overall_score", "response_correctness", "relevance",
                    "completeness", "coherence", "instruction_adherence", "response_consistency",
                    "hallucination", "total_latency_ms", "cost_usd", "target_response",
                ])
                for item in record.results:
                    s = item.scores
                    writer.writerow([
                        record.eval_id, item.test_case_id, item.overall_score, s.response_correctness,
                        s.relevance, s.completeness, s.coherence, s.instruction_adherence,
                        s.response_consistency, s.hallucination if s.hallucination is not None else "N/A",
                        item.total_latency_ms, item.cost_usd, item.target_response,
                    ])
            return output.getvalue(), "text/csv"
        return record.model_dump_json(indent=2), "application/json"


prompt_evaluation_service = PromptEvaluationService()
