from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..schemas import LoginIn, ProfileUpdate, RegisterIn, TokenOut, UserOut, _check_tz
from ..security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/api", tags=["auth"])


@router.post("/auth/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "该邮箱已注册")
    try:
        tz = _check_tz(body.timezone) or "Asia/Shanghai"
    except ValueError:
        tz = "Asia/Shanghai"
    user = User(email=email, hashed_password=hash_password(body.password), display_name=body.display_name, timezone=tz)
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_access_token(user.id))


def _login(email: str, password: str, db: Session) -> TokenOut:
    user = db.scalar(select(User).where(User.email == email.lower()))
    if user is None or not verify_password(password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "邮箱或密码错误")
    return TokenOut(access_token=create_access_token(user.id))


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    return _login(body.email, body.password, db)


@router.post("/auth/token", response_model=TokenOut, include_in_schema=False)
def token(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """供 /docs 页面的 Authorize 按钮使用。"""
    return _login(form.username, form.password, db)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = body.model_dump(exclude_unset=True)
    if "avatar" in data and body.avatar is not None:
        data["avatar"] = body.avatar.model_dump()
    if "reminder_time" in data:
        user.last_reminded_on = None  # 改了时间，今天可以按新时间再提醒一次
    for k, v in data.items():
        setattr(user, k, v)
    db.commit()
    return user
