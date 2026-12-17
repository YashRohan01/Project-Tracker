# Site and API in one image, for Render (see render.yaml). On your own computer, docker-compose.yml runs them as two.
FROM node:24-slim AS site
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOST=0.0.0.0
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=site /app/frontend/dist /app/frontend/dist
RUN useradd --system app
USER app
EXPOSE 8000
CMD ["python", "main.py"]
