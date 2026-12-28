"""Run a queue worker separately from the web process with python -m app.worker."""
import asyncio
from app.operations import configure_logging

from app.runner import worker_loop

if __name__ == "__main__":
    configure_logging()
    asyncio.run(worker_loop())
