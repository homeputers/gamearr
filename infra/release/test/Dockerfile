FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3-libtorrent qbittorrent-nox && rm -rf /var/lib/apt/lists/*
COPY fixture.py /fixture.py
CMD ["python3", "/fixture.py"]
