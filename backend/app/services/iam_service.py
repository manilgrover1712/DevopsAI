from __future__ import annotations

import json
import time
import urllib.parse
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

import boto3
from botocore.exceptions import ClientError

from app.services.aws_session import build_boto3_session, verify_session

IAM_REGION = "us-east-1"
_SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "info": 3}


@dataclass
class _UnusedService:
    service: str
    permission_scope: str
    last_accessed_days_ago: Optional[int]
    policy_name: str


@dataclass
class _RoleFinding:
    role_name: str
    role_arn: str
    role_last_used_days_ago: Optional[int]
    severity: str
    unused_services: List[_UnusedService] = field(default_factory=list)


def _get_iam_client(session: boto3.Session):
    return session.client("iam", region_name=IAM_REGION)


def _list_roles(iam_client, max_roles: int) -> List[dict]:
    roles: List[dict] = []
    paginator = iam_client.get_paginator("list_roles")
    for page in paginator.paginate():
        roles.extend(page.get("Roles", []))
        if len(roles) >= max_roles:
            break
    return roles[:max_roles]


def _decode_policy_document(doc) -> dict:
    if isinstance(doc, str):
        return json.loads(urllib.parse.unquote(doc))
    return doc


def _collect_policy_documents(iam_client, role_name: str) -> List[Tuple[str, dict]]:
    docs: List[Tuple[str, dict]] = []

    try:
        managed = iam_client.list_attached_role_policies(RoleName=role_name)
        for p in managed.get("AttachedPolicies", []):
            try:
                policy_meta = iam_client.get_policy(PolicyArn=p["PolicyArn"])
                version_id = policy_meta["Policy"]["DefaultVersionId"]
                version = iam_client.get_policy_version(
                    PolicyArn=p["PolicyArn"], VersionId=version_id
                )
                doc = _decode_policy_document(version["PolicyVersion"]["Document"])
                docs.append((p["PolicyName"], doc))
            except ClientError:
                pass
    except ClientError:
        pass

    try:
        inline = iam_client.list_role_policies(RoleName=role_name)
        for policy_name in inline.get("PolicyNames", []):
            try:
                resp = iam_client.get_role_policy(RoleName=role_name, PolicyName=policy_name)
                doc = _decode_policy_document(resp["PolicyDocument"])
                docs.append((policy_name, doc))
            except ClientError:
                pass
    except ClientError:
        pass

    return docs


def _extract_overpermissive_grants(policy_docs: List[Tuple[str, dict]]) -> List[Tuple[str, str]]:
    """Return [(service_key, policy_name)] for wildcard/full-service grants."""
    seen: Dict[str, str] = {}

    for policy_name, doc in policy_docs:
        for stmt in doc.get("Statement", []):
            if stmt.get("Effect") != "Allow":
                continue
            if stmt.get("Condition"):
                continue
            actions = stmt.get("Action", [])
            if isinstance(actions, str):
                actions = [actions]
            for action in actions:
                action = action.strip()
                if action == "*":
                    if "*" not in seen:
                        seen["*"] = policy_name
                elif action.endswith(":*"):
                    svc = action.split(":")[0].lower()
                    if svc not in seen:
                        seen[svc] = policy_name

    return list(seen.items())


def _generate_access_details_batch(iam_client, role_arns: List[str]) -> Dict[str, str]:
    job_map: Dict[str, str] = {}
    for i in range(0, len(role_arns), 10):
        batch = role_arns[i : i + 10]
        for arn in batch:
            try:
                resp = iam_client.generate_service_last_accessed_details(Arn=arn)
                job_map[arn] = resp["JobId"]
            except ClientError:
                pass
    return job_map


def _poll_access_details(iam_client, job_map: Dict[str, str]) -> Dict[str, List[dict]]:
    results: Dict[str, List[dict]] = {}
    remaining = dict(job_map)

    for _ in range(3):
        still_pending: Dict[str, str] = {}
        for arn, job_id in remaining.items():
            try:
                resp = iam_client.get_service_last_accessed_details(JobId=job_id)
                status = resp.get("JobStatus")
                if status == "COMPLETED":
                    results[arn] = resp.get("ServicesLastAccessed", [])
                elif status == "FAILED":
                    results[arn] = []
                else:
                    still_pending[arn] = job_id
            except ClientError:
                results[arn] = []
        remaining = still_pending
        if not remaining:
            break
        time.sleep(2)

    for arn in remaining:
        results[arn] = []
    return results


def _days_ago(dt: Optional[datetime]) -> Optional[int]:
    if not dt:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return max(0, (datetime.now(timezone.utc) - dt).days)


