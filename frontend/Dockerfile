# The site on its own: nginx serves the built files and passes /api on to the backend.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.28-alpine
# Where nginx reaches the backend, from inside the Docker network.
ENV BACKEND_URL=http://backend:8000
COPY nginx/security-headers.conf /etc/nginx/security-headers.conf
# The image fills in BACKEND_URL and writes this to /etc/nginx/conf.d/default.conf when it starts.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
