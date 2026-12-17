"""Encrypts secrets we have to be able to read back (people's GitHub tokens)."""

import base64

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.common.config.settings import get_settings


def _fernet() -> Fernet:
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"lanework/github-token").derive(
        get_settings().jwt_secret_key.encode()
    )
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt(value: str) -> str | None:
    """None if it can't be read, e.g. JWT_SECRET_KEY changed since it was saved."""
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken:
        return None
