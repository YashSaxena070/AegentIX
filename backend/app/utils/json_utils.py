import json
from typing import Any


def safe_json_loads(text: str, default: Any = None) -> Any:
    """Safely loads JSON from string, stripping markdown blocks if present."""
    if not text:
        return default
    clean = text.strip()
    if clean.startswith("```json"):
        clean = clean[7:]
    if clean.startswith("```"):
        clean = clean[3:]
    if clean.endswith("```"):
        clean = clean[:-3]
    clean = clean.strip()
    try:
        return json.loads(clean)
    except Exception:
        return default
