import asyncio
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.cost import _resolve_aws_creds
from app.core.deps import get_current_user, require_feature
from app.db.session import get_db
from app.models.user import User
from app.schemas.cost import CostExplorerRequest, CostExplorerResponse, RightsizingItem, ServiceCostItem
from app.services.cost_explorer_service import fetch_cost_explorer

router = APIRouter(prefix="/aws/cost/explorer", tags=["AWS Cost Explorer"])


def _to_response(result) -> CostExplorerResponse:
    total = result.total_spend or 0.0
    by_service = []
    for item in result.by_service:
        pct = round((item.amount / total * 100), 1) if total > 0 else 0.0
        by_service.append(
            ServiceCostItem(
                service=item.service,
                amount=item.amount,
                unit=item.unit,
                percent_of_total=pct,
            )
        )
    rightsizing = [
        RightsizingItem(
            instance_id=r.instance_id,
            instance_name=r.instance_name,
            current_type=r.current_type,
            recommended_type=r.recommended_type,
            estimated_monthly_savings=r.estimated_monthly_savings,
            finding_reason=r.finding_reason,
            region=r.region,
        )
        for r in result.rightsizing
    ]
    return CostExplorerResponse(
        period_start=result.period_start,
        period_end=result.period_end,
        total_spend=result.total_spend,
        currency=result.currency,
        by_service=by_service,
        rightsizing=rightsizing,
        forecast_next_month=result.forecast_next_month,
        error=result.error,
    )


@router.post("", response_model=CostExplorerResponse)
async def get_cost_explorer_data(
    request: CostExplorerRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("cost")),
):
    """Fetch live data from AWS Cost Explorer (GetCostAndUsage, rightsizing, forecast)."""
    profile_name, key_id, secret, token, region, _aws_profile_label = await _resolve_aws_creds(
        db, current_user.id, request.profile_name, request.credential_id, request.region
    )
    if not profile_name and not key_id:
        raise HTTPException(
            status_code=400,
            detail="Provide profile_name or credential_id to use Cost Explorer.",
        )

    result = await asyncio.to_thread(
        fetch_cost_explorer,
        profile_name=profile_name,
        aws_access_key_id=key_id,
        aws_secret_access_key=secret,
        aws_session_token=token,
        region=region,
        days=request.days,
        include_rightsizing=request.include_rightsizing,
        include_forecast=request.include_forecast,
    )
    if result.error and not result.by_service and not result.rightsizing:
        raise HTTPException(status_code=400, detail=result.error)

    return _to_response(result)
