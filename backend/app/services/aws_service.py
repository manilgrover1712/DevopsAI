import configparser
from pathlib import Path
from typing import List, Optional
import boto3
from botocore.exceptions import ClientError, NoCredentialsError, ProfileNotFound
from app.schemas.aws import AwsDetectedProfile, AwsTestConnectionResponse


AWS_CREDENTIALS_PATH = Path.home() / ".aws" / "credentials"
AWS_CONFIG_PATH = Path.home() / ".aws" / "config"


def detect_aws_profiles() -> List[AwsDetectedProfile]:
    """Auto-detect AWS profiles from ~/.aws/credentials and ~/.aws/config."""
    profiles = {}

    # Parse ~/.aws/credentials
    if AWS_CREDENTIALS_PATH.exists():
        creds_parser = configparser.ConfigParser()
        creds_parser.read(str(AWS_CREDENTIALS_PATH))
        for section in creds_parser.sections():
            profiles[section] = AwsDetectedProfile(
                profile_name=section,
                region=None,
                source="detected",
            )

    # Parse ~/.aws/config for regions and additional profiles
    if AWS_CONFIG_PATH.exists():
        config_parser = configparser.ConfigParser()
        config_parser.read(str(AWS_CONFIG_PATH))
        for section in config_parser.sections():
            # Config file uses "profile xxx" prefix (except default)
            name = section.replace("profile ", "") if section.startswith("profile ") else section
            region = config_parser.get(section, "region", fallback=None)

            if name in profiles:
                profiles[name].region = region
            else:
                profiles[name] = AwsDetectedProfile(
                    profile_name=name,
                    region=region,
                    source="detected",
                )

    return list(profiles.values())


def test_aws_connection(
    aws_access_key_id: str,
    aws_secret_access_key: str,
    aws_session_token: Optional[str] = None,
    region: str = "us-east-1",
    profile_name: Optional[str] = None,
) -> AwsTestConnectionResponse:
    """Test AWS credentials using STS GetCallerIdentity."""
    try:
        if profile_name and not aws_access_key_id:
            # Use a named profile from ~/.aws
            session = boto3.Session(profile_name=profile_name, region_name=region)
        else:
            # Use explicit credentials
            session = boto3.Session(
                aws_access_key_id=aws_access_key_id,
                aws_secret_access_key=aws_secret_access_key,
                aws_session_token=aws_session_token,
                region_name=region,
            )

        sts = session.client("sts")
        identity = sts.get_caller_identity()

        return AwsTestConnectionResponse(
            success=True,
            account_id=identity.get("Account"),
            arn=identity.get("Arn"),
            user_id=identity.get("UserId"),
        )

    except ProfileNotFound as e:
        return AwsTestConnectionResponse(success=False, error=f"Profile not found: {str(e)}")
    except NoCredentialsError:
        return AwsTestConnectionResponse(success=False, error="No credentials found for this profile")
    except ClientError as e:
        error_code = e.response["Error"]["Code"]
        error_msg = e.response["Error"]["Message"]
        return AwsTestConnectionResponse(success=False, error=f"{error_code}: {error_msg}")
    except Exception as e:
        return AwsTestConnectionResponse(success=False, error=str(e))


def test_profile_connection(profile_name: str) -> AwsTestConnectionResponse:
    """Test a detected AWS profile by name."""
    return test_aws_connection(
        aws_access_key_id="",
        aws_secret_access_key="",
        profile_name=profile_name,
    )
