FROM node:24-alpine

# pnpm is installed explicitly so the image does not depend on Corepack.
RUN npm install -g pnpm@11.8.0

WORKDIR /app

# Install dependencies first so the layer is cached.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

ENV NODE_ENV=production
ENV DATABASE_PATH=/data/councils.db
ENV PORT=3000

RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 3000

CMD ["pnpm", "start"]
