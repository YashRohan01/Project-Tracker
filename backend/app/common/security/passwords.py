"""Password hashing (Argon2id) and the rules for choosing one."""

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.common.errors.exceptions import ValidationError

MIN_PASSWORD_LENGTH = 10
MAX_PASSWORD_LENGTH = 128

# OWASP's 19 MiB profile: strong, and light enough for a 512 MB free server.
_hasher = PasswordHasher(time_cost=2, memory_cost=19 * 1024, parallelism=1)

# Checked when the account doesn't exist, so a wrong email takes as long to
# refuse as a wrong password and the response time doesn't reveal which it was.
_DUMMY_HASH = _hasher.hash("no-account-has-this-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        matches = _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return matches and password_hash is not None


def assert_password_acceptable(password: str, email: str) -> None:
    if not MIN_PASSWORD_LENGTH <= len(password) <= MAX_PASSWORD_LENGTH:
        raise ValidationError(f"Use a password of {MIN_PASSWORD_LENGTH} to {MAX_PASSWORD_LENGTH} characters.")
    lowered = password.lower()
    if len(set(lowered)) < 4 or lowered in {email.lower(), email.lower().split("@")[0]}:
        raise ValidationError("That password is too easy to guess. Please pick another.")
