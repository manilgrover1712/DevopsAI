from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


class AwsDetectedProfile(BaseModel):
    profile_name: str
    region: Optional[str] = None
    source: str = "detected"  # from ~/.aws


class AwsCredentialCreate(BaseModel):
    profile_name: str
    aws_access_key_id: str
    aws_secret_access_key: str
    aws_session_token: Optional[str] = None
    region: str = "us-east-1"


class AwsCredentialResponse(BaseModel):
    id: int
    profile_name: str
    aws_access_key_id: str
    region: str
    is_active: bool
    is_verified: bool
    source: str
    created_at: datetime

    class Config:
        from_attributes = True


class AwsTestConnectionRequest(BaseModel):
    aws_access_key_id: str
    aws_secret_access_key: str
    aws_session_token: Optional[str] = None
    region: str = "us-east-1"
    profile_name: Optional[str] = None  # if testing a detected profile


class AwsTestConnectionResponse(BaseModel):
    success: bool
    account_id: Optional[str] = None
    arn: Optional[str] = None
    user_id: Optional[str] = None
    error: Optional[str] = None


class AwsProfilesResponse(BaseModel):
    detected_profiles: List[AwsDetectedProfile]
    saved_credentials: List[AwsCredentialResponse]
