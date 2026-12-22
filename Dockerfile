FROM node:24-alpine AS build
WORKDIR /app
ENV CI=true
RUN npm install -g pnpm@11.12.0
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_SITE_ORIGIN=http://localhost:5173
ENV VITE_SITE_ORIGIN=$VITE_SITE_ORIGIN
RUN pnpm build && pnpm build:console

FROM nginxinc/nginx-unprivileged:alpine AS client
COPY nginx/proxy.inc /etc/nginx/proxy.inc
COPY nginx/client.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

FROM nginxinc/nginx-unprivileged:alpine AS console
COPY nginx/proxy.inc /etc/nginx/proxy.inc
COPY nginx/console.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist-console /usr/share/nginx/html
