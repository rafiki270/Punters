FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PUNTERS_DATA=/data PORT=4400
# ffmpeg gives uploaded videos a poster frame and a length. Everything else works
# without it, so it is opt-in: docker build --build-arg FFMPEG=1 .
ARG FFMPEG=0
RUN if [ "$FFMPEG" = "1" ]; then apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*; fi
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/shared shared
COPY --from=build /app/server server
COPY --from=build /app/web/dist web/dist
VOLUME /data
EXPOSE 4400
CMD ["node", "server/src/index.ts"]
