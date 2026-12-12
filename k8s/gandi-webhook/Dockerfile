FROM golang:1.26-alpine AS builder
WORKDIR /build
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 GOOS=linux go build -o webhook .

FROM alpine:3.19
COPY --from=builder /build/webhook /webhook
# Not root: the server listens on an unprivileged port (--secure-port, k8s/gandi-webhook.yaml) and
# reads the serving certificate from a mounted secret. A numeric id needs no passwd entry.
USER 65532:65532
ENTRYPOINT ["/webhook"]
