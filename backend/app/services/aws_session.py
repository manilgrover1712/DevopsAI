from __future__ import annotations

from typing import Optional

import boto3

from app.services.aws_service import test_aws_connection


def build_boto3_session(
    *,
    profile_name: Optional[str] = None,
    aws_access_key_id: Optional[str] = None,
    aws_secret_access_key: Optional[str] = None,
    aws_session_token: Optional[str] = None,
    region: str = "us-east-1",
) -> boto3.Session:
    if profile_name and not aws_access_key_id:
        return boto3.Session(profile_name=profile_name, region_name=region)
    return boto3.Session(
        aws_access_key_id=aws_access_key_id,
        aws_secret_access_key=aws_secret_access_key,
        aws_session_token=aws_session_token,
        region_name=region,
    )


def verify_session(session: boto3.Session) -> tuple[bool, Optional[str]]:
    creds = session.get_credentials()
    if not creds:
        return False, "No AWS credentials available"
    frozen = creds.get_frozen_credentials()
    result = test_aws_connection(
        aws_access_key_id=frozen.access_key,
        aws_secret_access_key=frozen.secret_key,
        aws_session_token=frozen.token,
        region=session.region_name or "us-east-1",
    )
    if not result.success:
        return False, result.error or "AWS connection failed"
    return True, None