def _classify_severity(service_key: str, last_accessed_days_ago: Optional[int], unused_days: int) -> str:
    if service_key in ("*", "iam"):
        return "critical"
    if last_accessed_days_ago is None or last_accessed_days_ago > unused_days:
        return "high"
    if last_accessed_days_ago > 31:
        return "medium"
    return "info"


def _highest_severity(severities: List[str]) -> str:
    return min(severities, key=lambda s: _SEVERITY_ORDER.get(s, 99))


def analyze_iam_roles(
    *,
    profile_name: Optional[str] = None,
    aws_access_key_id: Optional[str] = None,
    aws_secret_access_key: Optional[str] = None,
    aws_session_token: Optional[str] = None,
    region: str = "us-east-1",
    unused_days: int = 90,
    max_roles: int = 50,
) -> Tuple[List[_RoleFinding], int, Optional[str]]:
    session = build_boto3_session(
        profile_name=profile_name,
        aws_access_key_id=aws_access_key_id,
        aws_secret_access_key=aws_secret_access_key,
        aws_session_token=aws_session_token,
        region=region,
    )
    ok, err = verify_session(session)
    if not ok:
        return [], 0, err

    iam = _get_iam_client(session)

    try:
        roles = _list_roles(iam, max_roles)
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "")
        if code in ("AccessDenied", "AccessDeniedException"):
            return [], 0, "IAM access denied — ensure iam:ListRoles and iam:GetRole permissions are attached"
        return [], 0, str(e)

    if not roles:
        return [], 0, None

    # Collect last-used dates
    role_last_used: Dict[str, Optional[datetime]] = {}
    for role in roles:
        last_used = role.get("RoleLastUsed", {})
        role_last_used[role["Arn"]] = last_used.get("LastUsedDate")

    # Collect policy documents and find over-permissive grants
    role_grants: Dict[str, List[Tuple[str, str]]] = {}
    for role in roles:
        docs = _collect_policy_documents(iam, role["RoleName"])
        grants = _extract_overpermissive_grants(docs)
        if grants:
            role_grants[role["Arn"]] = grants

    if not role_grants:
        return [], len(roles), None

    # Generate and poll service last-accessed jobs for roles with overpermissive grants
    job_map = _generate_access_details_batch(iam, list(role_grants.keys()))
    access_data = _poll_access_details(iam, job_map)

    # Build service last-accessed lookup: {role_arn: {service_namespace: last_used_date}}
    svc_last_accessed: Dict[str, Dict[str, Optional[datetime]]] = {}
    for arn, services in access_data.items():
        svc_map: Dict[str, Optional[datetime]] = {}
        for svc in services:
            ns = svc.get("ServiceNamespace", "").lower()
            svc_map[ns] = svc.get("LastAuthenticated")
        svc_last_accessed[arn] = svc_map

    findings: List[_RoleFinding] = []

    for role in roles:
        arn = role["Arn"]
        grants = role_grants.get(arn)
        if not grants:
            continue

        svc_map = svc_last_accessed.get(arn, {})
        role_last_used_days = _days_ago(role_last_used.get(arn))
        unused_svcs: List[_UnusedService] = []

        for service_key, policy_name in grants:
            if service_key == "*":
                # For wildcard, use most recently accessed service as last_accessed
                dates = [d for d in svc_map.values() if d]
                if dates:
                    most_recent = max(dates)
                    days_ago_val = _days_ago(most_recent)
                else:
                    days_ago_val = None
                permission_scope = "*"
            else:
                days_ago_val = _days_ago(svc_map.get(service_key))
                permission_scope = f"{service_key}:*"

            # Only create a finding if the permission is actually unused
            if days_ago_val is None or days_ago_val > unused_days:
                severity = _classify_severity(service_key, days_ago_val, unused_days)
                unused_svcs.append(_UnusedService(
                    service=service_key,
                    permission_scope=permission_scope,
                    last_accessed_days_ago=days_ago_val,
                    policy_name=policy_name,
                ))

        if unused_svcs:
            overall_severity = _highest_severity([s_svc.service for s_svc in unused_svcs]
                                                  and [_classify_severity(s.service, s.last_accessed_days_ago, unused_days)
                                                       for s in unused_svcs])
            findings.append(_RoleFinding(
                role_name=role["RoleName"],
                role_arn=arn,
                role_last_used_days_ago=role_last_used_days,
                severity=overall_severity,
                unused_services=unused_svcs,
            ))

    findings.sort(key=lambda f: _SEVERITY_ORDER.get(f.severity, 99))
    return findings, len(roles), None
