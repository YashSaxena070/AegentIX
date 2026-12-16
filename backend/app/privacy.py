"""Best-effort text masking for voluntarily supplied production examples."""
import re
from datetime import timedelta

from app.config import settings
from app.db import SessionLocal
from app.models import Observation, now


PATTERNS = (
    (re.compile(r'(?i)\b(?:bearer|basic)\s+\S+'), '[authorization]'),
    (re.compile(r'(?i)\b(?:password|api[_ -]?key|access[_ -]?token)\s*[:=]\s*\S+'), '[credential]'),
    (re.compile(r'(?i)[\w.+-]{1,128}@[\w.-]+\.\w+'), '[email]'),
    (re.compile(r'(?<!\w)\+?\d[\d .()\-]{6,}\d(?!\w)'), '[number]'),
)


def mask(text: str) -> str:
    for pattern, replacement in PATTERNS:
        text = pattern.sub(replacement, text)
    return text.strip()


def expire_observations() -> None:
    cutoff = now() - timedelta(days=max(1, settings.OBSERVATION_RETENTION_DAYS))
    with SessionLocal() as db:
        db.query(Observation).filter(Observation.created_at < cutoff).delete(synchronize_session=False)
        db.commit()
