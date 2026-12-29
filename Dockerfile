FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data && chown node:node /data
COPY src/ src/
COPY web/ web/
USER node
ENV SAVE_DIR=/data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node","src/server.js"]
