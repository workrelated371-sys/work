import base64
import json
import logging
from typing import Optional
from fastapi import Header, HTTPException, status
from pydantic import BaseModel

logger = logging.getLogger(__name__)

DEFAULT_TENANT_ID = "default-tenant"
DEFAULT_USER_ID = "local-admin"


class RequestContext(BaseModel):
    """Execution context carrying tenant isolation and actor identity."""
    tenant_id: str = DEFAULT_TENANT_ID
    user_id: str = DEFAULT_USER_ID
    auth_mode: str = "local"


def _extract_user_from_bearer(authorization: Optional[str]) -> Optional[dict]:
    """
    Lightweight JWT payload reader for local/gateway Bearer tokens.
    If a gateway-validated JWT is supplied, extract `sub` and `tenant_id` claims.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    parts = token.split(".")
    if len(parts) < 2:
        return None
    try:
        payload_b64 = parts[1] + "=" * (-len(parts[1]) % 4)
        decoded = base64.urlsafe_b64decode(payload_b64.encode("utf-8"))
        claims = json.loads(decoded.decode("utf-8"))
        if isinstance(claims, dict):
            return claims
    except Exception:
        return None
    return None


def get_request_context(
    x_tenant_id: Optional[str] = Header(default=None, alias="X-Tenant-Id"),
    x_user_id: Optional[str] = Header(default=None, alias="X-User-Id"),
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
) -> RequestContext:
    """
    Resolves tenant and user identity for API endpoints.
    Preserves zero-friction local POC compatibility while enabling strict tenant isolation
    whenever `X-Tenant-Id`, `X-User-Id`, or Bearer claims are present.
    """
    claims = _extract_user_from_bearer(authorization) or {}

    tenant = (x_tenant_id or claims.get("tenant_id") or DEFAULT_TENANT_ID).strip()
    user = (x_user_id or claims.get("sub") or claims.get("user_id") or DEFAULT_USER_ID).strip()

    if not tenant:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tenant identifier."
        )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user identifier."
        )

    auth_mode = "header_or_token" if (x_tenant_id or x_user_id or authorization) else "local"
    return RequestContext(tenant_id=tenant, user_id=user, auth_mode=auth_mode)
