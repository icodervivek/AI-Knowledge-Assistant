import base64
import hmac
import os

import jwt
from fastapi import Depends, Header, HTTPException

from core.tokens import PREFIX as TOKEN_PREFIX, verify_token


def _jwks_url():
    # An explicit URL wins; otherwise derive it from the Clerk publishable key,
    # which is "pk_<env>_" + base64("<frontend-api-host>$")
    url = os.getenv("CLERK_JWKS_URL")
    if url:
        return url

    publishable_key = (
        os.getenv("CLERK_PUBLISHABLE_KEY")
        or os.getenv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY")
    )
    if not publishable_key:
        return None

    encoded = publishable_key.split("_", 2)[-1]
    encoded += "=" * (-len(encoded) % 4)
    host = base64.b64decode(encoded).decode().rstrip("$")
    return f"https://{host}/.well-known/jwks.json"


JWKS_URL = _jwks_url()
JWKS_CLIENT = jwt.PyJWKClient(JWKS_URL, cache_keys=True) if JWKS_URL else None

API_KEY = os.getenv("API_KEY")

# Origins allowed to have issued the session token (Clerk's "azp" claim)
AUTHORIZED_PARTIES = [
    origin.strip()
    for origin in os.getenv(
        "CLERK_AUTHORIZED_PARTIES",
        "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]


def verify_clerk_token(token: str):
    if JWKS_CLIENT is None:
        raise HTTPException(
            status_code=500,
            detail="Clerk is not configured on the server"
        )

    try:
        signing_key = JWKS_CLIENT.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            options={"require": ["exp", "iat", "sub"]},
            leeway=5,
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired, please sign in again")
    except (jwt.PyJWTError, jwt.PyJWKClientError):
        raise HTTPException(status_code=401, detail="Invalid session token")

    azp = claims.get("azp")
    if azp and azp not in AUTHORIZED_PARTIES:
        raise HTTPException(status_code=401, detail="Token issued for an unknown origin")

    return claims


def require_auth(
    authorization: str | None = Header(None),
    x_api_key: str | None = Header(None),
):
    """
    Accepts a Clerk session token from the web app, a personal access token
    (MCP clients and other tools, acting as the user who created it), or the
    server-side API key for local scripts (reindex, eval).
    Returns the caller's identity.
    """
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()

        if token.startswith(TOKEN_PREFIX):
            user_id = verify_token(token)
            if not user_id:
                raise HTTPException(status_code=401, detail="Invalid or revoked access token")
            return {"user_id": user_id, "via": "token"}

        claims = verify_clerk_token(token)
        return {"user_id": claims["sub"], "via": "clerk"}

    if API_KEY and x_api_key and hmac.compare_digest(x_api_key, API_KEY):
        return {"user_id": "api-key", "via": "api_key"}

    raise HTTPException(status_code=401, detail="Sign in required")


def require_browser_user(identity: dict = Depends(require_auth)):
    """Only a signed-in browser session; access tokens can't manage tokens."""
    if identity["via"] != "clerk":
        raise HTTPException(status_code=403, detail="Sign in to the web app to manage access tokens.")
    return identity
