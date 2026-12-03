import pytest
from unittest.mock import MagicMock

from app.backend.core.request_utils import client_ip


def test_client_ip_ignores_spoofed_forwarded_for():
    req = MagicMock()
    req.headers = {"X-Forwarded-For": "203.0.113.1, 10.0.0.1"}
    req.client = MagicMock(host="127.0.0.1")
    assert client_ip(req) == "127.0.0.1"


def test_client_ip_uses_real_ip():
    req = MagicMock()
    req.headers = {
        "X-Real-IP": "198.51.100.10",
        "X-Forwarded-For": "203.0.113.1, 10.0.0.1",
    }
    req.client = MagicMock(host="127.0.0.1")
    assert client_ip(req) == "198.51.100.10"


def test_client_ip_direct():
    req = MagicMock()
    req.headers = {}
    req.client = MagicMock(host="192.168.1.5")
    assert client_ip(req) == "192.168.1.5"
