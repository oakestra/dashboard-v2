# syntax=docker/dockerfile:1
#
# Build context: this directory. @oakestra/* comes from GitHub Packages and needs a token. It is passed
# as a build secret, so it stays out of the image:
#
#   NODE_AUTH_TOKEN=$(gh auth token) docker build --secret id=NODE_AUTH_TOKEN -t addon-__NAME__-ui .

# The bundle is the same for every platform, so build it once on the build host instead of under
# QEMU, where native bundler bindings can crash.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
RUN npm install --global pnpm@__PNPM_VERSION__
# pnpm only expands ${VAR} in credentials of the user config. This is the placeholder, the secret mount
# below provides the value.
RUN printf '//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}\n' > /root/.npmrc
WORKDIR /app

# Commit pnpm-lock.yaml (run `pnpm install` once): the image builds from it.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=secret,id=NODE_AUTH_TOKEN,env=NODE_AUTH_TOKEN,required=true \
    pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# Addon UI contract: plain HTTP on port 80, reachable as addonui-<name> on the dashboard network.
FROM nginx:1.30-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
# The nginx image renders templates/*.template with envsubst on start. Both variables must be
# defined, or the literal ${...} would end up in the config. API_UPSTREAM stays empty for a UI-only
# addon; set it to the backend's URL to enable /api/.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
ENV API_UPSTREAM=""

EXPOSE 80
