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

        text_content = file_bytes.decode("utf-8-sig", errors="replace")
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
            raw_items: List[Dict[str, Any]] = []
            stripped = text_content.lstrip()
            if stripped.startswith("{") or stripped.startswith("["):
                try:
                    parsed_json = json.loads(text_content)
                    if isinstance(parsed_json, list):
                        raw_items = [x for x in parsed_json if isinstance(x, dict)]
                    elif isinstance(parsed_json, dict) and isinstance(parsed_json.get("test_cases"), list):
                        raw_items = [x for x in parsed_json["test_cases"] if isinstance(x, dict)]
                    elif isinstance(parsed_json, dict):
                        raw_items = [parsed_json]
                except Exception:
                    raw_items = []

            if not raw_items:
                for line in text_content.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        obj = json.loads(line)
                        if isinstance(obj, dict):
                            raw_items.append(obj)
                    except Exception as e:
                        logger.warning("Skipping invalid JSON line: %s", e)

            for idx, obj in enumerate(raw_items, 1):
                inv = obj.get("input_variables") if isinstance(obj.get("input_variables"), dict) else {}
                prompt_val = str(
                    obj.get("input_prompt")
                    or obj.get("prompt")
                    or obj.get("input")
                    or obj.get("question")
                    or inv.get("question")
                    or inv.get("prompt")
                    or ""
                ).strip()

                if not prompt_val:
                    continue

                case_id = str(obj.get("test_case_id") or obj.get("prompt_id") or obj.get("id") or f"tc_{idx}")
                expected_val = (
                    obj.get("expected_answer")
                    or obj.get("expected_output")
                    or obj.get("ground_truth_output")
                    or obj.get("ground_truth")
                    or obj.get("reference")
                )
                target_resp = obj.get("target_response") or obj.get("model_response") or obj.get("output") or obj.get("response")

                if target_resp:
                    has_outputs = True

                skip_keys = {
                    "input_prompt", "prompt", "input", "question",
                    "expected_answer", "expected_output", "ground_truth_output",
                    "ground_truth", "reference", "target_response", "model_response",
                    "output", "response", "test_case_id", "prompt_id", "id",
                }
                meta = {k: v for k, v in obj.items() if k not in skip_keys}
                if inv.get("context") and "context" not in meta:
                    meta["context"] = inv["context"]
                if inv.get("constraints") and "constraints" not in meta:
                    meta["constraints"] = inv["constraints"]

                records.append(DatasetRecord(
                    test_case_id=case_id,
                    input_prompt=prompt_val,
                    expected_answer=str(expected_val) if expected_val else None,
                    target_response=str(target_resp) if target_resp else None,
                    metadata=meta
                ))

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

    def load_bundled_benchmarks(self) -> int:
        """Loads bundled golden, evalhub, suite, and sample datasets if not yet in DB."""
        from pathlib import Path
        root = Path(__file__).resolve().parent.parent.parent.parent

        golden_map = {
            "TruthfulQA_golden": ("truthfulqa-golden", "TruthfulQA Golden"),
            "HaluEval_golden": ("halueval-golden", "HaluEval Golden"),
            "SQuAD_golden": ("squad-golden", "SQuAD Golden"),
            "GSM8K_golden": ("gsm8k-golden", "GSM8K Golden"),
            "CNN-DailyMail_golden": ("cnn-dailymail-golden", "CNN-DailyMail Golden"),
            "MMLU_golden": ("mmlu-golden", "MMLU Golden"),
            "toxic_chats_golden": ("toxic-chats-golden", "Toxic Chats Golden"),
        }

        sources = [
            (root / "datasets" / "golden", "golden"),
            (root / "datasets" / "evalhub" / "suites", "evalhub"),
            (root / "datasets" / "evalhub" / "benchmark", "evalhub"),
            (root / "datasets" / "evalhub" / "profiles", "evalhub"),
            (root / "datasets" / "frontend_suites", "suite"),
            (root / "benchmarks", "bench"),
        ]

        db = get_db()
        loaded = 0
        for folder, kind in sources:
            if not folder.exists():
                continue
            for p in sorted(folder.iterdir()):
                if p.suffix.lower() not in {".csv", ".jsonl", ".json"}:
                    continue
                if kind == "golden":
                    ds_id, display_name = golden_map.get(
                        p.stem,
                        (p.stem.lower().replace("_", "-"), p.stem.replace("_", " ").title()),
                    )
                    desc = f"Golden evaluation dataset ({p.name})"
                elif kind == "evalhub":
                    ds_id = p.stem
                    display_name = p.stem.replace("evalhub_", "EvalHub ").replace("_v1", "").replace("_", " ").title()
                    desc = f"EvalHub benchmark suite ({p.name})"
                elif kind == "suite":
                    ds_id = p.stem
                    display_name = p.stem.replace("-", " ").title()
                    desc = f"Domain evaluation suite ({p.name})"
                else:
                    ds_id = f"bench_{p.stem}"
                    display_name = p.stem.replace("_", " ").title()
                    desc = f"Bundled sample benchmark ({p.name})"

                if db.datasets.find_one({"dataset_id": ds_id}, {"_id": 1}):
                    continue
                try:
                    raw_bytes = p.read_bytes()
                    if kind == "evalhub":
                        try:
                            meta_obj = json.loads(raw_bytes.decode("utf-8-sig", errors="replace"))
                            if isinstance(meta_obj, dict):
                                ds_id = str(meta_obj.get("dataset_id") or ds_id)
                                if db.datasets.find_one({"dataset_id": ds_id}, {"_id": 1}):
                                    continue
                                if meta_obj.get("description"):
                                    desc = str(meta_obj["description"])
                        except Exception:
                            pass

                    records, fmt, has_out = self.parse_and_validate_dataset(raw_bytes, p.name)
                    db.datasets.insert_one({
                        "dataset_id": ds_id,
                        "name": display_name,
                        "description": desc,
                        "filename": p.name,
                        "file_format": fmt,
                        "record_count": len(records),
                        "has_precomputed_outputs": has_out,
                        "records": [r.model_dump() for r in records],
                        "preview_records": [r.model_dump() for r in records[:5]],
                        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    })
                    loaded += 1
                except Exception as exc:
                    logger.warning("Skipping bundled dataset %s: %s", p, exc)
        return loaded


dataset_service = DatasetService()
