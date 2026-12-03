from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import PushSubscription, User
from ..schemas import PushSubscriptionIn
from ..security import get_current_user
from ..services.reminders import send_push, vapid_keys

router = APIRouter(prefix="/api/push", tags=["push"])


@router.get("/public-key")
def public_key():
    return {"public_key": vapid_keys()[0]}


@router.post("/subscribe", status_code=204)
def subscribe(body: PushSubscriptionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if sub is None:
        sub = PushSubscription(endpoint=body.endpoint)
        db.add(sub)
    sub.user_id, sub.p256dh, sub.auth = user.id, body.keys.p256dh, body.keys.auth
    db.commit()


@router.post("/unsubscribe", status_code=204)
def unsubscribe(body: PushSubscriptionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == body.endpoint, PushSubscription.user_id == user.id)
    )
    if sub:
        db.delete(sub)
        db.commit()


@router.post("/test")
def test_push(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """在设置页点“发一条测试通知”时调用。"""
    sent = send_push(db, user, {"title": "说说今天", "body": "提醒已经开好啦，到点我会来找你。", "url": "/"})
    db.commit()
    return {"sent": sent}
