from typing import Annotated, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.core.security import RequestContext, get_request_context
from backend.app.schemas.prompt import (
    Prompt,
    PromptCreate,
    PromptDeleteResponse,
    PromptDiffResponse,
    PromptMetadataUpdate,
    PromptOptimizeVariantRequest,
    PromptOptimizeVariantResponse,
    PromptRenderRequest,
    PromptRenderResponse,
    PromptRollbackRequest,
    PromptTaxonomyResponse,
    PromptTestRunRequest,
    PromptTestRunResponse,
    PromptVersion,
    PromptVersionCreate,
)
from backend.app.services.prompt_service import PromptConflictError, prompt_service

router = APIRouter(prefix="/prompts", tags=["prompts"])


@router.get("/taxonomy", response_model=PromptTaxonomyResponse)
def get_prompt_taxonomy(ctx: RequestContext = Depends(get_request_context)):
    """Return distinct folders, categories, tags, and totals for the current tenant."""
    return prompt_service.get_taxonomy(ctx.tenant_id)


@router.post("/test-run", response_model=PromptTestRunResponse)
def test_run_prompt(payload: PromptTestRunRequest):
    """Run a single prompt with variable substitution in the Prompt Builder Test Window."""
    try:
        return prompt_service.test_run_prompt(payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/optimize-variant", response_model=PromptOptimizeVariantResponse)
def optimize_prompt_variant(payload: PromptOptimizeVariantRequest):
    """Generate an optimized prompt variant preserving {{variable}} placeholders."""
    try:
        return prompt_service.optimize_prompt_variant(payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("", response_model=List[Prompt])
def list_prompts(
    folder: Annotated[Optional[str], Query(description="Filter by folder")] = None,
    category: Annotated[Optional[str], Query(description="Filter by category")] = None,
    tag: Annotated[Optional[str], Query(description="Filter by tag")] = None,
    project_id: Annotated[Optional[str], Query(description="Filter by associated project ID")] = None,
    is_template: Annotated[Optional[bool], Query(description="Filter templates vs standalone prompts")] = None,
    search: Annotated[Optional[str], Query(description="Keyword search across name, description, tags, and active content")] = None,
    ctx: RequestContext = Depends(get_request_context),
):
    """List saved prompts with optional taxonomy and keyword filtering."""
    return prompt_service.list_prompts(
        tenant_id=ctx.tenant_id,
        folder=folder,
        category=category,
        tag=tag,
        project_id=project_id,
        is_template=is_template,
        search=search,
    )


@router.post("", response_model=Prompt, status_code=status.HTTP_201_CREATED)
def create_prompt(
    payload: PromptCreate,
    ctx: RequestContext = Depends(get_request_context),
):
    """Create a new prompt along with immutable Version 1 (v1) and extracted variables."""
    try:
        return prompt_service.create_prompt(payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.get("/{prompt_id}", response_model=Prompt)
def get_prompt(
    prompt_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    """Retrieve prompt metadata along with its currently active version."""
    try:
        return prompt_service.get_prompt(prompt_id, tenant_id=ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.put("/{prompt_id}", response_model=Prompt)
def update_prompt_metadata(
    prompt_id: str,
    payload: PromptMetadataUpdate,
    ctx: RequestContext = Depends(get_request_context),
):
    """Update organizational metadata (folder, tags, category, name) without mutating historical versions."""
    try:
        return prompt_service.update_prompt_metadata(prompt_id, payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.delete("/{prompt_id}", response_model=PromptDeleteResponse)
def delete_prompt(
    prompt_id: str,
    force: Annotated[bool, Query(description="Bypass safeguards to soft-archive a prompt with history or references")] = False,
    ctx: RequestContext = Depends(get_request_context),
):
    """Delete or safely archive a prompt. Safeguards prevent accidental loss of evaluated or multi-version prompts."""
    try:
        return prompt_service.delete_prompt(prompt_id, tenant_id=ctx.tenant_id, actor=ctx.user_id, force=force)
    except PromptConflictError as ce:
        raise HTTPException(status_code=409, detail=str(ce))
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.get("/{prompt_id}/versions", response_model=List[PromptVersion])
def list_prompt_versions(
    prompt_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    """List all immutable versions for a prompt, newest first."""
    try:
        return prompt_service.list_versions(prompt_id, tenant_id=ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/{prompt_id}/versions", response_model=PromptVersion, status_code=status.HTTP_201_CREATED)
def create_prompt_version(
    prompt_id: str,
    payload: PromptVersionCreate,
    ctx: RequestContext = Depends(get_request_context),
):
    """Create a brand-new immutable version (vN+1) for a prompt. Historical versions are never overwritten."""
    try:
        return prompt_service.create_version(prompt_id, payload, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ValueError as ve:
        msg = str(ve)
        code = 404 if "not found" in msg.lower() else 400
        raise HTTPException(status_code=code, detail=msg)


@router.get("/{prompt_id}/versions/{version_id}", response_model=PromptVersion)
def get_prompt_version(
    prompt_id: str,
    version_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    """Retrieve a specific immutable prompt version."""
    try:
        return prompt_service.get_version(prompt_id, version_id, tenant_id=ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/{prompt_id}/versions/{version_id}/activate", response_model=PromptVersion)
def activate_prompt_version(
    prompt_id: str,
    version_id: str,
    ctx: RequestContext = Depends(get_request_context),
):
    """Mark an existing immutable version as the active production version."""
    try:
        return prompt_service.activate_version(prompt_id, version_id, tenant_id=ctx.tenant_id, actor=ctx.user_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/{prompt_id}/versions/{version_id}/rollback", response_model=PromptVersion, status_code=status.HTTP_201_CREATED)
def rollback_prompt_version(
    prompt_id: str,
    version_id: str,
    payload: Optional[PromptRollbackRequest] = None,
    ctx: RequestContext = Depends(get_request_context),
):
    """Restore a historical version by creating a new immutable version cloned from its snapshot."""
    try:
        return prompt_service.rollback_version(
            prompt_id,
            version_id,
            payload or PromptRollbackRequest(),
            tenant_id=ctx.tenant_id,
            actor=ctx.user_id,
        )
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.get("/{prompt_id}/diff", response_model=PromptDiffResponse)
def diff_prompt_versions(
    prompt_id: str,
    from_version: Annotated[int, Query(ge=1, description="Source version number")],
    to_version: Annotated[int, Query(ge=1, description="Target version number")],
    ctx: RequestContext = Depends(get_request_context),
):
    """Compare two versions of a prompt and return line-level diff and metadata deltas."""
    try:
        return prompt_service.diff_versions(prompt_id, from_version, to_version, tenant_id=ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))


@router.post("/{prompt_id}/render", response_model=PromptRenderResponse)
def render_prompt_template(
    prompt_id: str,
    payload: PromptRenderRequest,
    ctx: RequestContext = Depends(get_request_context),
):
    """Preview variable substitution on the active or specified prompt version."""
    try:
        return prompt_service.render_prompt(prompt_id, payload, tenant_id=ctx.tenant_id)
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
