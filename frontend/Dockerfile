# The result is plain files, so it can be built on any machine for any other.
FROM --platform=$BUILDPLATFORM node:24-alpine AS dev
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

FROM dev AS build
# Empty on purpose: dashboard and API share one address.
ENV VITE_API_BASE_URL=""
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
USER 1000
EXPOSE 8080
