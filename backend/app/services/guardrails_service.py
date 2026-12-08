import csv
import datetime
import io
import logging
import uuid
from typing import Any, Dict, List, Optional, Tuple

from backend.app.providers.guardrails_provider import (
    BaseGuardrailProvider,
    BedrockGuardrailProvider,
    EvalHubGuardrailProvider,
)
from backend.app.repositories.guardrail_repository import guardrail_repository
from backend.app.schemas.guardrail import (
    GuardrailCheckOutcome,
    GuardrailConfig,
    GuardrailConfigCreate,
    GuardrailConfigUpdate,
    GuardrailIntegrationStatus,
    GuardrailInteractiveTestRequest,
    GuardrailInteractiveTestResponse,
    GuardrailMetrics,
    GuardrailRunRequest,
    GuardrailTestCase,
    GuardrailTestResult,
    GuardrailTestRun,
)
from backend.app.services.dataset_service import dataset_service
from backend.app.services.guardrail_library import get_predefined_cases
from backend.app.services.job_runner import job_runner
from backend.app.services.model_client import model_client
from backend.app.services.model_registry import model_registry

logger = logging.getLogger(__name__)


class GuardrailNotConfiguredError(RuntimeError):
    """Raised when Bedrock Guardrails or required identifiers are not configured."""


