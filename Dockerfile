FROM node:22-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=10000
ENV ECOM_DATA_DIR=/data
EXPOSE 10000

RUN mkdir -p /data
CMD ["node", "server/index.js"]
