FROM node:24-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates chromium fonts-liberation fonts-noto-color-emoji procps \
  && rm -rf /var/lib/apt/lists/*
RUN npm install --global agent-browser@0.45.1
COPY relay.js /opt/relay.js
RUN mkdir /profile && chown node:node /profile
ENV HOME=/profile \
  AGENT_BROWSER_EXECUTABLE_PATH=/usr/bin/chromium \
  AGENT_BROWSER_PROFILE=/profile/chromium \
  AGENT_BROWSER_ARGS=--no-sandbox \
  AGENT_BROWSER_STREAM_PORT=9333 \
  AGENT_BROWSER_STREAM_QUALITY=60 \
  AGENT_BROWSER_NO_VERSION_CHECK=1
USER node
WORKDIR /tmp
