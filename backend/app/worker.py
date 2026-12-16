"""Run a queue worker separately from the web process with python -m app.worker."""
import asyncio
import logging

from app.runner import worker_loop

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(worker_loop())
