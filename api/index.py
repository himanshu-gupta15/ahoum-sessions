"""Vercel entry point for the Django API (hosted demo only; Docker runs gunicorn instead)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from config.wsgi import application as app  # noqa: E402, F401
