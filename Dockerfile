# syntax=docker/dockerfile:1
FROM node:22-alpine AS build

RUN corepack enable && corepack prepare pnpm@10.15.0 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json ./web/package.json

RUN pnpm install --frozen-lockfile

COPY web ./web

ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN pnpm --filter @pet/web build


FROM nginx:1.27-alpine AS runtime

ENV API_ORIGIN=http://127.0.0.1:8080 \
    PORT=80 \
    NGINX_ENVSUBST_FILTER=API_ORIGIN|PORT

COPY infra/docker/web.nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/web/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
