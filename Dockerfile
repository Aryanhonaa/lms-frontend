# LMS frontend image. Built on the server by deploy/docker/deploy.sh (production) and
# deploy/staging/deploy.sh (staging); no registry.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# next.config.ts bakes the /api/v1 and /uploads rewrite target into the build: the backend
# container's name on the shared Docker network. Browsers always call same-origin /api/v1.
ARG NEXT_PUBLIC_API_URL=http://backend:5000/api/v1
ARG NEXT_PUBLIC_USAGE_HEARTBEAT_INTERVAL_MS=45000
ARG NEXT_PUBLIC_USAGE_INACTIVITY_THRESHOLD_MS=300000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_USAGE_HEARTBEAT_INTERVAL_MS=$NEXT_PUBLIC_USAGE_HEARTBEAT_INTERVAL_MS \
    NEXT_PUBLIC_USAGE_INACTIVITY_THRESHOLD_MS=$NEXT_PUBLIC_USAGE_INACTIVITY_THRESHOLD_MS \
    NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "start"]
