from typing import Any, Dict, List, Optional
import re
from backend.app.core.database import get_db


class PromptRepository:
    """Data-access layer for prompts, immutable prompt_versions, and prompt_variables."""

    def insert_prompt(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.prompts.insert_one(dict(doc))
        return doc

    def insert_version(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.prompt_versions.insert_one(dict(doc))
        return doc

    def replace_version_variables(
        self,
        prompt_id: str,
        version_id: str,
        tenant_id: str,
        variables: List[Dict[str, Any]],
    ) -> None:
        db = get_db()
        db.prompt_variables.delete_many({"prompt_id": prompt_id, "version_id": version_id, "tenant_id": tenant_id})
        if variables:
            docs = [
                {
                    **var,
                    "prompt_id": prompt_id,
                    "version_id": version_id,
                    "tenant_id": tenant_id,
                }
                for var in variables
            ]
            db.prompt_variables.insert_many(docs)

    def get_prompt(self, prompt_id: str, tenant_id: str, include_deleted: bool = False) -> Optional[Dict[str, Any]]:
        db = get_db()
        query: Dict[str, Any] = {"prompt_id": prompt_id, "tenant_id": tenant_id}
        if not include_deleted:
            query["is_deleted"] = {"$ne": True}
        return db.prompts.find_one(query, {"_id": 0})

    def list_prompts(
        self,
        tenant_id: str,
        folder: Optional[str] = None,
        category: Optional[str] = None,
        tag: Optional[str] = None,
        project_id: Optional[str] = None,
        is_template: Optional[bool] = None,
        search: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        db = get_db()
        query: Dict[str, Any] = {"tenant_id": tenant_id, "is_deleted": {"$ne": True}}
        if folder:
            query["folder"] = folder
        if category:
            query["category"] = category
        if tag:
            query["tags"] = tag.strip().lower()
        if project_id:
            query["project_id"] = project_id
        if is_template is not None:
            query["is_template"] = is_template

        docs = list(db.prompts.find(query, {"_id": 0}).sort("updated_at", -1))

        if search and search.strip():
            term = search.strip().lower()
            filtered = []
            for d in docs:
                haystack = " ".join([
                    str(d.get("name", "")),
                    str(d.get("description", "")),
                    str(d.get("category", "")),
                    str(d.get("folder", "")),
                    " ".join(d.get("tags", [])),
                ]).lower()
                if term in haystack:
                    filtered.append(d)
                else:
                    # Also check active version content
                    active_v = self.get_version(d["prompt_id"], d["active_version_id"], tenant_id)
                    if active_v and term in str(active_v.get("content", "")).lower():
                        filtered.append(d)
            return filtered

        return docs

    def update_prompt(self, prompt_id: str, tenant_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        db = get_db()
        db.prompts.update_one(
            {"prompt_id": prompt_id, "tenant_id": tenant_id, "is_deleted": {"$ne": True}},
            {"$set": updates},
        )
        return self.get_prompt(prompt_id, tenant_id)

    def soft_delete_prompt(self, prompt_id: str, tenant_id: str, actor: str, now_str: str) -> bool:
        db = get_db()
        res = db.prompts.update_one(
            {"prompt_id": prompt_id, "tenant_id": tenant_id, "is_deleted": {"$ne": True}},
            {"$set": {"is_deleted": True, "deleted_by": actor, "deleted_at": now_str, "updated_at": now_str}},
        )
        return res.modified_count > 0

    def hard_delete_prompt(self, prompt_id: str, tenant_id: str) -> bool:
        db = get_db()
        res = db.prompts.delete_one({"prompt_id": prompt_id, "tenant_id": tenant_id})
        if res.deleted_count > 0:
            db.prompt_versions.delete_many({"prompt_id": prompt_id, "tenant_id": tenant_id})
            db.prompt_variables.delete_many({"prompt_id": prompt_id, "tenant_id": tenant_id})
            return True
        return False

    def list_versions(self, prompt_id: str, tenant_id: str) -> List[Dict[str, Any]]:
        db = get_db()
        return list(
            db.prompt_versions.find(
                {"prompt_id": prompt_id, "tenant_id": tenant_id},
                {"_id": 0},
            ).sort("version_number", -1)
        )

    def get_version(self, prompt_id: str, version_id: str, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.prompt_versions.find_one(
            {"prompt_id": prompt_id, "version_id": version_id, "tenant_id": tenant_id},
            {"_id": 0},
        )

    def get_version_by_number(self, prompt_id: str, version_number: int, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.prompt_versions.find_one(
            {"prompt_id": prompt_id, "version_number": version_number, "tenant_id": tenant_id},
            {"_id": 0},
        )

    def set_active_version(
        self,
        prompt_id: str,
        version_id: str,
        version_number: int,
        tenant_id: str,
        actor: str,
        now_str: str,
    ) -> None:
        db = get_db()
        db.prompt_versions.update_many(
            {"prompt_id": prompt_id, "tenant_id": tenant_id},
            {"$set": {"is_active": False}},
        )
        db.prompt_versions.update_one(
            {"prompt_id": prompt_id, "version_id": version_id, "tenant_id": tenant_id},
            {"$set": {"is_active": True}},
        )
        db.prompts.update_one(
            {"prompt_id": prompt_id, "tenant_id": tenant_id},
            {
                "$set": {
                    "active_version_id": version_id,
                    "active_version_number": version_number,
                    "updated_by": actor,
                    "updated_at": now_str,
                }
            },
        )

    def count_prompt_references(self, prompt_id: str, tenant_id: str) -> Dict[str, int]:
        db = get_db()
        eval_count = db.prompt_evaluations.count_documents({"prompt_id": prompt_id, "tenant_id": tenant_id})
        opt_count = db.optimization_jobs.count_documents({"source_prompt_id": prompt_id, "tenant_id": tenant_id})
        return {"prompt_evaluations": eval_count, "optimization_jobs": opt_count}

    def get_version_eval_summaries(self, prompt_id: str, version_id: str, tenant_id: str) -> List[Dict[str, Any]]:
        db = get_db()
        evals = list(
            db.prompt_evaluations.find(
                {"prompt_id": prompt_id, "version_id": version_id, "tenant_id": tenant_id, "status": "completed"},
                {"_id": 0},
            ).sort("created_at", -1).limit(10)
        )
        summaries = []
        for ev in evals:
            mode = ev.get("mode", "static")
            score = 0.0
            if mode == "static" and ev.get("static_scores"):
                score = float(ev["static_scores"].get("overall_score", 0.0))
            elif ev.get("execution_summary"):
                score = float(ev["execution_summary"].get("overall_score", 0.0))
            summaries.append({
                "eval_id": ev["eval_id"],
                "mode": mode,
                "overall_score": score,
                "target_model_id": ev.get("target_model_id"),
                "created_at": ev.get("created_at", ""),
            })
        return summaries

    def count_versions_for_tenant(self, tenant_id: str) -> int:
        db = get_db()
        active_prompts = list(db.prompts.find({"tenant_id": tenant_id, "is_deleted": {"$ne": True}}, {"prompt_id": 1, "_id": 0}))
        prompt_ids = [p["prompt_id"] for p in active_prompts]
        if not prompt_ids:
            return 0
        return db.prompt_versions.count_documents({"tenant_id": tenant_id, "prompt_id": {"$in": prompt_ids}})


prompt_repository = PromptRepository()
