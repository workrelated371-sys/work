from typing import Any, Dict, List, Optional
from backend.app.core.database import get_db


class GuardrailRepository:
    """Persistence layer for guardrail configurations, test cases, runs, and results."""

    def insert_config(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.guardrail_configurations.insert_one(dict(doc))
        return doc

    def get_config(self, config_id: str, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.guardrail_configurations.find_one({"config_id": config_id, "tenant_id": tenant_id}, {"_id": 0})

    def list_configs(self, tenant_id: str, config_source: Optional[str] = None) -> List[Dict[str, Any]]:
        db = get_db()
        query: Dict[str, Any] = {"tenant_id": tenant_id}
        if config_source:
            query["config_source"] = config_source
        return list(db.guardrail_configurations.find(query, {"_id": 0}).sort("updated_at", -1))

    def update_config(self, config_id: str, tenant_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        db = get_db()
        db.guardrail_configurations.update_one(
            {"config_id": config_id, "tenant_id": tenant_id},
            {"$set": updates},
        )
        return self.get_config(config_id, tenant_id)

    def delete_config(self, config_id: str, tenant_id: str) -> bool:
        db = get_db()
        res = db.guardrail_configurations.delete_one({"config_id": config_id, "tenant_id": tenant_id})
        return res.deleted_count > 0

    def upsert_test_cases(self, cases: List[Dict[str, Any]]) -> None:
        db = get_db()
        for c in cases:
            db.guardrail_test_cases.update_one(
                {"test_case_id": c["test_case_id"], "tenant_id": c["tenant_id"]},
                {"$set": c},
                upsert=True,
            )

    def insert_run(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.guardrail_test_runs.insert_one(dict(doc))
        return doc

    def update_run(self, run_id: str, tenant_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        db = get_db()
        db.guardrail_test_runs.update_one(
            {"run_id": run_id, "tenant_id": tenant_id},
            {"$set": updates},
        )
        return self.get_run(run_id, tenant_id)

    def get_run(self, run_id: str, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.guardrail_test_runs.find_one({"run_id": run_id, "tenant_id": tenant_id}, {"_id": 0})

    def list_runs(self, tenant_id: str, config_id: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
        db = get_db()
        query: Dict[str, Any] = {"tenant_id": tenant_id}
        if config_id:
            query["config_id"] = config_id
        return list(db.guardrail_test_runs.find(query, {"_id": 0}).sort("created_at", -1).limit(limit))

    def insert_result(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.guardrail_test_results.insert_one(dict(doc))
        return doc

    def list_results(self, run_id: str, tenant_id: str) -> List[Dict[str, Any]]:
        db = get_db()
        return list(
            db.guardrail_test_results.find({"run_id": run_id, "tenant_id": tenant_id}, {"_id": 0}).sort("created_at", 1)
        )


guardrail_repository = GuardrailRepository()
