from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import List, Optional

import boto3
from botocore.exceptions import ClientError

from app.services.aws_session import build_boto3_session, verify_session

# Rough monthly USD estimates for MVP heuristics
EBS_GB_MONTHLY = 0.10
STOPPED_EC2_MONTHLY = 15.0
STOPPED_RDS_MONTHLY = 25.0


@dataclass
class CostFinding:
    service: str
    resource_id: str
    resource_type: str
    region: str
    finding_type: str
    estimated_monthly_cost: float
    optimization_recommendation: str
    savings_estimate: float


def _scan_ec2(session: boto3.Session, region: str) -> List[CostFinding]:
    findings: List[CostFinding] = []
    ec2 = session.client("ec2", region_name=region)
    try:
        paginator = ec2.get_paginator("describe_instances")
        for page in paginator.paginate():
            for reservation in page.get("Reservations", []):
                for inst in reservation.get("Instances", []):
                    state = inst.get("State", {}).get("Name", "")
                    if state != "stopped":
                        continue
                    iid = inst.get("InstanceId", "unknown")
                    itype = inst.get("InstanceType", "unknown")
                    findings.append(
                        CostFinding(
                            service="EC2",
                            resource_id=iid,
                            resource_type=itype,
                            region=region,
                            finding_type="stopped_instance",
                            estimated_monthly_cost=STOPPED_EC2_MONTHLY,
                            optimization_recommendation=(
                                f"Terminate or snapshot and terminate stopped instance `{iid}` "
                                f"({itype}) if no longer needed."
                            ),
                            savings_estimate=STOPPED_EC2_MONTHLY,
                        )
                    )
    except ClientError:
        pass
    return findings


def _scan_ebs(session: boto3.Session, region: str) -> List[CostFinding]:
    findings: List[CostFinding] = []
    ec2 = session.client("ec2", region_name=region)
    try:
        paginator = ec2.get_paginator("describe_volumes")
        for page in paginator.paginate(Filters=[{"Name": "status", "Values": ["available"]}]):
            for vol in page.get("Volumes", []):
                vid = vol.get("VolumeId", "unknown")
                size = vol.get("Size", 0)
                monthly = round(size * EBS_GB_MONTHLY, 2)
                findings.append(
                    CostFinding(
                        service="EBS",
                        resource_id=vid,
                        resource_type=f"{size}GB",
                        region=region,
                        finding_type="unattached_volume",
                        estimated_monthly_cost=monthly,
                        optimization_recommendation=(
                            f"Delete unattached EBS volume `{vid}` ({size} GB) or attach it to an instance."
                        ),
                        savings_estimate=monthly,
                    )
                )
    except ClientError:
        pass
    return findings


def _scan_rds(session: boto3.Session, region: str) -> List[CostFinding]:
    findings: List[CostFinding] = []
    rds = session.client("rds", region_name=region)
    try:
        paginator = rds.get_paginator("describe_db_instances")
        for page in paginator.paginate():
            for db in page.get("DBInstances", []):
                status = db.get("DBInstanceStatus", "")
                if status != "stopped":
                    continue
                db_id = db.get("DBInstanceIdentifier", "unknown")
                cls = db.get("DBInstanceClass", "unknown")
                findings.append(
                    CostFinding(
                        service="RDS",
                        resource_id=db_id,
                        resource_type=cls,
                        region=region,
                        finding_type="stopped_database",
                        estimated_monthly_cost=STOPPED_RDS_MONTHLY,
                        optimization_recommendation=(
                            f"Delete stopped RDS instance `{db_id}` ({cls}) or start it if still required."
                        ),
                        savings_estimate=STOPPED_RDS_MONTHLY,
                    )
                )
    except ClientError:
        pass
    return findings


def scan_aws_costs(
    *,
    profile_name: Optional[str] = None,
    aws_access_key_id: Optional[str] = None,
    aws_secret_access_key: Optional[str] = None,
    aws_session_token: Optional[str] = None,
    region: str = "us-east-1",
    extra_regions: Optional[List[str]] = None,
) -> tuple[str, List[CostFinding], Optional[str]]:
    """Scan AWS account for common cost waste patterns. Returns (scan_id, findings, error)."""
    scan_id = str(uuid.uuid4())
    session = build_boto3_session(
        profile_name=profile_name,
        aws_access_key_id=aws_access_key_id,
        aws_secret_access_key=aws_secret_access_key,
        aws_session_token=aws_session_token,
        region=region,
    )
    ok, err = verify_session(session)
    if not ok:
        return scan_id, [], err

    regions = list({region, *(extra_regions or [])})
    findings: List[CostFinding] = []
    for reg in regions:
        findings.extend(_scan_ec2(session, reg))
        findings.extend(_scan_ebs(session, reg))
        findings.extend(_scan_rds(session, reg))

    return scan_id, findings, None


def summarize_findings(findings: List[CostFinding]) -> dict:
    by_service: dict[str, int] = {}
    total_cost = 0.0
    total_savings = 0.0
    for f in findings:
        by_service[f.service] = by_service.get(f.service, 0) + 1
        total_cost += f.estimated_monthly_cost
        total_savings += f.savings_estimate
    return {
        "total_findings": len(findings),
        "total_estimated_monthly_cost": round(total_cost, 2),
        "total_potential_savings": round(total_savings, 2),
        "by_service": by_service,
    }


def summarize_reports_by_profile(reports: list) -> dict:
    """Aggregate cost report rows grouped by aws_profile."""
    from app.schemas.cost import CostProfileSummary

    profiles: dict[str, dict] = {}
    by_service: dict[str, int] = {}
    total_cost = 0.0
    total_savings = 0.0

    for r in reports:
        profile = getattr(r, "aws_profile", None) or "unknown"
        if profile not in profiles:
            profiles[profile] = {"findings": 0, "cost": 0.0, "savings": 0.0}
        profiles[profile]["findings"] += 1
        profiles[profile]["cost"] += r.estimated_monthly_cost or 0
        profiles[profile]["savings"] += r.savings_estimate or 0
        by_service[r.service] = by_service.get(r.service, 0) + 1
        total_cost += r.estimated_monthly_cost or 0
        total_savings += r.savings_estimate or 0

    by_profile = [
        CostProfileSummary(
            profile_name=name,
            findings_count=int(data["findings"]),
            total_estimated_monthly_cost=round(data["cost"], 2),
            total_potential_savings=round(data["savings"], 2),
        )
        for name, data in sorted(profiles.items(), key=lambda x: x[1]["savings"], reverse=True)
    ]

    return {
        "total_findings": len(reports),
        "total_estimated_monthly_cost": round(total_cost, 2),
        "total_potential_savings": round(total_savings, 2),
        "by_service": by_service,
        "by_profile": by_profile,
    }
