"""A stand-in for Google sign-in, for local testing only.

It speaks the real protocol (authorization code + PKCE, client secret, user info),
so the app runs its production OAuth code. The "consent screen" simply asks who
you want to be.
"""

import base64
import hashlib
import html
import json
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlparse

CLIENT_ID, CLIENT_SECRET = "mock-client", "mock-secret"
codes = {}  # code -> authorization request + chosen identity; single use
tokens = {}  # access token -> identity

FORM = """<!doctype html><meta name=viewport content="width=device-width">
<title>Mock {provider} sign-in</title>
<body style="font:16px system-ui;max-width:22rem;margin:4rem auto">
<h1 style="font-size:1.25rem">Mock {provider} sign-in</h1><p>Testing only. Be anyone you like.</p>
<form method=post><p><label>Name<br><input name=name value="Asha Rao" required></label>
<p><label>Email<br><input name=email type=email value="asha@example.com" required></label>
<p><button>Continue</button></form>"""


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, content_type="application/json", **headers):
        data = body.encode() if isinstance(body, str) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        for key, value in headers.items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def form(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        return {key: values[0] for key, values in parse_qs(raw).items()}

    def do_GET(self):
        path = urlparse(self.path).path
        provider = path.strip("/").split("/")[0]
        if path.endswith("/authorize"):
            page = FORM.format(provider=html.escape(provider.title()))
            return self.reply(200, page, "text/html; charset=utf-8")
        if path == "/favicon.ico":
            return self.reply(204, "")
        user = tokens.get(self.headers.get("Authorization", "").removeprefix("Bearer "))
        if user is None:
            return self.reply(401, {"error": "invalid_token"})
        uid = int(hashlib.sha256(user["email"].encode()).hexdigest()[:8], 16)
        if path == "/google/userinfo":
            return self.reply(200, {"sub": str(uid), "email_verified": True, **user})
        self.reply(404, {"error": "not_found"})

    def do_POST(self):
        url, form = urlparse(self.path), self.form()
        if url.path.endswith("/authorize"):
            query = {key: values[0] for key, values in parse_qs(url.query).items()}
            code = secrets.token_urlsafe(16)
            codes[code] = {**query, "user": {"name": form["name"], "email": form["email"]}}
            target = query["redirect_uri"] + "?" + urlencode({"code": code, "state": query["state"]})
            return self.reply(302, "", Location=target)
        if url.path.endswith("/token"):
            grant = codes.pop(form.get("code"), None)
            digest = hashlib.sha256(form.get("code_verifier", "").encode()).digest()
            challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
            valid = (
                grant
                and form.get("client_id") == CLIENT_ID
                and form.get("client_secret") == CLIENT_SECRET
                and form.get("redirect_uri") == grant["redirect_uri"]
                and challenge == grant["code_challenge"]
            )
            if not valid:
                return self.reply(400, {"error": "invalid_grant"})
            token = secrets.token_urlsafe(16)
            tokens[token] = grant["user"]
            return self.reply(200, {"access_token": token, "token_type": "bearer"})
        self.reply(404, {"error": "not_found"})


ThreadingHTTPServer(("0.0.0.0", 9091), Handler).serve_forever()
