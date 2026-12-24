const { createInterface } = require("node:readline");

const socket = new WebSocket(`ws://127.0.0.1:${process.env.AGENT_BROWSER_STREAM_PORT}/?pacing=ack&maxFps=12`);
socket.onmessage = ({ data }) => process.stdout.write(`${data}\n`);
socket.onclose = () => process.exit(0);
socket.onerror = () => process.exit(1);
socket.onopen = () =>
  createInterface({ input: process.stdin })
    .on("line", (line) => socket.send(line))
    .on("close", () => process.exit(0));
