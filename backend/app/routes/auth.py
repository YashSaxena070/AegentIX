from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app import limits
from app.db import get_db
from app.deps import current_user
from app.models import ApiKey, User
from app.schemas import ApiKeyIn, ApiKeyOut, LoginIn, NewApiKeyOut, SignupIn, TokenOut, UserOut
from app.security import check_password, create_token, hash_api_key, hash_password, new_api_key

router = APIRouter(tags=["Account"])

# Checked when the email is unknown, so a wrong email takes as long as a wrong password
# (otherwise the response time would tell an attacker which emails have accounts).
UNKNOWN_USER_HASH = hash_password("not-a-real-password")


@router.post("/auth/signup", response_model=TokenOut, status_code=201)
def signup(body: SignupIn, request: Request, db: Session = Depends(get_db)):
    ip_key = f"signup:{limits.client_ip(request)}"
    limits.check(ip_key, limits.SIGNUPS_PER_IP, "Too many new accounts from your network.")
    email = body.email.lower()
    if db.query(User).filter_by(email=email).first():
        raise HTTPException(409, "An account with this email already exists")
    user = User(name=body.name, email=email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    limits.record(ip_key)
    return TokenOut(token=create_token(user.id), user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower()
    ip_key, email_key = f"login:{limits.client_ip(request)}", f"login-failed:{email}"
    limits.check(ip_key, limits.LOGINS_PER_IP, "Too many sign-in attempts.")
    limits.check(email_key, limits.FAILED_LOGINS_PER_EMAIL, "Too many wrong passwords for this account.")
    limits.record(ip_key)

    user = db.query(User).filter_by(email=email).first()
    password_ok = check_password(body.password, user.password_hash if user else UNKNOWN_USER_HASH)
    if not user or not password_ok:
        limits.record(email_key)
        raise HTTPException(401, "Wrong email or password")
    limits.forget(email_key)
    return TokenOut(token=create_token(user.id), user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.get("/api-keys", response_model=list[ApiKeyOut])
def list_keys(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return db.query(ApiKey).filter_by(user_id=user.id).order_by(ApiKey.created_at.desc()).all()


@router.post("/api-keys", response_model=NewApiKeyOut, status_code=201)
def create_key(body: ApiKeyIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    key = new_api_key()
    row = ApiKey(user_id=user.id, name=body.name, prefix=key[:10], key_hash=hash_api_key(key))
    db.add(row)
    db.commit()
    return NewApiKeyOut(**ApiKeyOut.model_validate(row).model_dump(), key=key)


@router.delete("/api-keys/{key_id}", status_code=204)
def delete_key(key_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(ApiKey, key_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "API key not found")
    db.delete(row)
    db.commit()
