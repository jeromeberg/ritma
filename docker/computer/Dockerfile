FROM node:24-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    bash-completion ca-certificates curl git htop iproute2 jq less nano nftables procps python3 python3-pip python3-venv ripgrep sudo unzip vim \
    dbus-x11 firefox-esr fonts-dejavu-core fonts-liberation fonts-noto-color-emoji lxpanel lxterminal openbox pcmanfm python3-pil python3-xlib x11-utils xdotool xvfb \
  && rm -rf /var/lib/apt/lists/*
COPY firefox-policies.json /etc/firefox/policies/policies.json
RUN printf 'node ALL=(ALL) NOPASSWD:ALL\nDefaults env_keep += "DISPLAY"\n' > /etc/sudoers.d/agent \
  && chmod 440 /etc/sudoers.d/agent \
  && visudo --check \
  && mkdir /workspace && chown node:node /workspace
USER node
WORKDIR /workspace