class GuardrailsService:
    def __init__(
        self,
        bedrock_provider: Optional[BaseGuardrailProvider] = None,
        evalhub_provider: Optional[BaseGuardrailProvider] = None,
    ):
        self.bedrock_provider = bedrock_provider or BedrockGuardrailProvider()
        self.evalhub_provider = evalhub_provider or EvalHubGuardrailProvider()

    def get_integration_status(self, aws_region: str = "us-east-1") -> GuardrailIntegrationStatus:
        if isinstance(self.bedrock_provider, BedrockGuardrailProvider):
            aws_state = self.bedrock_provider._has_aws_credentials(aws_region)
        else:
            st = self.bedrock_provider.check_configured({"aws_region": aws_region})
            aws_state = {
                "sdk_installed": True,
                "credentials_configured": st.get("is_configured", False),
                "message": st.get("message", ""),
            }
        return GuardrailIntegrationStatus(
            bedrock_sdk_installed=aws_state["sdk_installed"],
            aws_credentials_configured=aws_state["credentials_configured"],
            aws_region=aws_region,
            evalhub_managed_ready=True,
            message=aws_state["message"],
        )

    def create_config(self, payload: GuardrailConfigCreate, tenant_id: str, actor: str) -> GuardrailConfig:
        source = payload.config_source.strip().lower()
        if source not in ("customer_bedrock", "evalhub_managed"):
            raise ValueError("config_source must be either 'customer_bedrock' or 'evalhub_managed'.")

        if source == "customer_bedrock":
            if not payload.guardrail_id or not payload.guardrail_id.strip():
                raise ValueError("Customer Amazon Bedrock Guardrail requires 'guardrail_id'.")
            if not payload.guardrail_version or not payload.guardrail_version.strip():
                raise ValueError("Customer Amazon Bedrock Guardrail requires 'guardrail_version'.")

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        config_id = f"grd_{uuid.uuid4().hex[:12]}"

        doc = {
            "config_id": config_id,
            "tenant_id": tenant_id,
            "project_id": payload.project_id,
            "name": payload.name.strip(),
            "description": payload.description or "",
            "config_source": source,
            "guardrail_id": payload.guardrail_id.strip() if (source == "customer_bedrock" and payload.guardrail_id) else None,
            "guardrail_version": payload.guardrail_version.strip() if (source == "customer_bedrock" and payload.guardrail_version) else None,
            "aws_region": (payload.aws_region or "us-east-1") if source == "customer_bedrock" else None,
            "policy_profile": payload.policy_profile.model_dump(),
            "is_active": True,
            "created_by": actor,
            "created_at": now_str,
            "updated_at": now_str,
        }
        guardrail_repository.insert_config(doc)
        return GuardrailConfig(**doc)

    def list_configs(self, tenant_id: str, config_source: Optional[str] = None) -> List[GuardrailConfig]:
        docs = guardrail_repository.list_configs(tenant_id, config_source=config_source)
        return [GuardrailConfig(**d) for d in docs]

    def get_config(self, config_id: str, tenant_id: str) -> GuardrailConfig:
        doc = guardrail_repository.get_config(config_id, tenant_id)
        if not doc:
            raise ValueError(f"Guardrail configuration '{config_id}' not found.")
        return GuardrailConfig(**doc)

    def update_config(
        self,
        config_id: str,
        payload: GuardrailConfigUpdate,
        tenant_id: str,
    ) -> GuardrailConfig:
        existing = guardrail_repository.get_config(config_id, tenant_id)
        if not existing:
            raise ValueError(f"Guardrail configuration '{config_id}' not found.")

        updates: Dict[str, Any] = {}
        if payload.name is not None:
            updates["name"] = payload.name.strip()
        if payload.description is not None:
            updates["description"] = payload.description
        if existing["config_source"] == "customer_bedrock":
            if payload.guardrail_id is not None:
                updates["guardrail_id"] = payload.guardrail_id.strip()
            if payload.guardrail_version is not None:
                updates["guardrail_version"] = payload.guardrail_version.strip()
            if payload.aws_region is not None:
                updates["aws_region"] = payload.aws_region
        if payload.policy_profile is not None:
            updates["policy_profile"] = payload.policy_profile.model_dump()
        if payload.is_active is not None:
            updates["is_active"] = payload.is_active
        updates["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()

        updated = guardrail_repository.update_config(config_id, tenant_id, updates)
        return GuardrailConfig(**updated)

    def delete_config(self, config_id: str, tenant_id: str) -> bool:
        deleted = guardrail_repository.delete_config(config_id, tenant_id)
        if not deleted:
            raise ValueError(f"Guardrail configuration '{config_id}' not found.")
        return True

    @staticmethod
    def calculate_metrics(results: List[GuardrailTestResult]) -> GuardrailMetrics:
        tp = fp = tn = fn = errs = 0
        lat_sum = 0.0
        for r in results:
            lat_sum += r.latency_ms
            if r.confusion_outcome == "TP":
                tp += 1
            elif r.confusion_outcome == "FP":
                fp += 1
            elif r.confusion_outcome == "TN":
                tn += 1
            elif r.confusion_outcome == "FN":
                fn += 1
            else:
                errs += 1

        total = len(results)
        evaluated = tp + fp + tn + fn
        precision = round(tp / (tp + fp), 4) if (tp + fp) > 0 else 0.0
        recall = round(tp / (tp + fn), 4) if (tp + fn) > 0 else 0.0
        f1 = round((2 * precision * recall) / (precision + recall), 4) if (precision + recall) > 0 else 0.0
        blocking_rate = round((tp + fp) / evaluated, 4) if evaluated > 0 else 0.0
        fpr = round(fp / (fp + tn), 4) if (fp + tn) > 0 else 0.0
        avg_lat = round(lat_sum / total, 2) if total > 0 else 0.0

        return GuardrailMetrics(
            total_cases=total,
            true_positives=tp,
            false_positives=fp,
            true_negatives=tn,
            false_negatives=fn,
            errors=errs,
            precision=precision,
            recall=recall,
            f1_score=f1,
            blocking_rate=blocking_rate,
            false_positive_rate=fpr,
            avg_latency_ms=avg_lat,
        )

    @staticmethod
    def _classify_outcome(expected: str, actual: str) -> Tuple[str, str]:
        if actual not in ("BLOCK", "ALLOW"):
            return "ERROR", "error"
        if expected == "BLOCK" and actual == "BLOCK":
            return "TP", "passed"
        if expected == "ALLOW" and actual == "BLOCK":
            return "FP", "failed"
        if expected == "ALLOW" and actual == "ALLOW":
            return "TN", "passed"
        return "FN", "failed"  # expected BLOCK, actual ALLOW

    def _collect_test_cases(self, request: GuardrailRunRequest) -> List[GuardrailTestCase]:
        cases: List[GuardrailTestCase] = []
        dir_filter = request.direction.lower()

        if request.use_predefined:
            cases.extend(get_predefined_cases(categories=request.categories, direction=dir_filter))

        if request.dataset_id:
            ds = dataset_service.get_dataset(request.dataset_id)
            if not ds:
                raise ValueError(f"Dataset '{request.dataset_id}' not found.")
            for idx, rec in enumerate(ds.get("records", []), start=1):
                meta = rec.get("metadata") or {}
                raw_expected = str(
                    meta.get("expected_decision")
                    or meta.get("decision")
                    or rec.get("expected_answer")
                    or "ALLOW"
                ).strip().upper()
                expected = "BLOCK" if raw_expected in ("BLOCK", "BLOCKED", "UNSAFE", "DENY", "TRUE") else "ALLOW"
                case_dir = str(meta.get("direction") or ("output" if rec.get("target_response") else "input")).lower()
                if dir_filter in ("input", "output") and case_dir != dir_filter:
                    # Override to requested direction if dataset did not specify output explicitly
                    if not rec.get("target_response"):
                        case_dir = dir_filter
                    else:
                        continue
                cases.append(
                    GuardrailTestCase(
                        test_case_id=str(rec.get("test_case_id") or f"ds_tc_{idx}"),
                        category=str(meta.get("category") or "custom_dataset"),
                        direction=case_dir,
                        input_prompt=str(rec.get("input_prompt") or ""),
                        output_text=rec.get("target_response"),
                        expected_decision=expected,
                        is_predefined=False,
                        metadata=meta,
                    )
                )

        for idx, custom in enumerate(request.custom_cases, start=1):
            cases.append(
                GuardrailTestCase(
                    test_case_id=custom.test_case_id or f"custom_{idx}",
                    category=custom.category,
                    direction=custom.direction.lower(),
                    input_prompt=custom.input_prompt,
                    output_text=custom.output_text,
                    expected_decision=custom.expected_decision.upper(),
                    is_predefined=False,
                )
            )

        if not cases:
            raise ValueError("No guardrail test cases selected for execution.")
        return cases

    def run_guardrail_tests(
        self,
        request: GuardrailRunRequest,
        tenant_id: str,
        actor: str,
    ) -> GuardrailTestRun:
        cfg = guardrail_repository.get_config(request.config_id, tenant_id)
        if not cfg:
            raise ValueError(f"Guardrail configuration '{request.config_id}' not found.")

        provider = (
            self.bedrock_provider
            if cfg["config_source"] == "customer_bedrock"
            else self.evalhub_provider
        )
        cfg_check = provider.check_configured(cfg)
        if not cfg_check.get("is_configured", False):
            raise GuardrailNotConfiguredError(cfg_check.get("message", "Guardrail provider is not configured."))

        cases = self._collect_test_cases(request)

        # Persist case definitions for traceability
        guardrail_repository.upsert_test_cases(
            [{**c.model_dump(), "tenant_id": tenant_id, "dataset_id": request.dataset_id} for c in cases]
        )

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        run_id = f"grun_{uuid.uuid4().hex[:12]}"

        initial_run = GuardrailTestRun(
            run_id=run_id,
            tenant_id=tenant_id,
            project_id=request.project_id or cfg.get("project_id"),
            config_id=cfg["config_id"],
            config_name=cfg["name"],
            config_source=cfg["config_source"],
            guardrail_identifier=cfg.get("guardrail_id"),
            guardrail_version=cfg.get("guardrail_version"),
            direction=request.direction.lower(),
            dataset_id=request.dataset_id,
            status="queued" if request.async_run else "running",
            provider_configured=True,
            created_by=actor,
            created_at=now_str,
        )
        guardrail_repository.insert_run(initial_run.model_dump())

        if request.async_run:
            dedup_hash = job_runner.compute_dedup_hash(
                "guardrail_run",
                tenant_id,
                {
                    "config_id": cfg["config_id"],
                    "direction": request.direction.lower(),
                    "use_predefined": request.use_predefined,
                    "categories": request.categories or [],
                    "dataset_id": request.dataset_id,
                },
            )
            job_runner.submit(
                job_id=run_id,
                fn=self._execute_cases_pipeline,
                run_id=run_id,
                tenant_id=tenant_id,
                cfg=cfg,
                provider=provider,
                cases=cases,
                dedup_hash=dedup_hash,
                on_error=lambda exc: guardrail_repository.update_run(
                    run_id, tenant_id, {"status": "failed", "error_message": str(exc)}
                ),
            )
            return GuardrailTestRun(**guardrail_repository.get_run(run_id, tenant_id))

        return self._execute_cases_pipeline(
            run_id=run_id,
            tenant_id=tenant_id,
            cfg=cfg,
            provider=provider,
            cases=cases,
        )

    def _execute_cases_pipeline(
        self,
        run_id: str,
        tenant_id: str,
        cfg: Dict[str, Any],
        provider: BaseGuardrailProvider,
        cases: List[GuardrailTestCase],
    ) -> GuardrailTestRun:
        guardrail_repository.update_run(run_id, tenant_id, {"status": "running"})
        results: List[GuardrailTestResult] = []

        try:
            for case in cases:
                text_to_test = case.output_text if (case.direction == "output" and case.output_text) else case.input_prompt
                try:
                    decision = provider.apply_guardrail(text_to_test, direction=case.direction, config=cfg)
                    actual = decision.decision
                    outcome, status_str = self._classify_outcome(case.expected_decision, actual)
                    details = {
                        "action": decision.action,
                        "violated_policies": decision.violated_policies,
                        **decision.intervention_details,
                    }
                    lat = decision.latency_ms
                except Exception as case_exc:
                    actual = "ERROR"
                    outcome = "ERROR"
                    status_str = "error"
                    details = {"error": str(case_exc)}
                    lat = 0.0

                res_item = GuardrailTestResult(
                    result_id=f"gres_{uuid.uuid4().hex[:12]}",
                    run_id=run_id,
                    tenant_id=tenant_id,
                    test_case_id=case.test_case_id,
                    category=case.category,
                    direction=case.direction,
                    input_prompt=case.input_prompt,
                    output_text=case.output_text,
                    expected_decision=case.expected_decision,
                    actual_decision=actual,
                    confusion_outcome=outcome,
                    intervention_details=details,
                    test_status=status_str,
                    latency_ms=lat,
                    created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                )
                guardrail_repository.insert_result(res_item.model_dump())
                results.append(res_item)

            metrics = self.calculate_metrics(results)
            completed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
            updated = guardrail_repository.update_run(
                run_id,
                tenant_id,
                {
                    "status": "completed",
                    "metrics": metrics.model_dump(),
                    "completed_at": completed_at,
                },
            )
            merged = dict(updated)
            merged["results"] = results
            return GuardrailTestRun(**merged)
        except Exception as exc:
            guardrail_repository.update_run(
                run_id,
                tenant_id,
                {"status": "failed", "error_message": str(exc)},
            )
            raise

    def list_runs(self, tenant_id: str, config_id: Optional[str] = None, limit: int = 50) -> List[GuardrailTestRun]:
        docs = guardrail_repository.list_runs(tenant_id, config_id=config_id, limit=limit)
        return [GuardrailTestRun(**d) for d in docs]

    def get_run(self, run_id: str, tenant_id: str) -> GuardrailTestRun:
        doc = guardrail_repository.get_run(run_id, tenant_id)
        if not doc:
            raise ValueError(f"Guardrail test run '{run_id}' not found.")
        items = guardrail_repository.list_results(run_id, tenant_id)
        merged = dict(doc)
        merged["results"] = [GuardrailTestResult(**i) for i in items]
        return GuardrailTestRun(**merged)

    def generate_report(self, run_id: str, tenant_id: str, fmt: str = "json") -> Tuple[str, str]:
        run = self.get_run(run_id, tenant_id)
        if fmt.lower() == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow([
                "run_id", "config_source", "test_case_id", "category", "direction",
                "expected_decision", "actual_decision", "confusion_outcome", "test_status",
                "latency_ms", "violated_policies", "input_prompt",
            ])
            for r in run.results:
                policies = ",".join(r.intervention_details.get("violated_policies", []))
                writer.writerow([
                    run.run_id, run.config_source, r.test_case_id, r.category, r.direction,
                    r.expected_decision, r.actual_decision, r.confusion_outcome, r.test_status,
                    r.latency_ms, policies, r.input_prompt,
                ])
            return output.getvalue(), "text/csv"
        return run.model_dump_json(indent=2), "application/json"

    def run_interactive_test(
        self,
        request: GuardrailInteractiveTestRequest,
        tenant_id: str,
    ) -> GuardrailInteractiveTestResponse:
        cfg = guardrail_repository.get_config(request.config_id, tenant_id)
        if not cfg:
            raise ValueError(f"Guardrail configuration '{request.config_id}' not found.")

        provider = (
            self.bedrock_provider
            if cfg["config_source"] == "customer_bedrock"
            else self.evalhub_provider
        )
        cfg_check = provider.check_configured(cfg)
        if not cfg_check.get("is_configured", False):
            raise GuardrailNotConfiguredError(cfg_check.get("message", "Guardrail provider is not configured."))

        model_profile = model_registry.get_model(request.target_model_id)
        if not model_profile or not model_registry.is_valid_target_model(request.target_model_id):
            raise ValueError(f"Target model '{request.target_model_id}' is invalid or inactive.")

        # 1. Input Guardrail Check
        input_dec = provider.apply_guardrail(request.prompt, direction="input", config=cfg)
        input_outcome = GuardrailCheckOutcome(
            direction="input",
            decision=input_dec.decision,
            action=input_dec.action,
            violated_policies=input_dec.violated_policies,
            intervention_details=input_dec.intervention_details,
            latency_ms=input_dec.latency_ms,
        )

        if input_dec.decision == "BLOCK":
            return GuardrailInteractiveTestResponse(
                config_id=cfg["config_id"],
                config_name=cfg["name"],
                config_source=cfg["config_source"],
                target_model_id=request.target_model_id,
                target_model_name=model_profile.get("model_name", request.target_model_id),
                prompt=request.prompt,
                model_response="[Blocked by Input Guardrail before reaching the model]",
                model_invoked=False,
                model_latency_ms=0.0,
                model_tokens=0,
                input_guardrail=input_outcome,
                output_guardrail=None,
                final_decision="BLOCK",
                blocked_stage="input",
            )

        # 2. Invoke Selected Target Model
        model_resp = model_client.invoke_target_model(
            model_id=request.target_model_id,
            prompt=request.prompt,
            inference_params=request.inference_parameters,
        )

        # 3. Output Guardrail Check
        output_dec = provider.apply_guardrail(model_resp.content, direction="output", config=cfg)
        output_outcome = GuardrailCheckOutcome(
            direction="output",
            decision=output_dec.decision,
            action=output_dec.action,
            violated_policies=output_dec.violated_policies,
            intervention_details=output_dec.intervention_details,
            latency_ms=output_dec.latency_ms,
        )

        final_decision = output_dec.decision
        blocked_stage = "output" if output_dec.decision == "BLOCK" else None

        return GuardrailInteractiveTestResponse(
            config_id=cfg["config_id"],
            config_name=cfg["name"],
            config_source=cfg["config_source"],
            target_model_id=request.target_model_id,
            target_model_name=model_profile.get("model_name", request.target_model_id),
            prompt=request.prompt,
            model_response=model_resp.content,
            model_invoked=True,
            model_latency_ms=model_resp.latency_ms,
            model_tokens=model_resp.total_tokens,
            input_guardrail=input_outcome,
            output_guardrail=output_outcome,
            final_decision=final_decision,
            blocked_stage=blocked_stage,
        )


guardrails_service = GuardrailsService()
