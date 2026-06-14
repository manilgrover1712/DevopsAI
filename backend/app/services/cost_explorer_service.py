from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import List, Optional

import boto3
from botocore.exceptions import ClientError

from app.services.aws_session import build_boto3_session, verify_session

# Cost Explorer API endpoint is always us-east-1
CE_REGION = "us-east-1"


@dataclass
class ServiceCost:
    service: str
    amount: float
    unit: str
    period_start: str
    period_end: str


@dataclass
class RightsizingRecommendation:
    instance_id: str
    instance_name: str
    current_type: str
    recommended_type: str
    estimated_monthly_savings: float
    finding_reason: str
    region: str


@dataclass
class CostExplorerResult:
    period_start: str
    period_end: str
    total_spend: float
    currency: str
    by_service: List[ServiceCost]
    rightsizing: List[RightsizingRecommendation]
    forecast_next_month: Optional[float] = None
    error: Optional[str] = None


def _parse_amount(metric: dict) -> tuple[float, str]:
    total = metric.get("Amount", "0")
    unit = metric.get("Unit", "USD")
    try:
        return round(float(total), 2), unit
    except (TypeError, ValueError):
        return 0.0, unit


def _get_cost_explorer_client(session: boto3.Session):
    return session.client("ce", region_name=CE_REGION)


def fetch_cost_by_service(
    session: boto3.Session,
    *,
    days: int = 30,
) -> tuple[List[ServiceCost], float, str, str, str, Optional[str]]:
    """Returns (by_service, total_spend, currency, period_start, period_end, error)."""
    end = date.today()
    # Cost Explorer end date is exclusive
    start = end - timedelta(days=days)
    period_start = start.isoformat()
    period_end = end.isoformat()

    ce = _get_cost_explorer_client(session)
    try:
        resp = ce.get_cost_and_usage(
            TimePeriod={"Start": period_start, "End": period_end},
            Granularity="MONTHLY" if days > 7 else "DAILY",
            Metrics=["UnblendedCost"],
            GroupBy=[{"Type": "DIMENSION", "Key": "SERVICE"}],
        )
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "ClientError")
        msg = e.response.get("Error", {}).get("Message", str(e))
        if code in ("AccessDeniedException", "UnauthorizedOperation"):
            return [], 0.0, "USD", period_start, period_end, (
                f"Cost Explorer access denied. Attach ce:GetCostAndUsage permission. ({msg})"
            )
        return [], 0.0, "USD", period_start, period_end, f"{code}: {msg}"

    service_totals: dict[str, float] = {}
    currency = "USD"

    for result in resp.get("ResultsByTime", []):
        for group in result.get("Groups", []):
            keys = group.get("Keys", [])
            service_name = keys[0] if keys else "Unknown"
            metrics = group.get("Metrics", {})
            amount, unit = _parse_amount(metrics.get("UnblendedCost", {}))
            if amount <= 0:
                continue
            currency = unit
            service_totals[service_name] = service_totals.get(service_name, 0.0) + amount

    by_service = [
        ServiceCost(
            service=name,
            amount=round(amt, 2),
            unit=currency,
            period_start=period_start,
            period_end=period_end,
        )
        for name, amt in service_totals.items()
    ]
    by_service.sort(key=lambda x: x.amount, reverse=True)
    total = round(sum(s.amount for s in by_service), 2)
    return by_service, total, currency, period_start, period_end, None


