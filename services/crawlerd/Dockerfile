# Build from the repository root: docker build -f services/crawlerd/Dockerfile .
FROM golang:1.24 AS build
WORKDIR /src
COPY services/crawlerd/go.mod services/crawlerd/go.sum ./
RUN go mod download
COPY services/crawlerd/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /crawlerd ./cmd/crawlerd

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /crawlerd /crawlerd
EXPOSE 8788
ENTRYPOINT ["/crawlerd"]
