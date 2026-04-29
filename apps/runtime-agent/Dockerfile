# syntax=docker/dockerfile:1

FROM golang:1.22.9-alpine AS builder
WORKDIR /src
COPY go.mod ./
COPY main.go ./
RUN go build -o /out/runtime-agent ./main.go

FROM alpine:3.21
RUN apk add --no-cache git
RUN addgroup -S app && adduser -S app -G app
RUN mkdir -p /workspace && chown -R app:app /workspace
WORKDIR /workspace
COPY --from=builder /out/runtime-agent /usr/local/bin/runtime-agent
ENV RUNTIME_AGENT_PORT=8080
ENV WORKSPACE_ROOT=/workspace
EXPOSE 8080
USER app
ENTRYPOINT ["/usr/local/bin/runtime-agent"]
