# The API on its own. The site is built by frontend/Dockerfile.
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOST=0.0.0.0
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# /data is for a SQLite file. A new volume mounted there takes over this ownership.
RUN useradd --system app && mkdir /data && chown app /data
USER app
EXPOSE 8000
CMD ["python", "main.py"]
