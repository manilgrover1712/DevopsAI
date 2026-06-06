from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from app.db.session import get_db
from app.models.user import User, UserRole
from app.models.aws_credential import AwsCredential
from app.schemas.aws import (
    AwsCredentialCreate,
    AwsCredentialResponse,
    AwsTestConnectionRequest,
    AwsTestConnectionResponse,
    AwsProfilesResponse,
)
from app.core.deps import get_current_user, require_role, require_feature
from app.core.crypto import encrypt_secret, decrypt_secret
from app.services.aws_service import detect_aws_profiles, test_aws_connection, test_profile_connection

router = APIRouter(prefix="/aws", tags=["AWS"])


@router.get("/profiles", response_model=AwsProfilesResponse)
async def get_aws_profiles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_feature("aws")),
):
    """Get auto-detected AWS profiles and saved credentials."""
    detected = detect_aws_profiles()

    result = await db.execute(
        select(AwsCredential)
        .where(AwsCredential.user_id == current_user.id)
        .order_by(AwsCredential.created_at.desc())
    )
    saved = result.scalars().all()

    return AwsProfilesResponse(
        detected_profiles=detected,
        saved_credentials=saved,
    )


@router.post("/credentials", response_model=AwsCredentialResponse, status_code=201)
async def save_aws_credentials(
    cred_data: AwsCredentialCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN)),
):
    """Save AWS credentials manually."""
    try:
        enc_secret = encrypt_secret(cred_data.aws_secret_access_key)
        enc_token = encrypt_secret(cred_data.aws_session_token) if cred_data.aws_session_token else None
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    cred = AwsCredential(
        user_id=current_user.id,
        profile_name=cred_data.profile_name,
        aws_access_key_id=cred_data.aws_access_key_id,
        aws_secret_access_key=enc_secret,
        aws_session_token=enc_token,
        region=cred_data.region,
        source="manual",
    )
    db.add(cred)
    await db.commit()
    await db.refresh(cred)
    return cred


@router.post("/test-connection", response_model=AwsTestConnectionResponse)
async def test_connection(
    request: AwsTestConnectionRequest,
    current_user: User = Depends(require_feature("aws")),
):
    """Test a detected profile by name, or manual access keys (admin only for keys)."""
    if request.profile_name and request.profile_name.strip():
        result = test_profile_connection(request.profile_name.strip())
    else:
        if current_user.role != UserRole.ADMIN:
            raise HTTPException(status_code=403, detail="Testing manual access keys requires admin role")
        result = test_aws_connection(
            aws_access_key_id=request.aws_access_key_id,
            aws_secret_access_key=request.aws_secret_access_key,
            aws_session_token=request.aws_session_token,
            region=request.region,
        )
    return result


@router.post("/test-profile/{profile_name}", response_model=AwsTestConnectionResponse)
async def test_detected_profile(
    profile_name: str,
    current_user: User = Depends(require_feature("aws")),
):
    """Test a detected AWS profile by name."""
    return test_profile_connection(profile_name)


@router.patch("/credentials/{cred_id}/verify", response_model=AwsCredentialResponse)
async def verify_and_update_credential(
    cred_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN)),
):
    """Test saved credentials and mark as verified/unverified."""
    result = await db.execute(
        select(AwsCredential).where(
            AwsCredential.id == cred_id,
            AwsCredential.user_id == current_user.id,
        )
    )
    cred = result.scalar_one_or_none()
    if not cred:
        raise HTTPException(status_code=404, detail="Credential not found")

    try:
        secret = decrypt_secret(cred.aws_secret_access_key)
        token = decrypt_secret(cred.aws_session_token) if cred.aws_session_token else None
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    test_result = test_aws_connection(
        aws_access_key_id=cred.aws_access_key_id,
        aws_secret_access_key=secret,
        aws_session_token=token,
        region=cred.region,
    )
    cred.is_verified = test_result.success
    await db.commit()
    await db.refresh(cred)
    return cred


@router.delete("/credentials/{cred_id}", status_code=204)
async def delete_credential(
    cred_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN)),
):
    """Delete a saved AWS credential."""
    result = await db.execute(
        select(AwsCredential).where(
            AwsCredential.id == cred_id,
            AwsCredential.user_id == current_user.id,
        )
    )
    cred = result.scalar_one_or_none()
    if not cred:
        raise HTTPException(status_code=404, detail="Credential not found")

    await db.delete(cred)
    await db.commit()
