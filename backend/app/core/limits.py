"""Single-worker admission limits. Production ingress must enforce shared quotas too."""

import threading
import time
from collections import defaultdict, deque

from starlette.responses import JSONResponse


class Limits:
    def __init__(self, app):
        self.app = app
        self.requests = defaultdict(deque)
        self.lock = threading.Lock()

    def admit(self, key, limit):
        now = time.monotonic()
        with self.lock:
            if len(self.requests) > 4096:
                self.requests = defaultdict(
                    deque, {k: v for k, v in self.requests.items() if v and v[-1] > now - 60}
                )
                if len(self.requests) > 4096 and key not in self.requests:
                    return False
            bucket = self.requests[key]
            while bucket and bucket[0] <= now - 60:
                bucket.popleft()
            if len(bucket) >= limit:
                return False
            bucket.append(now)
            return True

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or not path.startswith("/api/") or scope["method"] == "OPTIONS":
            return await self.app(scope, receive, send)

        def fail(status, message):
            return JSONResponse(
                {"error": {"code": "HTTP_" + str(status), "message": message}}, status_code=status
            )

        heavy = scope["method"] == "POST" and path.rstrip("/").endswith(
            ("/analysis", "/reviews", "/play", "/translate", "/portal/open", "/alignment", "/invite")
        )
        if path.rstrip("/") == "/api/v1/analysis":
            from starlette.datastructures import QueryParams

            heavy = QueryParams(scope.get("query_string", b"")).get("mode") != "rules"
        ip = (scope.get("client") or ("local",))[0]
        alignment = path.rstrip("/").endswith("/alignment")
        if not self.admit((ip, "all"), 150):
            return await fail(429, "Too many requests. Retry in a minute.")(scope, receive, send)
        if heavy and not alignment and not self.admit((ip, "ai"), 15):
            return await fail(429, "Too many requests. Retry in a minute.")(scope, receive, send)
        data = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            data.extend(message.get("body", b""))
            if len(data) > 262144:
                return await fail(413, "Request exceeds 256 KiB.")(scope, receive, send)
            if not message.get("more_body"):
                break
        if alignment:
            import json

            try:
                parsed = json.loads(data)
            except (ValueError, RecursionError):
                return await fail(422, "Invalid request.")(scope, receive, send)
            if (
                isinstance(parsed, dict)
                and str(parsed.get("action", "")).strip() == "explain"
                and not self.admit((ip, "ai"), 15)
            ):
                return await fail(429, "Too many requests. Retry in a minute.")(scope, receive, send)
        sent = False

        async def replay():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": bytes(data), "more_body": False}

        async def private(message):
            if message["type"] == "http.response.start":
                message["headers"] = [h for h in message["headers"] if h[0] != b"cache-control"] + [
                    (b"cache-control", b"no-store")
                ]
            await send(message)

        await self.app(scope, replay, private)