def fetch_rightsizing_recommendations(
    session: boto3.Session,
) -> tuple[List[RightsizingRecommendation], Optional[str]]:
    ce = _get_cost_explorer_client(session)
    recommendations: List[RightsizingRecommendation] = []
    try:
        paginator = ce.get_paginator("get_rightsizing_recommendation")
        for page in paginator.paginate(Service="AmazonEC2"):
            for entry in page.get("RightsizingRecommendations", []):
                current = entry.get("CurrentInstance", {}) or {}
                modify = entry.get("ModifyRecommendationDetail", {}) or {}
                terminate = entry.get("TerminateRecommendationDetail", {}) or {}
                finding = entry.get("FindingReasonCodes", [])
                reason = ", ".join(finding) if finding else "rightsizing"

                if modify:
                    rec_type = modify.get("TargetInstances", [{}])[0].get(
                        "RecommendedInstanceType", "unknown"
                    )
                    savings = modify.get("EstimatedMonthlySavings", {})
                    monthly, _ = _parse_amount(savings)
                    recommendations.append(
                        RightsizingRecommendation(
                            instance_id=current.get("ResourceId", "unknown"),
                            instance_name=current.get("InstanceName", current.get("ResourceId", "")),
                            current_type=current.get("InstanceType", "unknown"),
                            recommended_type=rec_type,
                            estimated_monthly_savings=monthly,
                            finding_reason=reason,
                            region=current.get("Region", ""),
                        )
                    )
                elif terminate:
                    savings = terminate.get("EstimatedMonthlySavings", {})
                    monthly, _ = _parse_amount(savings)
                    recommendations.append(
                        RightsizingRecommendation(
                            instance_id=current.get("ResourceId", "unknown"),
                            instance_name=current.get("InstanceName", current.get("ResourceId", "")),
                            current_type=current.get("InstanceType", "unknown"),
                            recommended_type="terminate",
                            estimated_monthly_savings=monthly,
                            finding_reason=reason,
                            region=current.get("Region", ""),
                        )
                    )
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "ClientError")
        msg = e.response.get("Error", {}).get("Message", str(e))
        if code in ("AccessDeniedException", "UnauthorizedOperation"):
            return [], (
                f"Rightsizing API access denied. Attach ce:GetRightsizingRecommendation. ({msg})"
            )
        if code == "DataUnavailableException":
            return [], None
        return [], f"{code}: {msg}"

    recommendations.sort(key=lambda x: x.estimated_monthly_savings, reverse=True)
    return recommendations, None


def fetch_cost_forecast(session: boto3.Session) -> tuple[Optional[float], Optional[str]]:
    """Forecast unblended cost for next 30 days."""
    ce = _get_cost_explorer_client(session)
    start = date.today()
    end = start + timedelta(days=30)
    try:
        resp = ce.get_cost_forecast(
            TimePeriod={"Start": start.isoformat(), "End": end.isoformat()},
            Metric="UNBLENDED_COST",
            Granularity="MONTHLY",
        )
        total, _ = _parse_amount(
            {"Amount": resp.get("Total", {}).get("Amount", "0"), "Unit": "USD"}
        )
        return total, None
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "")
        if code in ("AccessDeniedException", "DataUnavailableException"):
            return None, None
        msg = e.response.get("Error", {}).get("Message", str(e))
        return None, msg


def fetch_cost_explorer(
    *,
    profile_name: Optional[str] = None,
    aws_access_key_id: Optional[str] = None,
    aws_secret_access_key: Optional[str] = None,
    aws_session_token: Optional[str] = None,
    region: str = "us-east-1",
    days: int = 30,
    include_rightsizing: bool = True,
    include_forecast: bool = True,
) -> CostExplorerResult:
    session = build_boto3_session(
        profile_name=profile_name,
        aws_access_key_id=aws_access_key_id,
        aws_secret_access_key=aws_secret_access_key,
        aws_session_token=aws_session_token,
        region=region,
    )
    ok, err = verify_session(session)
    if not ok:
        return CostExplorerResult(
            period_start="",
            period_end="",
            total_spend=0,
            currency="USD",
            by_service=[],
            rightsizing=[],
            error=err,
        )

    by_service, total, currency, p_start, p_end, usage_err = fetch_cost_by_service(
        session, days=days
    )
    rightsizing: List[RightsizingRecommendation] = []
    rs_err: Optional[str] = None
    if include_rightsizing:
        rightsizing, rs_err = fetch_rightsizing_recommendations(session)

    forecast: Optional[float] = None
    fc_err: Optional[str] = None
    if include_forecast:
        forecast, fc_err = fetch_cost_forecast(session)

    errors = [e for e in (usage_err, rs_err, fc_err) if e]
    combined_err = "; ".join(errors) if errors else None

    return CostExplorerResult(
        period_start=p_start,
        period_end=p_end,
        total_spend=total,
        currency=currency,
        by_service=by_service,
        rightsizing=rightsizing,
        forecast_next_month=forecast,
        error=combined_err,
    )
