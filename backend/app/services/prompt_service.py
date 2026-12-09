import datetime
import difflib
import logging
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

from backend.app.repositories.prompt_repository import prompt_repository
from backend.app.schemas.prompt import (
    Prompt,
    PromptCreate,
    PromptDeleteResponse,
    PromptDiffLine,
    PromptDiffResponse,
    PromptMetadataUpdate,
    PromptModelConfig,
    PromptOptimizeVariantRequest,
    PromptOptimizeVariantResponse,
    PromptRenderRequest,
    PromptRenderResponse,
    PromptRollbackRequest,
    PromptTaxonomyResponse,
    PromptTestRunRequest,
    PromptTestRunResponse,
    PromptVariableDef,
    PromptVersion,
    PromptVersionCreate,
)
from backend.app.services.model_registry import model_registry

logger = logging.getLogger(__name__)

# Matches {{var_name}} and {var_name} identifiers starting with a letter (max 100 chars)
DOUBLE_BRACE_VAR_RE = re.compile(r"\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,99})\s*\}\}")
SINGLE_BRACE_VAR_RE = re.compile(r"(?<!\{)\{\s*([a-zA-Z][a-zA-Z0-9_]{0,99})\s*\}(?!\})")
INVALID_DOUBLE_BRACE_VAR_RE = re.compile(r"\{\{\s*([^}]+?)\s*\}\}")
MAX_PROMPT_VARIABLES = 20


class PromptConflictError(Exception):
    """Raised when a deletion or modification violates safety safeguards."""


