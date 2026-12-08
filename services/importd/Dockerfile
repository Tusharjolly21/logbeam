# Build from the repository root: docker build -f services/importd/Dockerfile .
FROM golang:1.24 AS build
WORKDIR /src
COPY services/importd/go.mod services/importd/go.sum ./
RUN go mod download
COPY services/importd/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /importd ./cmd/importd

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /importd /importd
EXPOSE 8789
ENTRYPOINT ["/importd"]
