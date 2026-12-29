FROM rust:1-slim-bookworm@sha256:e7e97f5b70b6b2ddad4aa07a235d2cf56863618ea254483aebf9e93fbac6f3bc AS kernel
WORKDIR /kernel
RUN rustup target add wasm32-unknown-unknown
COPY Cargo.toml Cargo.lock ./
COPY crates/ crates/
RUN cargo build --locked --offline --release --target wasm32-unknown-unknown -p earth-sim

FROM node:24-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data && chown node:node /data
COPY src/ src/
COPY web/ web/
COPY --from=kernel /kernel/target/wasm32-unknown-unknown/release/earth_sim.wasm web/earth_sim.wasm
USER node
ENV SAVE_DIR=/data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node","src/server.js"]
