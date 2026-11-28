FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs game.mjs scenario.mjs ./
COPY public ./public
COPY vendor ./vendor
ENV HOST=0.0.0.0 PORT=8080 GAME_DATA=/data NODE_ENV=production
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.mjs"]
