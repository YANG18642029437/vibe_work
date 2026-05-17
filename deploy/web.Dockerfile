FROM public.ecr.aws/docker/library/node:24-alpine AS build

ARG NPM_CONFIG_REGISTRY=https://registry.npmmirror.com
ARG HTTP_PROXY
ARG HTTPS_PROXY
ARG ALL_PROXY
ARG NO_PROXY
ARG http_proxy
ARG https_proxy
ARG all_proxy
ARG no_proxy

WORKDIR /workspace
ENV npm_config_registry=${NPM_CONFIG_REGISTRY}
RUN npm install -g pnpm@10.33.0 --registry="${NPM_CONFIG_REGISTRY}" \
  && pnpm config set registry "${NPM_CONFIG_REGISTRY}"
COPY apps/web/package.json apps/web/package.json
COPY apps/web/pnpm-lock.yaml apps/web/pnpm-lock.yaml
RUN pnpm --dir apps/web install --frozen-lockfile

COPY apps/web apps/web
ENV VITE_CONTROL_PLANE_BASE_URL=/api
RUN pnpm --dir apps/web build

FROM public.ecr.aws/docker/library/nginx:1.27-alpine

COPY deploy/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html

EXPOSE 80
