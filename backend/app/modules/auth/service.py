import hmac
import logging
import random

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.common.config.settings import get_settings
from app.common.errors.exceptions import ConflictError, ForbiddenError, UnauthorizedError, ValidationError
from app.common.security.passwords import assert_password_acceptable, hash_password, verify_password
from app.modules.auth.models import AuthSession, OAuthIdentity
from app.modules.auth.oauth import OAuthError, OAuthProfile
from app.modules.auth.sessions import end_other_sessions
from app.modules.users.models import User
from app.modules.users.service import UserService

logger = logging.getLogger("lanework.auth")

# Mid-tones that keep white initials readable in both light and dark mode.
AVATAR_COLORS = ("#0f766e", "#7c3aed", "#b45309", "#be185d", "#0369a1", "#4d7c0f", "#b91c1c", "#4338ca")


class AuthService:
    def __init__(self, db: Session):
        self.db = db
        self.settings = get_settings()

    def _find_by_email(self, email: str) -> User | None:
        return self.db.scalar(select(User).where(User.email == email))

    def _create_user(self, name: str, email: str, password_hash: str | None = None) -> User:
        user = User(
            name=name.strip()[:100] or email.split("@")[0],
            email=email,
            public_url=UserService(self.db).generate_public_url(name),
            avatar_color=random.choice(AVATAR_COLORS),
            password_hash=password_hash,
        )
        self.db.add(user)
        self.db.flush()
        return user

    def register(self, name: str, email: str, password: str, signup_code: str) -> User:
        email = email.strip().lower()
        if not self.settings.password_signup_enabled:
            raise ForbiddenError("Creating an account with a password is turned off on this server.")
        # One message for both, so it can't be used to find out who is on the list.
        code_ok = not self.settings.signup_code or hmac.compare_digest(
            signup_code.strip().encode(), self.settings.signup_code.encode()
        )
        if not code_ok or not self.settings.is_email_allowed(email):
            raise ForbiddenError("That email isn't invited, or the sign-up code is wrong.")
        if self._find_by_email(email):
            raise ConflictError("An account with this email already exists. Sign in instead.")
        assert_password_acceptable(password, email)
        user = self._create_user(name, email, hash_password(password))
        self.db.commit()
        return user

    def login(self, email: str, password: str) -> User:
        user = self._find_by_email(email.strip().lower())
        # Always run the (slow) check, so the time taken doesn't reveal
        # whether the account exists.
        password_ok = verify_password(password, user.password_hash if user else None)
        if not user or not password_ok or not self.settings.is_email_allowed(user.email):
            raise UnauthorizedError("Wrong email or password.")
        return user

    def login_with_oauth(self, provider: str, profile: OAuthProfile) -> User:
        identity = self.db.scalar(
            select(OAuthIdentity).where(OAuthIdentity.provider == provider, OAuthIdentity.subject == profile.subject)
        )
        if identity:
            user = self.db.get(User, identity.user_id)
            if not user or not self.settings.is_email_allowed(user.email):
                raise OAuthError("not_invited")
            return user

        email = next((e for e in profile.emails if self.settings.is_email_allowed(e)), None)
        if not email:
            raise OAuthError("not_invited" if profile.emails else "email_unverified")
        # Joining an existing password account is safe: the provider vouches for
        # the email here, and the password account needed the sign-up code.
        user = self._find_by_email(email) or self._create_user(profile.name, email)
        self.db.add(OAuthIdentity(user_id=user.id, provider=provider, subject=profile.subject))
        self.db.commit()
        logger.info("Connected a %s account to user %s", provider, user.id)
        return user

    def providers_of(self, user: User) -> list[str]:
        stmt = select(OAuthIdentity.provider).where(OAuthIdentity.user_id == user.id).distinct()
        return sorted(self.db.scalars(stmt).all())

    def set_password(self, user: User, session: AuthSession, current: str, new: str) -> None:
        """Signs out every other browser. The current password isn't needed when
        this session signed in with Google or GitHub: that is also the way back
        in for someone who forgot it."""
        if user.password_hash and session.method == "password" and not verify_password(current, user.password_hash):
            raise ValidationError("Your current password is wrong.")
        assert_password_acceptable(new, user.email)
        user.password_hash = hash_password(new)
        end_other_sessions(self.db, user.id, keep_session_id=session.id)
        self.db.commit()
