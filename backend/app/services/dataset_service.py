import csv
import json
import io
import uuid
import datetime
import logging
from typing import List, Dict, Any, Tuple, Optional

from backend.app.schemas.dataset import DatasetInfo, DatasetRecord
from backend.app.schemas.evaluation import EvaluationRequest, EvaluationRun
from backend.app.services.evaluation_engine import evaluation_engine
from backend.app.core.database import get_db

logger = logging.getLogger(__name__)


class DatasetService:
    def __init__(self):
        pass

    def parse_and_validate_dataset(
        self,
        file_bytes: bytes,
        filename: str
    ) -> Tuple[List[DatasetRecord], str, bool]:
        """
        Parses CSV or JSONL dataset and validates required prompt columns.
        Also detects if pre-computed responses (target_response) are included.
        """
        is_csv = filename.lower().endswith(".csv")
        is_jsonl = filename.lower().endswith(".jsonl") or filename.lower().endswith(".json")

        if not (is_csv or is_jsonl):
            raise ValueError("Unsupported format. Please upload either a .jsonl or .csv file.")

        text_content = file_bytes.decode("utf-8", errors="replace")
        records: List[DatasetRecord] = []
        fmt = "csv" if is_csv else "jsonl"
        has_outputs = False

        if is_csv:
            reader = csv.DictReader(io.StringIO(text_content))
            headers = [h.strip().lower() for h in (reader.fieldnames or [])]

            prompt_col = None
            for col in ["input_prompt", "prompt", "input", "question", "text"]:
                if col in headers:
                    prompt_col = col
                    break

            if not prompt_col:
                raise ValueError("CSV missing required prompt column. Allowed: input_prompt, prompt, input, question, text.")

            idx = 1
            for row in reader:
                prompt_val = ""
                expected_val = None
                target_resp_val = None
                meta = {}
                case_id = f"tc_{idx}"

                for k, v in row.items():
                    k_lower = k.strip().lower()
                    if k_lower == prompt_col:
                        prompt_val = (v or "").strip()
                    elif k_lower in ["expected_answer", "expected", "ground_truth", "target", "reference"]:
                        expected_val = (v or "").strip()
                    elif k_lower in ["target_response", "model_response", "model_output", "response", "output", "actual_response"]:
                        target_resp_val = (v or "").strip()
                        if target_resp_val:
                            has_outputs = True
                    elif k_lower in ["test_case_id", "id", "case_id"]:
                        if v and v.strip():
                            case_id = v.strip()
                    else:
                        meta[k] = v

                if prompt_val:
                    records.append(DatasetRecord(
                        test_case_id=case_id,
                        input_prompt=prompt_val,
                        expected_answer=expected_val if expected_val else None,
                        target_response=target_resp_val if target_resp_val else None,
                        metadata=meta
                    ))
                idx += 1

        else:
            idx = 1
            for line in text_content.splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except Exception as e:
                    logger.warning("Skipping invalid JSON line: %s", e)
                    continue

                prompt_val = (
                    obj.get("input_prompt") or
                    obj.get("prompt") or
                    obj.get("input") or
                    obj.get("question") or
                    ""
                ).strip()

                if not prompt_val:
                    continue

                case_id = str(obj.get("test_case_id") or obj.get("id") or f"tc_{idx}")
                expected_val = obj.get("expected_answer") or obj.get("ground_truth") or obj.get("reference")
                target_resp = obj.get("target_response") or obj.get("model_response") or obj.get("output") or obj.get("response")

                if target_resp:
                    has_outputs = True

                meta = {k: v for k, v in obj.items() if k not in ["input_prompt", "prompt", "input", "question", "expected_answer", "ground_truth", "reference", "target_response", "model_response", "output", "response", "test_case_id", "id"]}

                records.append(DatasetRecord(
                    test_case_id=case_id,
                    input_prompt=prompt_val,
                    expected_answer=str(expected_val) if expected_val else None,
                    target_response=str(target_resp) if target_resp else None,
                    metadata=meta
                ))
                idx += 1

        if not records:
            raise ValueError("No valid prompt test cases found in uploaded file.")

        return records, fmt, has_outputs

    def save_dataset(
        self,
        name: str,
        description: str,
        filename: str,
        records: List[DatasetRecord],
        file_format: str,
        has_outputs: bool = False,
        has_precomputed_outputs: Optional[bool] = None
    ) -> DatasetInfo:
        effective_has_outputs = has_precomputed_outputs if has_precomputed_outputs is not None else has_outputs
        db = get_db()
        dataset_id = f"ds_{uuid.uuid4().hex[:12]}"
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()

        doc = {
            "dataset_id": dataset_id,
            "name": name,
            "description": description,
            "filename": filename,
            "file_format": file_format,
            "record_count": len(records),
            "has_precomputed_outputs": effective_has_outputs,
            "records": [r.model_dump() for r in records],
            "preview_records": [r.model_dump() for r in records[:5]],
            "created_at": now_str
        }

        db.datasets.insert_one(doc)

        return DatasetInfo(
            dataset_id=dataset_id,
            name=name,
            description=description,
            filename=filename,
            file_format=file_format,
            record_count=len(records),
            has_precomputed_outputs=has_outputs,
            preview_records=records[:5],
            created_at=now_str
        )

    def list_datasets(self) -> List[DatasetInfo]:
        db = get_db()
        results = []
        for d in db.datasets.find({}, {"records": 0, "_id": 0}):
            results.append(DatasetInfo(**d))
        return results

    def get_dataset(self, dataset_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.datasets.find_one({"dataset_id": dataset_id}, {"_id": 0})

    def execute_dataset_run(
        self,
        project_id: str,
        dataset_id: str,
        target_model_id: Optional[str] = None,
        evaluation_mode: str = "live",
        evaluation_focus: Optional[str] = None,
        inference_parameters: Optional[Dict[str, Any]] = None
    ) -> EvaluationRun:
        db = get_db()
        dataset = self.get_dataset(dataset_id)
        if not dataset:
            raise ValueError(f"Dataset '{dataset_id}' not found.")

        project = db.projects.find_one({"project_id": project_id})
        if not project:
            raise ValueError(f"Project '{project_id}' not found.")

        selected_model = target_model_id or project.get("selected_target_model")
        records_data = dataset.get("records", [])

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        batch_run_id = f"eval_run_batch_{uuid.uuid4().hex[:10]}"

        completed_results = []
        total_tokens = 0
        total_cost = 0.0
        total_latency = 0.0
        score_sum = 0.0

        for r_data in records_data:
            rec = DatasetRecord(**r_data)
            # If dataset record has target_response or user chose direct_judge
            is_direct = evaluation_mode == "direct_judge" or (rec.target_response and len(rec.target_response) > 0)

            req = EvaluationRequest(
                project_id=project_id,
                target_model_id=selected_model if not is_direct else "external-dataset-output",
                prompt=rec.input_prompt,
                expected_answer=rec.expected_answer,
                target_response=rec.target_response,
                evaluation_mode="direct_judge" if is_direct else "live",
                evaluation_focus=evaluation_focus or project.get("evaluation_focus", "balanced"),
                inference_parameters=inference_parameters,
                test_case_id=rec.test_case_id,
                dataset_id=dataset_id
            )
            try:
                res = evaluation_engine.run_single_evaluation(req)
                completed_results.append(res)
                total_tokens += res.target_token_usage.total_tokens + res.judge_token_usage.total_tokens
                total_cost += res.total_cost_usd
                total_latency += res.total_latency_ms
                score_sum += res.judge_result.overall_score
            except Exception as e:
                logger.error("Failed evaluation on test case %s: %s", rec.test_case_id, e)

        completed_count = len(completed_results)
        avg_score = round(score_sum / max(1, completed_count), 2)
        end_str = datetime.datetime.now(datetime.timezone.utc).isoformat()

        run_doc = EvaluationRun(
            run_id=batch_run_id,
            project_id=project_id,
            run_type="dataset",
            evaluation_mode=evaluation_mode,
            target_model_id=selected_model,
            status="completed" if completed_count == len(records_data) else "partial",
            total_test_cases=len(records_data),
            completed_test_cases=completed_count,
            average_score=avg_score,
            total_tokens=total_tokens,
            total_cost_usd=round(total_cost, 6),
            total_latency_ms=round(total_latency, 2),
            dataset_id=dataset_id,
            results=completed_results,
            created_at=now_str,
            completed_at=end_str
        )

        db.evaluation_runs.insert_one(run_doc.model_dump())

        return run_doc


dataset_service = DatasetService()
