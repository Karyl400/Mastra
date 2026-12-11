FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps --ignore-scripts
COPY . .
ENV DEPLOY_TARGET=node
RUN npx mastra build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production DEPLOY_TARGET=node PORT=4111
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --legacy-peer-deps --ignore-scripts && npm cache clean --force
COPY --from=build /app/.mastra/output ./.mastra/output
RUN rm -rf .mastra/output/node_modules
COPY --from=build /app/public ./public
EXPOSE 4111
CMD ["node", ".mastra/output/index.mjs"]
