import uvicorn

from app.main import app
from app.main import settings


def main() -> None:
    uvicorn.run(
        app,
        host=settings.app_host,
        port=settings.app_port,
        reload=False,
        access_log=False,
        proxy_headers=False,
        loop="asyncio",
        http="h11",
    )


if __name__ == "__main__":
    main()
