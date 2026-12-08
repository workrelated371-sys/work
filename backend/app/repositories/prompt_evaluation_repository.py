from typing import Any, Dict, List, Optional
from backend.app.core.database import get_db


class PromptEvaluationRepository:
    """Persistence layer for prompt_evaluations (static & execution) and per-case results."""

    def insert_evaluation(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.prompt_evaluations.insert_one(dict(doc))
        return doc

    def update_evaluation(self, eval_id: str, tenant_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        db = get_db()
        db.prompt_evaluations.update_one(
            {"eval_id": eval_id, "tenant_id": tenant_id},
            {"$set": updates},
        )
        return self.get_evaluation(eval_id, tenant_id)

    def get_evaluation(self, eval_id: str, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.prompt_evaluations.find_one({"eval_id": eval_id, "tenant_id": tenant_id}, {"_id": 0})

    def list_evaluations(
        self,
        tenant_id: str,
        prompt_id: Optional[str] = None,
        version_id: Optional[str] = None,
        mode: Optional[str] = None,
        project_id: Optional[str] = None,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        db = get_db()
        query: Dict[str, Any] = {"tenant_id": tenant_id}
        if prompt_id:
            query["prompt_id"] = prompt_id
        if version_id:
            query["version_id"] = version_id
        if mode:
            query["mode"] = mode
        if project_id:
            query["project_id"] = project_id
        return list(db.prompt_evaluations.find(query, {"_id": 0}).sort("created_at", -1).limit(limit))

    def insert_result_item(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.prompt_evaluation_results.insert_one(dict(doc))
        return doc

    def list_result_items(self, eval_id: str, tenant_id: str) -> List[Dict[str, Any]]:
        db = get_db()
        return list(
            db.prompt_evaluation_results.find(
                {"eval_id": eval_id, "tenant_id": tenant_id},
                {"_id": 0},
            ).sort("created_at", 1)
        )


prompt_evaluation_repository = PromptEvaluationRepository()