class PromptService:
    @staticmethod
    def extract_variable_names(content: str, system_prompt: str = "", messages: Optional[List[Any]] = None) -> List[str]:
        msg_text = "\n".join(
            (m.content if hasattr(m, "content") else str(m.get("content", ""))) for m in (messages or [])
        )
        combined = f"{system_prompt or ''}\n{content or ''}\n{msg_text}"
        found: List[str] = []
        seen = set()
        for pattern in (DOUBLE_BRACE_VAR_RE, SINGLE_BRACE_VAR_RE):
            for match in pattern.findall(combined):
                if match not in seen:
                    seen.add(match)
                    found.append(match)
        return found

    @staticmethod
    def validate_placeholders(content: str, system_prompt: str = "", messages: Optional[List[Any]] = None) -> None:
        msg_text = "\n".join(
            (m.content if hasattr(m, "content") else str(m.get("content", ""))) for m in (messages or [])
        )
        combined = f"{system_prompt or ''}\n{content or ''}\n{msg_text}"
        valid_re = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]{0,99}$")
        for raw_token in INVALID_DOUBLE_BRACE_VAR_RE.findall(combined):
            if not valid_re.match(raw_token.strip()):
                raise ValueError(
                    f"Invalid variable '{{{{{raw_token}}}}}'. Variable names must start with a letter, "
                    "use only a-z, A-Z, 0-9, and _, and have up to 100 characters."
                )

    def merge_variables(
        self,
        content: str,
        system_prompt: str,
        provided_vars: List[PromptVariableDef],
        messages: Optional[List[Any]] = None,
    ) -> List[PromptVariableDef]:
        self.validate_placeholders(content, system_prompt, messages)
        by_name: Dict[str, PromptVariableDef] = {v.name: v for v in provided_vars}
        extracted_names = self.extract_variable_names(content, system_prompt, messages)
        merged: List[PromptVariableDef] = []
        seen = set()

        for name in extracted_names:
            seen.add(name)
            if name in by_name:
                merged.append(by_name[name])
            else:
                merged.append(PromptVariableDef(name=name, description="", required=True, var_type="string"))

        # Preserve any explicitly defined variable metadata even if temporarily unreferenced
        for var in provided_vars:
            if var.name not in seen:
                merged.append(var)

        if len(merged) > MAX_PROMPT_VARIABLES:
            raise ValueError(f"Maximum of {MAX_PROMPT_VARIABLES} variables exceeded (found {len(merged)}).")
        return merged

    @staticmethod
    def _validate_model_config(cfg: PromptModelConfig) -> None:
        if cfg.target_model_id:
            if not model_registry.get_model(cfg.target_model_id):
                raise ValueError(f"Target model '{cfg.target_model_id}' does not exist in model registry.")

    def _hydrate_version(self, doc: Dict[str, Any]) -> PromptVersion:
        summaries = prompt_repository.get_version_eval_summaries(
            doc["prompt_id"], doc["version_id"], doc["tenant_id"]
        )
        hydrated = dict(doc)
        hydrated["evaluation_results"] = summaries
        return PromptVersion(**hydrated)

    def _hydrate_prompt(self, doc: Dict[str, Any], include_active_version: bool = True) -> Prompt:
        hydrated = dict(doc)
        if include_active_version and doc.get("active_version_id"):
            v_doc = prompt_repository.get_version(doc["prompt_id"], doc["active_version_id"], doc["tenant_id"])
            if v_doc:
                hydrated["active_version"] = self._hydrate_version(v_doc)
        return Prompt(**hydrated)

    def create_prompt(self, payload: PromptCreate, tenant_id: str, actor: str) -> Prompt:
        self._validate_model_config(payload.model_configuration)

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        prompt_id = f"prm_{uuid.uuid4().hex[:12]}"
        version_id = f"prv_{uuid.uuid4().hex[:12]}"

        merged_vars = self.merge_variables(payload.content, payload.system_prompt or "", payload.variables, payload.messages)
        vars_dicts = [v.model_dump() for v in merged_vars]
        msgs_dicts = [m.model_dump() for m in payload.messages]

        version_doc = {
            "version_id": version_id,
            "prompt_id": prompt_id,
            "tenant_id": tenant_id,
            "version_number": 1,
            "content": payload.content,
            "system_prompt": payload.system_prompt or "",
            "messages": msgs_dicts,
            "variables": vars_dicts,
            "model_configuration": payload.model_configuration.model_dump(),
            "version_description": payload.version_description or "Initial version",
            "is_active": True,
            "parent_version_id": None,
            "source": "manual",
            "created_by": actor,
            "created_at": now_str,
        }

        prompt_doc = {
            "prompt_id": prompt_id,
            "tenant_id": tenant_id,
            "project_id": payload.project_id,
            "name": payload.name.strip(),
            "description": payload.description or "",
            "category": (payload.category or "general").strip().lower(),
            "tags": payload.tags,
            "folder": (payload.folder or "root").strip(),
            "is_template": payload.is_template,
            "active_version_id": version_id,
            "active_version_number": 1,
            "latest_version_number": 1,
            "is_deleted": False,
            "created_by": actor,
            "updated_by": actor,
            "created_at": now_str,
            "updated_at": now_str,
        }

        prompt_repository.insert_prompt(prompt_doc)
        prompt_repository.insert_version(version_doc)
        prompt_repository.replace_version_variables(prompt_id, version_id, tenant_id, vars_dicts)

        return self._hydrate_prompt(prompt_doc, include_active_version=True)

    def list_prompts(
        self,
        tenant_id: str,
        folder: Optional[str] = None,
        category: Optional[str] = None,
        tag: Optional[str] = None,
        project_id: Optional[str] = None,
        is_template: Optional[bool] = None,
        search: Optional[str] = None,
    ) -> List[Prompt]:
        docs = prompt_repository.list_prompts(
            tenant_id=tenant_id,
            folder=folder,
            category=category,
            tag=tag,
            project_id=project_id,
            is_template=is_template,
            search=search,
        )
        return [self._hydrate_prompt(d, include_active_version=True) for d in docs]

    def get_prompt(self, prompt_id: str, tenant_id: str) -> Prompt:
        doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")
        return self._hydrate_prompt(doc, include_active_version=True)

    def update_prompt_metadata(
        self,
        prompt_id: str,
        payload: PromptMetadataUpdate,
        tenant_id: str,
        actor: str,
    ) -> Prompt:
        existing = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not existing:
            raise ValueError(f"Prompt '{prompt_id}' not found.")

        updates: Dict[str, Any] = {}
        if payload.name is not None:
            updates["name"] = payload.name.strip()
        if payload.description is not None:
            updates["description"] = payload.description
        if payload.category is not None:
            updates["category"] = payload.category.strip().lower()
        if payload.tags is not None:
            cleaned = []
            seen = set()
            for t in payload.tags:
                tag = str(t).strip().lower()
                if tag and tag not in seen:
                    seen.add(tag)
                    cleaned.append(tag)
            updates["tags"] = cleaned
        if payload.folder is not None:
            updates["folder"] = payload.folder.strip() or "root"
        if payload.is_template is not None:
            updates["is_template"] = payload.is_template
        if payload.project_id is not None:
            updates["project_id"] = payload.project_id or None

        updates["updated_by"] = actor
        updates["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()

        updated = prompt_repository.update_prompt(prompt_id, tenant_id, updates)
        return self._hydrate_prompt(updated, include_active_version=True)

    def create_version(
        self,
        prompt_id: str,
        payload: PromptVersionCreate,
        tenant_id: str,
        actor: str,
    ) -> PromptVersion:
        prompt_doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")

        active_v = prompt_repository.get_version(prompt_id, prompt_doc["active_version_id"], tenant_id)
        model_cfg = payload.model_configuration or (
            PromptModelConfig(**active_v["model_configuration"]) if active_v else PromptModelConfig()
        )
        self._validate_model_config(model_cfg)

        existing_versions = prompt_repository.list_versions(prompt_id, tenant_id)
        max_num = max((v["version_number"] for v in existing_versions), default=0)
        next_num = max(prompt_doc.get("latest_version_number", 0), max_num) + 1

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        version_id = f"prv_{uuid.uuid4().hex[:12]}"

        merged_vars = self.merge_variables(payload.content, payload.system_prompt or "", payload.variables, payload.messages)
        vars_dicts = [v.model_dump() for v in merged_vars]
        msgs_dicts = [m.model_dump() for m in payload.messages]

        version_doc = {
            "version_id": version_id,
            "prompt_id": prompt_id,
            "tenant_id": tenant_id,
            "version_number": next_num,
            "content": payload.content,
            "system_prompt": payload.system_prompt or "",
            "messages": msgs_dicts,
            "variables": vars_dicts,
            "model_configuration": model_cfg.model_dump(),
            "version_description": payload.version_description or f"Version {next_num}",
            "is_active": False,
            "parent_version_id": payload.parent_version_id or prompt_doc.get("active_version_id"),
            "source": payload.source or "manual",
            "created_by": actor,
            "created_at": now_str,
        }

        prompt_repository.insert_version(version_doc)
        prompt_repository.replace_version_variables(prompt_id, version_id, tenant_id, vars_dicts)

        prompt_repository.update_prompt(
            prompt_id,
            tenant_id,
            {"latest_version_number": next_num, "updated_by": actor, "updated_at": now_str},
        )

        if payload.activate_immediately:
            prompt_repository.set_active_version(prompt_id, version_id, next_num, tenant_id, actor, now_str)
            version_doc["is_active"] = True

        return self._hydrate_version(version_doc)

    def list_versions(self, prompt_id: str, tenant_id: str) -> List[PromptVersion]:
        prompt_doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")
        versions = prompt_repository.list_versions(prompt_id, tenant_id)
        return [self._hydrate_version(v) for v in versions]

    def get_version(self, prompt_id: str, version_id: str, tenant_id: str) -> PromptVersion:
        v_doc = prompt_repository.get_version(prompt_id, version_id, tenant_id)
        if not v_doc:
            raise ValueError(f"Prompt version '{version_id}' not found for prompt '{prompt_id}'.")
        return self._hydrate_version(v_doc)

    def activate_version(self, prompt_id: str, version_id: str, tenant_id: str, actor: str) -> PromptVersion:
        prompt_doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")
        v_doc = prompt_repository.get_version(prompt_id, version_id, tenant_id)
        if not v_doc:
            raise ValueError(f"Version '{version_id}' not found.")

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        prompt_repository.set_active_version(prompt_id, version_id, v_doc["version_number"], tenant_id, actor, now_str)
        updated_v = prompt_repository.get_version(prompt_id, version_id, tenant_id)
        return self._hydrate_version(updated_v)

    def rollback_version(
        self,
        prompt_id: str,
        target_version_id: str,
        payload: PromptRollbackRequest,
        tenant_id: str,
        actor: str,
    ) -> PromptVersion:
        """
        Restores a historical version by creating a NEW immutable version cloned from the target snapshot.
        Never mutates or erases intermediate versions.
        """
        target_v = prompt_repository.get_version(prompt_id, target_version_id, tenant_id)
        if not target_v:
            raise ValueError(f"Target version '{target_version_id}' not found.")

        desc = payload.version_description or f"Restored from v{target_v['version_number']}"
        new_version_req = PromptVersionCreate(
            content=target_v["content"],
            system_prompt=target_v.get("system_prompt", ""),
            messages=target_v.get("messages", []),
            variables=[PromptVariableDef(**v) for v in target_v.get("variables", [])],
            model_configuration=PromptModelConfig(**target_v.get("model_configuration", {})),
            version_description=desc,
            activate_immediately=payload.activate_immediately,
            source="rollback",
            parent_version_id=target_version_id,
        )
        return self.create_version(prompt_id, new_version_req, tenant_id, actor)

    def diff_versions(
        self,
        prompt_id: str,
        from_version: int,
        to_version: int,
        tenant_id: str,
    ) -> PromptDiffResponse:
        prompt_doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")

        v_from = prompt_repository.get_version_by_number(prompt_id, from_version, tenant_id)
        v_to = prompt_repository.get_version_by_number(prompt_id, to_version, tenant_id)
        if not v_from:
            raise ValueError(f"Version v{from_version} not found.")
        if not v_to:
            raise ValueError(f"Version v{to_version} not found.")

        left_lines = v_from["content"].splitlines()
        right_lines = v_to["content"].splitlines()

        unified = "\n".join(
            difflib.unified_diff(
                left_lines,
                right_lines,
                fromfile=f"v{from_version}",
                tofile=f"v{to_version}",
                lineterm="",
            )
        )

        diff_lines: List[PromptDiffLine] = []
        matcher = difflib.SequenceMatcher(None, left_lines, right_lines)
        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            if tag == "equal":
                for idx in range(i2 - i1):
                    diff_lines.append(
                        PromptDiffLine(
                            line_type="context",
                            left_line_no=i1 + idx + 1,
                            right_line_no=j1 + idx + 1,
                            content=left_lines[i1 + idx],
                        )
                    )
            elif tag in ("replace", "delete"):
                for idx in range(i1, i2):
                    diff_lines.append(
                        PromptDiffLine(
                            line_type="removed",
                            left_line_no=idx + 1,
                            right_line_no=None,
                            content=left_lines[idx],
                        )
                    )
                if tag == "replace":
                    for idx in range(j1, j2):
                        diff_lines.append(
                            PromptDiffLine(
                                line_type="added",
                                left_line_no=None,
                                right_line_no=idx + 1,
                                content=right_lines[idx],
                            )
                        )
            elif tag == "insert":
                for idx in range(j1, j2):
                    diff_lines.append(
                        PromptDiffLine(
                            line_type="added",
                            left_line_no=None,
                            right_line_no=idx + 1,
                            content=right_lines[idx],
                        )
                    )

        vars_from = {v["name"] for v in v_from.get("variables", [])}
        vars_to = {v["name"] for v in v_to.get("variables", [])}
        added_vars = sorted(vars_to - vars_from)
        removed_vars = sorted(vars_from - vars_to)

        from_sys = v_from.get("system_prompt", "")
        to_sys = v_to.get("system_prompt", "")
        from_cfg = v_from.get("model_configuration", {})
        to_cfg = v_to.get("model_configuration", {})

        return PromptDiffResponse(
            prompt_id=prompt_id,
            from_version=from_version,
            to_version=to_version,
            from_version_id=v_from["version_id"],
            to_version_id=v_to["version_id"],
            unified_diff=unified,
            lines=diff_lines,
            system_prompt_changed=(from_sys != to_sys),
            from_system_prompt=from_sys,
            to_system_prompt=to_sys,
            added_variables=added_vars,
            removed_variables=removed_vars,
            model_config_changed=(from_cfg != to_cfg),
            from_model_config=PromptModelConfig(**from_cfg) if from_cfg else None,
            to_model_config=PromptModelConfig(**to_cfg) if to_cfg else None,
        )

    def render_prompt(
        self,
        prompt_id: str,
        payload: PromptRenderRequest,
        tenant_id: str,
    ) -> PromptRenderResponse:
        prompt_doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")

        version_id = payload.version_id or prompt_doc["active_version_id"]
        v_doc = prompt_repository.get_version(prompt_id, version_id, tenant_id)
        if not v_doc:
            raise ValueError(f"Version '{version_id}' not found.")

        resolved_values: Dict[str, str] = {}
        missing: List[str] = []

        for var_def in v_doc.get("variables", []):
            name = var_def["name"]
            if name in payload.variables and payload.variables[name] is not None and str(payload.variables[name]) != "":
                resolved_values[name] = str(payload.variables[name])
            elif var_def.get("default_value") is not None and str(var_def.get("default_value")) != "":
                resolved_values[name] = str(var_def["default_value"])
            elif var_def.get("required", True):
                missing.append(name)

        def _substitute(template_text: str) -> str:
            if not template_text:
                return ""
            out = DOUBLE_BRACE_VAR_RE.sub(
                lambda m: resolved_values.get(m.group(1), m.group(0)),
                template_text,
            )
            out = SINGLE_BRACE_VAR_RE.sub(
                lambda m: resolved_values.get(m.group(1), m.group(0)),
                out,
            )
            return out

        return PromptRenderResponse(
            prompt_id=prompt_id,
            version_id=version_id,
            version_number=v_doc["version_number"],
            rendered_content=_substitute(v_doc["content"]),
            rendered_system_prompt=_substitute(v_doc.get("system_prompt", "")),
            missing_variables=missing,
        )

    def delete_prompt(
        self,
        prompt_id: str,
        tenant_id: str,
        actor: str,
        force: bool = False,
    ) -> PromptDeleteResponse:
        prompt_doc = prompt_repository.get_prompt(prompt_id, tenant_id)
        if not prompt_doc:
            raise ValueError(f"Prompt '{prompt_id}' not found.")

        refs = prompt_repository.count_prompt_references(prompt_id, tenant_id)
        total_refs = refs["prompt_evaluations"] + refs["optimization_jobs"]
        version_count = len(prompt_repository.list_versions(prompt_id, tenant_id))

        if not force and (total_refs > 0 or version_count > 1):
            reasons = []
            if total_refs > 0:
                reasons.append(f"{refs['prompt_evaluations']} evaluation(s) and {refs['optimization_jobs']} optimization job(s)")
            if version_count > 1:
                reasons.append(f"{version_count} immutable versions")
            raise PromptConflictError(
                f"Safeguard blocked deletion: prompt has {' and '.join(reasons)}. Pass force=true to archive it safely."
            )

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        if total_refs > 0 or version_count > 1:
            prompt_repository.soft_delete_prompt(prompt_id, tenant_id, actor, now_str)
            return PromptDeleteResponse(
                prompt_id=prompt_id,
                deleted=True,
                soft_deleted=True,
                message="Prompt archived (soft-deleted) to preserve historical version and evaluation integrity.",
            )

        prompt_repository.hard_delete_prompt(prompt_id, tenant_id)
        return PromptDeleteResponse(
            prompt_id=prompt_id,
            deleted=True,
            soft_deleted=False,
            message="Unused prompt permanently deleted.",
        )

    def get_taxonomy(self, tenant_id: str) -> PromptTaxonomyResponse:
        docs = prompt_repository.list_prompts(tenant_id=tenant_id)
        folders = sorted({d.get("folder", "root") for d in docs if d.get("folder")})
        categories = sorted({d.get("category", "general") for d in docs if d.get("category")})
        tags = sorted({t for d in docs for t in d.get("tags", []) if t})
        total_versions = prompt_repository.count_versions_for_tenant(tenant_id)
        return PromptTaxonomyResponse(
            folders=folders,
            categories=categories,
            tags=tags,
            total_prompts=len(docs),
            total_versions=total_versions,
        )

    @staticmethod
    def _substitute_variables(template_text: str, variables: Dict[str, Any]) -> str:
        if not template_text:
            return ""
        vals = {str(k): str(v) for k, v in (variables or {}).items() if v is not None}
        out = DOUBLE_BRACE_VAR_RE.sub(lambda m: vals.get(m.group(1), m.group(0)), template_text)
        out = SINGLE_BRACE_VAR_RE.sub(lambda m: vals.get(m.group(1), m.group(0)), out)
        return out

    def test_run_prompt(self, payload: PromptTestRunRequest) -> PromptTestRunResponse:
        from backend.app.providers.bedrock_provider import BedrockProvider

        rendered_sys = self._substitute_variables(payload.system_prompt or "", payload.variables)
        rendered_content = self._substitute_variables(payload.content, payload.variables)
        extra_msgs = [
            f"{m.role.upper()}: {self._substitute_variables(m.content, payload.variables)}"
            for m in payload.messages
        ]
        full_prompt = rendered_content if not extra_msgs else rendered_content + "\n\n" + "\n".join(extra_msgs)

        bedrock = BedrockProvider()
        use_live = (not payload.demo_mode) and bedrock.is_configured()
        if use_live:
            resp = bedrock.generate(
                prompt=full_prompt,
                system_prompt=rendered_sys,
                model_id=payload.target_model_id,
                inference_params={
                    "temperature": payload.temperature,
                    "top_p": payload.top_p,
                    "max_tokens": payload.max_tokens,
                    "stop_sequences": payload.stop_sequences,
                },
            )
            in_tok = resp.input_tokens or max(12, len(full_prompt.split()) * 2)
            out_tok = resp.output_tokens or max(20, len(resp.content.split()) * 2)
            return PromptTestRunResponse(
                rendered_prompt=full_prompt,
                rendered_system_prompt=rendered_sys,
                output=resp.content,
                model_id=payload.target_model_id,
                latency_ms=round(float(resp.latency_ms or 320.0), 1),
                input_tokens=in_tok,
                output_tokens=out_tok,
                total_cost_usd=round((in_tok + out_tok) * 0.0000004, 6),
                execution_mode="live_bedrock",
            )

        topic_hint = ""
        for k, v in (payload.variables or {}).items():
            if v:
                topic_hint += f"{k}: {v}; "
        sim_out = (
            f"Response from {payload.target_model_id} (temp={payload.temperature}, top_p={payload.top_p}, max_tokens={payload.max_tokens}):\n\n"
            f"Summary based on your prompt"
            + (f" ({topic_hint.strip('; ')})" if topic_hint else "")
            + ":\n"
            "• Core Concept: Addresses the requested instruction directly with clear structure and factual accuracy.\n"
            "• Key Components: Highlights practical applications, safeguards, and measurable criteria aligned with your instructions.\n"
            "• Constraints Respected: Kept within token limits and formatted concisely."
        )
        in_tok = max(16, len(full_prompt.split()) * 2)
        out_tok = max(48, min(payload.max_tokens, len(sim_out.split()) * 2))
        return PromptTestRunResponse(
            rendered_prompt=full_prompt,
            rendered_system_prompt=rendered_sys,
            output=sim_out,
            model_id=payload.target_model_id,
            latency_ms=245.0,
            input_tokens=in_tok,
            output_tokens=out_tok,
            total_cost_usd=round((in_tok + out_tok) * 0.0000003, 6),
            execution_mode="simulated",
        )

    def optimize_prompt_variant(self, payload: PromptOptimizeVariantRequest) -> PromptOptimizeVariantResponse:
        from backend.app.providers.bedrock_provider import BedrockProvider

        bedrock = BedrockProvider()
        use_live = (not payload.demo_mode) and bedrock.is_configured()
        var_names = self.extract_variable_names(payload.content, payload.system_prompt or "")
        var_block = ", ".join(f"{{{{{v}}}}}" for v in var_names) if var_names else "None"

        if use_live:
            native = bedrock.optimize_prompt_native(payload.content, payload.target_model_id)
            if native:
                return PromptOptimizeVariantResponse(
                    optimized_content=native,
                    optimized_system_prompt=payload.system_prompt or "",
                    improvements=[
                        f"Optimized via Amazon Bedrock optimize_prompt for {payload.target_model_id}",
                        f"Preserved variables: {var_block}",
                    ],
                    optimizer_engine="AWS Bedrock Native optimize_prompt",
                )

        body = payload.content.strip()
        first_var = f"{{{{{var_names[0]}}}}}" if var_names else "{{topic}}"
        optimized = (
            f"## Instruction\n"
            f"Your task is to fulfill the request below with high accuracy, clarity, and minimal filler.\n\n"
            + (f"## Input Variable\n{first_var}\n\n" if var_names else "")
            + f"## Original Task\n{body}\n\n"
            "## Guidelines\n"
            "1. **Identify Core Elements**: Extract the 3-5 most critical points directly relevant to the input.\n"
            "2. **Maintain Clarity & Conciseness**: Use clear, accessible language and avoid repetition or preamble.\n"
            "3. **Ensure Grounding & Accuracy**: State only verified facts; never fabricate details.\n\n"
            "## Output Format Requirements\n"
            "- Present a well-structured paragraph or concise bullet points.\n"
            "- Do NOT include introductory filler phrases or concluding remarks.\n\n"
            "Begin your response now:"
        )
        opt_sys = (
            (payload.system_prompt or "").strip()
            + ("\n" if (payload.system_prompt or "").strip() else "")
            + "Follow all guidelines strictly and produce concise, verified output."
        )
        return PromptOptimizeVariantResponse(
            optimized_content=optimized,
            optimized_system_prompt=opt_sys,
            improvements=[
                "Restructured prompt into explicit ## Instruction, ## Guidelines, and ## Output Format sections",
                f"Preserved all prompt variables ({var_block})",
                "Added concise output formatting and anti-filler rules",
            ],
            optimizer_engine="Bedrock Studio Variant Optimizer (Demo Mode)" if payload.demo_mode else "Bedrock Studio Variant Optimizer",
        )


prompt_service = PromptService()
