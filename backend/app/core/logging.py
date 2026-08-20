import logging
import sys
from typing import Any


class CustomFormatter(logging.Formatter):
    """Clean formatted logs with timestamp, level, and message."""

    def format(self, record: logging.LogRecord) -> str:
        base = f"[{self.formatTime(record, '%Y-%m-%d %H:%M:%S')}] [{record.levelname:<7}] {record.name}: {record.getMessage()}"
        if record.exc_info:
            base += "\n" + self.formatException(record.exc_info)
        return base


def get_logger(name: str) -> logging.Logger:
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(CustomFormatter())
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
    return logger


logger = get_logger("agentguard")


def log_event(event_name: str, **kwargs: Any) -> None:
    """Helper for structured event logging."""
    details = " ".join(f"{k}={v}" for k, v in kwargs.items())
    logger.info(f"EVENT:{event_name} {details}".strip())
