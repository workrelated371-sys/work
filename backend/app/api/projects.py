import uuid
import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Query, UploadFile, File, status

from backend.app.schemas.project import (
    Project,
    ProjectCreate,
    ProjectUpdate,
    FOCUS_WEIGHT_PRESETS,
    BUILTIN_METRICS_CATALOG,
    CustomMetricDefinition,
)
from backend.app.services.model_registry import model_registry
from backend.app.services.custom_metrics_service import custom_metrics_service
from backend.app.core.database import get_db

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("/focus-presets")
def get_focus_presets():
    """Return available evaluation focus presets (e.g. Correctness, Safety, Balanced)."""
    return FOCUS_WEIGHT_PRESETS


@router.get("/metrics-catalog")
def get_metrics_catalog():
    """Return built-in evaluation metrics and saved custom metrics library."""
    return {
        "builtin_metrics": list(BUILTIN_METRICS_CATALOG.values()),
        "custom_metrics": [m.model_dump() for m in custom_metrics_service.list_custom_metrics()],
    }


@router.get("/custom-metrics", response_model=List[CustomMetricDefinition])
def list_custom_metrics():
    return custom_metrics_service.list_custom_metrics()


@router.post("/custom-metrics", response_model=CustomMetricDefinition, status_code=status.HTTP_201_CREATED)
def create_custom_metric(payload: CustomMetricDefinition):
    saved = custom_metrics_service.save_custom_metrics([payload])
    return saved[0]


@router.post("/custom-metrics/upload")
async def upload_custom_metrics(file: UploadFile = File(...)):
    """Upload custom metric definitions from a JSON, JSONL, or CSV file."""
    try:
        content = await file.read()
        parsed = custom_metrics_service.parse_custom_metrics_file(content, file.filename or "custom_metrics.json")
        saved = custom_metrics_service.save_custom_metrics(parsed)
        return {
            "uploaded_count": len(saved),
            "filename": file.filename or "custom_metrics.json",
            "metrics": [m.model_dump() for m in saved],
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to parse custom metrics file: {str(exc)}")


@router.delete("/custom-metrics/{metric_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_custom_metric(metric_id: str):
    deleted = custom_metrics_service.delete_custom_metric(metric_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Custom metric not found")
    return None


@router.get("", response_model=List[Project])
def list_projects():
    db = get_db()
    projects = list(db.projects.find({}, {"_id": 0}).sort("created_at", -1))
    return projects


@router.post("", response_model=Project, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate):
    db = get_db()

    if not model_registry.is_valid_target_model(payload.selected_target_model):
        raise HTTPException(
            status_code=400,
            detail=f"Target model '{payload.selected_target_model}' is not a valid active model option."
        )

    if payload.custom_metrics:
        custom_metrics_service.save_custom_metrics(payload.custom_metrics)

    now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
    project_id = f"proj_{uuid.uuid4().hex[:10]}"

    project_doc = {
        "project_id": project_id,
        "name": payload.name,
        "description": payload.description or "",
        "selected_target_model": payload.selected_target_model,
        "model_inference_parameters": payload.model_inference_parameters.model_dump(),
        "evaluation_focus": payload.evaluation_focus or "balanced",
        "custom_dimension_weights": payload.custom_dimension_weights,
        "selected_metrics": payload.selected_metrics,
        "custom_metrics": [m.model_dump() for m in payload.custom_metrics],
        "evaluation_rubric_version": payload.evaluation_rubric_version or "v1.0",
        "dataset_id": payload.dataset_id,
        "version": 1,
        "evaluation_count": 0,
        "created_at": now_str,
        "updated_at": now_str
    }

    db.projects.insert_one(project_doc)
    return Project(**project_doc)


@router.get("/{project_id}", response_model=Project)
def get_project(project_id: str):
    db = get_db()
    project = db.projects.find_one({"project_id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return Project(**project)


@router.put("/{project_id}", response_model=Project)
def update_project(project_id: str, payload: ProjectUpdate):
    db = get_db()
    project = db.projects.find_one({"project_id": project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    updates = {}
    if payload.name is not None:
        updates["name"] = payload.name
    if payload.description is not None:
        updates["description"] = payload.description
    if payload.selected_target_model is not None:
        if not model_registry.is_valid_target_model(payload.selected_target_model):
            raise HTTPException(
                status_code=400,
                detail=f"Model '{payload.selected_target_model}' is not a valid active model profile."
            )
        updates["selected_target_model"] = payload.selected_target_model
    if payload.model_inference_parameters is not None:
        updates["model_inference_parameters"] = payload.model_inference_parameters.model_dump()
    if payload.evaluation_focus is not None:
        updates["evaluation_focus"] = payload.evaluation_focus
    if payload.custom_dimension_weights is not None:
        updates["custom_dimension_weights"] = payload.custom_dimension_weights
    if payload.selected_metrics is not None:
        updates["selected_metrics"] = payload.selected_metrics
    if payload.custom_metrics is not None:
        if payload.custom_metrics:
            custom_metrics_service.save_custom_metrics(payload.custom_metrics)
        updates["custom_metrics"] = [m.model_dump() for m in payload.custom_metrics]
    if payload.evaluation_rubric_version is not None:
        updates["evaluation_rubric_version"] = payload.evaluation_rubric_version
    if payload.dataset_id is not None:
        updates["dataset_id"] = payload.dataset_id

    updates["version"] = project.get("version", 1) + 1
    updates["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()

    db.projects.update_one({"project_id": project_id}, {"$set": updates})
    updated = db.projects.find_one({"project_id": project_id}, {"_id": 0})
    return Project(**updated)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str):
    db = get_db()
    res = db.projects.delete_one({"project_id": project_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Project not found")
    return None


@router.get("/{project_id}/evaluations")
def get_project_evaluations(project_id: str, limit: int = 50):
    db = get_db()
    results = list(db.evaluation_results.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).limit(limit))
    return results
