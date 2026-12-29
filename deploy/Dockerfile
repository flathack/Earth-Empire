FROM rust:1.99.1-alpine@sha256:44819b27be4c97b0e4d7203bd2e02c4820f97700211b6a37fb4c246a2de59383 AS cargo
WORKDIR /app
RUN rustup target add wasm32-unknown-unknown
COPY deploy/Cargo.toml deploy/Cargo.lock ./
COPY deploy/src/ src/
RUN cargo build --locked --release --lib --target wasm32-unknown-unknown

FROM cargo AS native
RUN cargo build --locked --release --bin earth-deploy

FROM alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS server
COPY --from=native /app/target/release/earth-deploy /usr/local/bin/earth-deploy
USER 65534:65534
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:8081/health || exit 1
ENTRYPOINT ["earth-deploy"]

FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS prototype
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data && chown node:node /data
COPY src/ src/
COPY web/ web/
USER node
ENV SAVE_DIR=/data
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node","src/server.js"]

FROM prototype AS bundle
USER root
COPY --from=cargo /app/target/wasm32-unknown-unknown/release/earth_deploy.wasm web/client.wasm
COPY deploy/start.js web/start.js
RUN sed -i 's|src="/main.js"|src="/start.js"|' web/index.html && \
    grep -q 'src="/start.js"' web/index.html && \
    mkdir -p web/vendor/three/examples && \
    cp -R node_modules/three/build node_modules/three/LICENSE web/vendor/three/ && \
    cp -R node_modules/three/examples/jsm web/vendor/three/examples/ && \
    cd web && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1 > /client-version

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS proxy
COPY --from=bundle /app/web/ /srv/
COPY --from=bundle /client-version /etc/caddy/client-version
COPY deploy/Caddyfile /etc/caddy/Caddyfile
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["sh","-ec","export CLIENT_VERSION=$(cat /etc/caddy/client-version); exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"]
