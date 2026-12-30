FROM rust:1-slim-bookworm@sha256:e7e97f5b70b6b2ddad4aa07a235d2cf56863618ea254483aebf9e93fbac6f3bc AS kernel
WORKDIR /kernel
RUN rustup target add wasm32-unknown-unknown
COPY Cargo.toml Cargo.lock ./
COPY crates/ crates/
RUN cargo fetch --locked
RUN cargo build --locked --offline --release --target wasm32-unknown-unknown -p earth-sim

RUN cargo build --locked --offline --release -p earth-server --bin earth-web

FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS figures
WORKDIR /app
COPY package*.json ./
RUN npm ci --include=dev --ignore-scripts
COPY web/ web/
RUN npm run build:worker

FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data && chown node:node /data
COPY src/ src/
COPY web/ web/
COPY --from=figures /app/web/near-worker.bundle.js web/near-worker.bundle.js
COPY --from=kernel /kernel/target/wasm32-unknown-unknown/release/earth_sim.wasm web/earth_sim.wasm
COPY --from=kernel /kernel/target/release/earth-web /usr/local/bin/earth-web
USER node
ENV SAVE_DIR=/data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["/usr/local/bin/earth-web"]
