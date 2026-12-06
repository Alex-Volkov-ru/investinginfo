from __future__ import annotations

from passlib.context import CryptContext


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def hash_password(raw: str) -> str:
    return pwd_context.hash(raw)

def verify_password(raw: str, hashed: str) -> bool:
    return pwd_context.verify(raw, hashed)


import base64, hashlib, logging
from decimal import Decimal
from cryptography.fernet import Fernet, InvalidToken
from app.backend.core.config import get_settings

logger = logging.getLogger(__name__)

def _get_fernet() -> Fernet:
    settings = get_settings()
    if settings.ENCRYPTION_KEY:
        return Fernet(settings.ENCRYPTION_KEY.encode("utf-8"))
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    key = base64.urlsafe_b64encode(digest)
    return Fernet(key)

def encrypt_token(plain: str) -> str:
    if not plain:
        return ""
    f = _get_fernet()
    return f.encrypt(plain.encode("utf-8")).decode("utf-8")

def decrypt_token(enc: str) -> str:
    if not enc:
        return ""
    f = _get_fernet()
    try:
        return f.decrypt(enc.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        return ""


# ===== Шифрование сумм транзакций =====

def encrypt_amount(amount: Decimal | float | str) -> str:
    """
    Шифрует сумму транзакции для безопасного хранения в БД.
    """
    if amount is None:
        return ""
    amount_str = str(amount)
    f = _get_fernet()
    return f.encrypt(amount_str.encode("utf-8")).decode("utf-8")


def decrypt_amount(enc: str) -> Decimal:
    """
    Расшифровывает сумму транзакции из БД.
    """
    if not enc:
        return Decimal(0)
    f = _get_fernet()
    try:
        decrypted = f.decrypt(enc.encode("utf-8")).decode("utf-8")
        return Decimal(decrypted)
    except (InvalidToken, ValueError):
        # Баг B3: токен зашифрован другим ключом (например, восстановлен
        # бэкап с другого стенда). Раньше здесь был «тихий» ноль, который
        # UI показывал как 0 ₽ без единой записи в логах. Логируем loudly,
        # чтобы проблему было видно; поведение возвращаемого значения не
        # меняем, чтобы не сломать вызывающий код.
        logger.warning(
            "Не удалось расшифровать сумму транзакции: токен зашифрован другим "
            "ключом (восстановлен бэкап с другого стенда?). Возвращаю 0."
        )
        return Decimal("0")