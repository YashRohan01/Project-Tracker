import uvicorn

from app.common.config.settings import get_settings


def main() -> None:
    settings = get_settings()
    uvicorn.run(
        "gateway:create_app",
        factory=True,
        app_dir="api-gateway",
        host=settings.host,
        port=settings.port,
        reload=settings.dev_reload,
        # Our own request log leaves query strings out; uvicorn's wouldn't.
        access_log=False,
        server_header=False,
    )


if __name__ == "__main__":
    main()
