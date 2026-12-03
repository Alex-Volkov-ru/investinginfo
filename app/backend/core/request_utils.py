from __future__ import annotations

from fastapi import Request


def client_ip(request: Request) -> str:
    """Client IP from nginx X-Real-IP ($remote_addr). Ignore client-supplied X-Forwarded-For."""
    real_ip = (request.headers.get("X-Real-IP") or "").strip()
    if real_ip:
        return real_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"
