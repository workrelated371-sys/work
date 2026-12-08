from typing import Any, Dict, List, Optional
from backend.app.core.database import get_db


class OptimizationRepository:
    """Persistence layer for optimization_jobs and optimization_candidates."""

    def insert_job(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.optimization_jobs.insert_one(dict(doc))
        return doc

    def update_job(self, job_id: str, tenant_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        db = get_db()
        db.optimization_jobs.update_one(
            {"job_id": job_id, "tenant_id": tenant_id},
            {"$set": updates},
        )
        return self.get_job(job_id, tenant_id)

    def get_job(self, job_id: str, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.optimization_jobs.find_one({"job_id": job_id, "tenant_id": tenant_id}, {"_id": 0})

    def list_jobs(
        self,
        tenant_id: str,
        prompt_id: Optional[str] = None,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        db = get_db()
        query: Dict[str, Any] = {"tenant_id": tenant_id}
        if prompt_id:
            query["source_prompt_id"] = prompt_id
        return list(db.optimization_jobs.find(query, {"_id": 0}).sort("created_at", -1).limit(limit))

    def insert_candidate(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        db = get_db()
        db.optimization_candidates.insert_one(dict(doc))
        return doc

    def get_candidate(self, candidate_id: str, job_id: str, tenant_id: str) -> Optional[Dict[str, Any]]:
        db = get_db()
        return db.optimization_candidates.find_one(
            {"candidate_id": candidate_id, "job_id": job_id, "tenant_id": tenant_id},
            {"_id": 0},
        )

    def update_candidate(
        self,
        candidate_id: str,
        job_id: str,
        tenant_id: str,
        updates: Dict[str, Any],
    ) -> Optional[Dict[str, Any]]:
        db = get_db()
        db.optimization_candidates.update_one(
            {"candidate_id": candidate_id, "job_id": job_id, "tenant_id": tenant_id},
            {"$set": updates},
        )
        return self.get_candidate(candidate_id, job_id, tenant_id)

    def list_candidates(self, job_id: str, tenant_id: str) -> List[Dict[str, Any]]:
        db = get_db()
        return list(
            db.optimization_candidates.find(
                {"job_id": job_id, "tenant_id": tenant_id},
                {"_id": 0},
            ).sort("rank", 1)
        )


optimization_repository = OptimizationRepository()
