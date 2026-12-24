FROM node:24-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends bash-completion ca-certificates curl git htop jq less procps python3 python3-pip python3-venv ripgrep unzip vim \
  && rm -rf /var/lib/apt/lists/*
RUN mkdir /workspace && chown node:node /workspace
USER node
WORKDIR /workspace
