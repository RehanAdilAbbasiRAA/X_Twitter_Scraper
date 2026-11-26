"""Entry point. `python server.py` or `uvicorn server:app --reload --reload-dir app`."""
import uvicorn

from app.config import get_settings
from app.main import app  # noqa: F401  (re-exported for `uvicorn server:app`)

if __name__ == "__main__":
    s = get_settings()
    uvicorn.run(app, host=s.host, port=s.port)
