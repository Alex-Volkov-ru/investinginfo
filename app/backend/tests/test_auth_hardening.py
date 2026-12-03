"""Auth hardening checks that do not need a database or Tinkoff."""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from app.backend.core.auth import create_impersonation_token, get_current_user, get_staff_user
from app.backend.core.constants import (
    LOGIN_RATE_LIMIT,
    LOGIN_RATE_WINDOW_SEC,
    REGISTER_RATE_LIMIT,
    REGISTER_RATE_WINDOW_SEC,
)
from app.backend.routes.auth import login, register
from app.backend.routes.users import UserEmailUpdateIn, update_email
from app.backend.services.admin_audit import log_admin_action


def _request(host: str = "10.0.0.8") -> MagicMock:
    request = MagicMock()
    request.headers = {"X-Forwarded-For": "203.0.113.9"}
    request.client = MagicMock(host=host)
    return request


def test_get_current_user_attaches_impersonated_by():
    user = SimpleNamespace(id=7, is_staff=False)
    token = create_impersonation_token(target_user_id=7, admin_id=3)
    creds = SimpleNamespace(credentials=token)
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = user

    resolved = get_current_user(creds, db)

    assert resolved.impersonated_by == 3


def test_get_staff_user_rejects_impersonation():
    user = SimpleNamespace(id=7, is_staff=True, impersonated_by=3)
    with pytest.raises(HTTPException) as exc:
        get_staff_user(user)
    assert exc.value.status_code == 403


def test_get_staff_user_allows_staff_without_impersonation_attr():
    user = SimpleNamespace(id=2, is_staff=True)
    assert get_staff_user(user) is user


def test_log_admin_action_commit_flag(monkeypatch):
    class FakeLog:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    monkeypatch.setattr("app.backend.services.admin_audit.AdminAuditLog", FakeLog)
    admin = SimpleNamespace(id=1)

    db = MagicMock()
    log_admin_action(db, admin, "impersonate", 2)
    db.add.assert_called_once()
    db.commit.assert_called_once()

    db = MagicMock()
    log_admin_action(db, admin, "delete_user", 2, {"email": "a@b.c"}, commit=False)
    db.add.assert_called_once()
    db.commit.assert_not_called()


def test_update_email_rejects_wrong_password(monkeypatch):
    monkeypatch.setattr("app.backend.routes.users.verify_password", lambda *_args, **_kwargs: False)
    user = SimpleNamespace(id=1, email="old@example.com", password_hash="hash")
    payload = UserEmailUpdateIn(email="new@example.com", current_password="wrong")
    db = MagicMock()

    with pytest.raises(HTTPException) as exc:
        update_email(payload, user, db)

    assert exc.value.status_code == 401
    assert exc.value.detail == "Неверный пароль"
    db.query.assert_not_called()


@pytest.mark.asyncio
async def test_login_rate_limit_before_password(monkeypatch):
    calls = []

    async def fake_rate_limit(key, limit, window_sec, *, fail_closed=False):
        calls.append((key, limit, window_sec, fail_closed))
        raise HTTPException(status_code=429, detail="slow")

    def forbidden_verify(*_args, **_kwargs):
        raise AssertionError("password must not be checked")

    monkeypatch.setattr("app.backend.routes.auth.rate_limit", fake_rate_limit)
    monkeypatch.setattr("app.backend.routes.auth.verify_password", forbidden_verify)
    db = MagicMock()
    payload = SimpleNamespace(email="user@example.com", password="secret")

    with pytest.raises(HTTPException) as exc:
        await login(payload, _request(), db)

    assert exc.value.status_code == 429
    assert calls == [("login:10.0.0.8", LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW_SEC, True)]
    db.query.assert_not_called()


@pytest.mark.asyncio
async def test_register_rate_limit_before_password(monkeypatch):
    calls = []

    async def fake_rate_limit(key, limit, window_sec, *, fail_closed=False):
        calls.append((key, limit, window_sec, fail_closed))
        raise HTTPException(status_code=429, detail="slow")

    def forbidden_hash(*_args, **_kwargs):
        raise AssertionError("password must not be hashed")

    monkeypatch.setattr("app.backend.routes.auth.rate_limit", fake_rate_limit)
    monkeypatch.setattr("app.backend.routes.auth.hash_password", forbidden_hash)
    db = MagicMock()
    payload = SimpleNamespace(
        email="user@example.com",
        full_name="User",
        password="secret",
        tg_username="user",
        phone=None,
        tinkoff_token=None,
    )

    with pytest.raises(HTTPException) as exc:
        await register(payload, _request("192.0.2.10"), db)

    assert exc.value.status_code == 429
    assert calls == [("register:192.0.2.10", REGISTER_RATE_LIMIT, REGISTER_RATE_WINDOW_SEC, True)]
    db.query.assert_not_called()
