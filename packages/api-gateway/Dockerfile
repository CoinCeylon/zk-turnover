FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/contracts-spec/package.json packages/contracts-spec/tsconfig.json ./packages/contracts-spec/
COPY packages/api-gateway/package.json packages/api-gateway/tsconfig.json ./packages/api-gateway/

RUN npm install --ignore-scripts

COPY packages/contracts-spec/src ./packages/contracts-spec/src
COPY packages/contracts-spec/test ./packages/contracts-spec/test
COPY packages/api-gateway/src ./packages/api-gateway/src

RUN npm --workspace=@zk-turnover/contracts-spec run build \
 && npm --workspace=@zk-turnover/api-gateway run build

FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts-spec/package.json ./packages/contracts-spec/
COPY --from=builder /app/packages/contracts-spec/dist ./packages/contracts-spec/dist
COPY --from=builder /app/packages/api-gateway/package.json ./packages/api-gateway/
COPY --from=builder /app/packages/api-gateway/dist ./packages/api-gateway/dist

RUN mkdir -p /app/data

EXPOSE 4000

CMD ["node", "packages/api-gateway/dist/index.js"]
