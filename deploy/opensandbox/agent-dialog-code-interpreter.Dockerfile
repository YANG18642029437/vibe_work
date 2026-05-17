FROM sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2

WORKDIR /opt/vibe-work/agent-dialog

ENV AGENT_DIALOG_HOST=0.0.0.0
ENV AGENT_DIALOG_PORT=8787

COPY apps/agent-dialog/package.json ./package.json
COPY apps/agent-dialog/pnpm-lock.yaml ./pnpm-lock.yaml
COPY apps/agent-dialog/tsconfig.json ./tsconfig.json
COPY deploy/local-fake/fix-node-pty-permissions.sh /opt/scripts/dev/fix-node-pty-permissions.sh

RUN npm install -g pnpm@10.33.0 node-gyp@11.4.2 @openai/codex@0.128.0 \
  && pnpm install --frozen-lockfile

COPY apps/agent-dialog/src ./src
COPY deploy/opensandbox/start-agent-dialog-code-interpreter.sh /usr/local/bin/start-agent-dialog-code-interpreter.sh

RUN pnpm build \
  && chmod +x /usr/local/bin/start-agent-dialog-code-interpreter.sh

EXPOSE 8080 8787

ENTRYPOINT ["/usr/local/bin/start-agent-dialog-code-interpreter.sh"]
