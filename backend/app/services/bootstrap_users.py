"""Bootstrap admin user and promote configured email to admin."""

from sqlalchemy import select, func

from app.config import get_settings
from app.core.security import hash_password
from app.db.session import AsyncSessionLocal
from app.models.user import User, UserRole


def _username_from_email(email: str) -> str:
    local = email.split("@", 1)[0].strip().lower()
    return local.replace(".", "_") if local else "user"


async def run_user_bootstrap() -> None:
    settings = get_settings()
    admin_email = (settings.bootstrap_admin_email or "").strip().lower()
    if not admin_email:
        return

    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(func.lower(User.email) == admin_email))
        existing = result.scalar_one_or_none()

        if existing:
            if existing.role != UserRole.ADMIN:
                existing.role = UserRole.ADMIN
                await db.commit()
            return

        pwd = (settings.bootstrap_admin_password or "").strip()
        if not pwd:
            return

        cnt_result = await db.execute(select(func.count()).select_from(User))
        n = cnt_result.scalar_one()
        if n > 0:
            return

        user = User(
            email=admin_email,
            username=_username_from_email(admin_email),
            hashed_password=hash_password(pwd),
            full_name=settings.bootstrap_admin_full_name.strip() if settings.bootstrap_admin_full_name else None,
            role=UserRole.ADMIN,
        )
        db.add(user)
        await db.commit()
