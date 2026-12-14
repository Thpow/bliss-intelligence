FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY slack/package.json slack/package-lock.json ./slack/
RUN npm --prefix slack ci --omit=dev

COPY . .
RUN addgroup -S meridian && adduser -S -u 10001 -G meridian meridian \
    && mkdir -p runtime vault mailbox \
    && chown -R meridian:meridian /app
USER meridian

EXPOSE 4317
CMD ["node", "server.mjs"]
