FROM node:24-alpine AS build

WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
COPY apps/web/package.json apps/web/package.json
COPY apps/web/pnpm-lock.yaml apps/web/pnpm-lock.yaml
RUN pnpm --dir apps/web install --frozen-lockfile

COPY apps/web apps/web
ENV VITE_CONTROL_PLANE_BASE_URL=/api
RUN pnpm --dir apps/web build

FROM nginx:1.27-alpine

COPY deploy/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html

EXPOSE 80
