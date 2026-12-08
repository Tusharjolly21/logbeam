# Build from the repository root: docker build -f services/ingestd/Dockerfile .
FROM golang:1.24 AS build
WORKDIR /src
COPY services/ingestd/go.mod ./
RUN go mod download
COPY services/ingestd/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /ingestd ./cmd/ingestd

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /ingestd /ingestd
EXPOSE 8790
ENTRYPOINT ["/ingestd"]
