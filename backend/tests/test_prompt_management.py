import pytest
from fastapi import HTTPException

from backend.app.api.prompts import (
    activate_prompt_version,
    create_prompt,
    create_prompt_version,
    delete_prompt,
    diff_prompt_versions,
    get_prompt,
    get_prompt_taxonomy,
    list_prompt_versions,
    list_prompts,
    render_prompt_template,
    rollback_prompt_version,
    update_prompt_metadata,
)
from backend.app.core.security import RequestContext
from backend.app.schemas.prompt import (
    PromptCreate,
    PromptMetadataUpdate,
    PromptModelConfig,
    PromptRenderRequest,
    PromptRollbackRequest,
    PromptVariableDef,
    PromptVersionCreate,
)


def _ctx(tenant: str = "tenant-alpha", user: str = "alice") -> RequestContext:
    return RequestContext(tenant_id=tenant, user_id=user, auth_mode="header_or_token")


def test_prompt_creation_and_immutable_versioning():
    ctx = _ctx()
    # V1
    created = create_prompt(
        PromptCreate(
            name="AWS Lambda Explainer",
            description="Explains AWS Lambda concepts cleanly",
            content="Explain {{service_name}} for a {audience_level} engineer.",
            system_prompt="Be concise and accurate.",
            category="cloud-architecture",
            tags=["AWS", "Serverless", "aws"],
            folder="aws/compute",
            model_configuration=PromptModelConfig(
                target_model_id="meta/llama-3.1-8b-instruct",
                temperature=0.3,
                max_tokens=512,
            ),
            version_description="Initial baseline",
        ),
        ctx=ctx,
    )

    assert created.prompt_id.startswith("prm_")
    assert created.active_version_number == 1
    assert created.latest_version_number == 1
    assert created.tags == ["aws", "serverless"]  # normalized & deduplicated
    assert created.active_version is not None
    var_names = [v.name for v in created.active_version.variables]
    assert "service_name" in var_names
    assert "audience_level" in var_names

    # V2
    v2 = create_prompt_version(
        created.prompt_id,
        PromptVersionCreate(
            content="Explain {{service_name}} with practical examples for a {audience_level} engineer.",
            system_prompt="Be concise and include real examples.",
            version_description="Added practical examples",
            activate_immediately=True,
        ),
        ctx=ctx,
    )
    assert v2.version_number == 2
    assert v2.is_active is True

    # V3
    v3 = create_prompt_version(
        created.prompt_id,
        PromptVersionCreate(
            content="Explain {{service_name}} with architecture diagrams and {{language}} code examples.",
            system_prompt="Be concise and include real examples.",
            model_configuration=PromptModelConfig(
                target_model_id="meta/llama-3.1-70b-instruct",
                temperature=0.2,
                max_tokens=1024,
            ),
            version_description="Added architecture and code examples",
            activate_immediately=True,
        ),
        ctx=ctx,
    )
    assert v3.version_number == 3

    versions = list_prompt_versions(created.prompt_id, ctx=ctx)
    assert len(versions) == 3
    by_num = {v.version_number: v for v in versions}
    assert by_num[1].content == "Explain {{service_name}} for a {audience_level} engineer."
    assert by_num[2].content == "Explain {{service_name}} with practical examples for a {audience_level} engineer."
    assert by_num[1].is_active is False
    assert by_num[3].is_active is True


