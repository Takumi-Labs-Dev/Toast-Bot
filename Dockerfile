FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production TOAST_DATA_DIR=/app/data TOAST_DOCKER=1

COPY package*.json ./
RUN npm ci --omit=dev

COPY index.js ./
COPY bot ./bot
COPY dashboard ./dashboard

RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "index.js"]
