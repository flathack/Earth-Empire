# Compose supplies the actual game image, including its compiled earth_sim.wasm.
FROM prototype AS bundle
USER root
WORKDIR /app
RUN kernel=$(node --input-type=module -e 'import {kernelIntegrity} from "./web/kernel.js"; process.stdout.write(kernelIntegrity)') && \
    sed -i "/<meta charset/a <meta name=\"earth-kernel\" content=\"$kernel\">" web/index.html && \
    grep -q 'name="earth-kernel"' web/index.html && \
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
