from typing import List, Optional
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, status

from backend.app.schemas.dataset import DatasetInfo, DatasetExecuteRequest
from backend.app.schemas.evaluation import EvaluationRun
from backend.app.services.dataset_service import dataset_service

router = APIRouter(prefix="/datasets", tags=["datasets"])


@router.get("", response_model=List[DatasetInfo])
def list_datasets():
    return dataset_service.list_datasets()


@router.post("/upload", response_model=DatasetInfo, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    name: str = Form(...),
    description: Optional[str] = Form("")
):
    try:
        content = await file.read()
        records, fmt, has_outputs = dataset_service.parse_and_validate_dataset(content, file.filename or "data.csv")
        dataset_info = dataset_service.save_dataset(
            name=name,
            description=description or "",
            filename=file.filename or f"dataset.{fmt}",
            records=records,
            file_format=fmt,
            has_outputs=has_outputs
        )
        return dataset_info
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process dataset file: {str(e)}")


@router.get("/{dataset_id}")
def get_dataset(dataset_id: str):
    dataset = dataset_service.get_dataset(dataset_id)
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    return dataset


@router.post("/execute", response_model=EvaluationRun)
def execute_dataset(payload: DatasetExecuteRequest):
    try:
        run_record = dataset_service.execute_dataset_run(
            project_id=payload.project_id,
            dataset_id=payload.dataset_id,
            target_model_id=payload.target_model_id,
            evaluation_mode=payload.evaluation_mode or "live",
            evaluation_focus=payload.evaluation_focus,
            inference_parameters=payload.inference_parameters
        )
        return run_record
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Dataset execution failed: {str(e)}")