def test_prompt_diff_activation_and_rollback():
    ctx = _ctx(user="bob")
    p = create_prompt(
        PromptCreate(
            name="SQL Optimizer",
            content="Optimize this SQL query:\n{{sql_query}}\nReturn only SQL.",
            category="database",
            tags=["sql"],
            folder="data",
        ),
        ctx=ctx,
    )
    v1_id = p.active_version_id

    v2 = create_prompt_version(
        p.prompt_id,
        PromptVersionCreate(
            content="Optimize this {{dialect}} SQL query:\n{{sql_query}}\nReturn SQL and explain index choices.",
            version_description="Added dialect and index explanation",
            activate_immediately=True,
        ),
        ctx=ctx,
    )

    diff = diff_prompt_versions(p.prompt_id, from_version=1, to_version=2, ctx=ctx)
    assert diff.from_version == 1
    assert diff.to_version == 2
    assert "dialect" in diff.added_variables
    assert any(line.line_type == "added" for line in diff.lines)
    assert any(line.line_type == "removed" for line in diff.lines)
    assert "--- v1" in diff.unified_diff

    # Activate V1 directly
    activated_v1 = activate_prompt_version(p.prompt_id, v1_id, ctx=ctx)
    assert activated_v1.is_active is True
    fetched = get_prompt(p.prompt_id, ctx=ctx)
    assert fetched.active_version_number == 1

    # Rollback to V2 -> creates immutable V3 cloned from V2
    rolled = rollback_prompt_version(
        p.prompt_id,
        v2.version_id,
        PromptRollbackRequest(version_description="Restore dialect-aware SQL prompt", activate_immediately=True),
        ctx=ctx,
    )
    assert rolled.version_number == 3
    assert rolled.source == "rollback"
    assert rolled.parent_version_id == v2.version_id
    assert rolled.content == v2.content
    assert rolled.is_active is True


def test_prompt_render_and_metadata_update():
    ctx = _ctx()
    p = create_prompt(
        PromptCreate(
            name="Support Reply Template",
            content="Hello {{customer_name}}, regarding {{issue_id}}: {{resolution}}",
            variables=[
                PromptVariableDef(name="customer_name", required=True),
                PromptVariableDef(name="issue_id", required=True),
                PromptVariableDef(name="resolution", required=False, default_value="We are investigating."),
            ],
            category="support",
            tags=["crm"],
            folder="support",
        ),
        ctx=ctx,
    )

    # Render with default resolution and missing issue_id
    partial = render_prompt_template(
        p.prompt_id,
        PromptRenderRequest(variables={"customer_name": "Priya"}),
        ctx=ctx,
    )
    assert "Hello Priya" in partial.rendered_content
    assert "We are investigating." in partial.rendered_content
    assert partial.missing_variables == ["issue_id"]

    # Metadata update preserves versions
    updated = update_prompt_metadata(
        p.prompt_id,
        PromptMetadataUpdate(folder="support/tier-1", tags=["crm", "tier1"]),
        ctx=ctx,
    )
    assert updated.folder == "support/tier-1"
    assert updated.active_version_number == 1
    assert "tier1" in updated.tags


def test_prompt_delete_safeguard_and_tenant_isolation():
    ctx_a = _ctx(tenant="tenant-one", user="u1")
    ctx_b = _ctx(tenant="tenant-two", user="u2")

    p_a = create_prompt(
        PromptCreate(
            name="Isolated Prompt A",
            content="Secret prompt for {{client}}",
            folder="private",
            category="security",
            tags=["secret"],
        ),
        ctx=ctx_a,
    )

    # Tenant B cannot read or list Tenant A's prompt
    assert all(item.prompt_id != p_a.prompt_id for item in list_prompts(ctx=ctx_b))
    with pytest.raises(HTTPException) as exc_nf:
        get_prompt(p_a.prompt_id, ctx=ctx_b)
    assert exc_nf.value.status_code == 404

    # Add v2 so safeguard triggers on multi-version prompt
    create_prompt_version(
        p_a.prompt_id,
        PromptVersionCreate(content="Secret prompt v2 for {{client}}"),
        ctx=ctx_a,
    )

    # Safeguard blocks delete without force=True
    with pytest.raises(HTTPException) as exc_conflict:
        delete_prompt(p_a.prompt_id, force=False, ctx=ctx_a)
    assert exc_conflict.value.status_code == 409

    # Force soft-archives safely
    del_res = delete_prompt(p_a.prompt_id, force=True, ctx=ctx_a)
    assert del_res.deleted is True
    assert del_res.soft_deleted is True

    # No longer appears in active listing
    assert all(item.prompt_id != p_a.prompt_id for item in list_prompts(ctx=ctx_a))

    # Taxonomy reflects tenant A state cleanly
    tax = get_prompt_taxonomy(ctx=ctx_a)
    assert tax.total_prompts == 0
