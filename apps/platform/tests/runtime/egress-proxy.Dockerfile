# Local native-test sidecar only; production images do not consume this build.
# Retain Miniflare's pinned proxy filesystem and replace only its binary.
FROM golang:1.25.6-bookworm@sha256:f4490d7b261d73af4543c46ac6597d7d101b6e1755bcdd8c5159fda7046b6b3e AS builder
ADD --checksum=sha256:e0a08fe6e91a95c3c323de93f84311fa2366bb687f77e1e32ceb809560086473 https://codeload.github.com/cloudflare/proxy-everything/tar.gz/3cb11951c249ef0b2485fa00a2ab9cad2117f7b4 /tmp/source.tar.gz
WORKDIR /app
RUN tar -xzf /tmp/source.tar.gz --strip-components=1 -C /app
COPY egress-proxy-transparent-sockets.patch /tmp/correction.patch
RUN git apply --unidiff-zero --check /tmp/correction.patch && git apply --unidiff-zero /tmp/correction.patch
RUN CGO_ENABLED=0 go build -ldflags="-s -w -buildid=" -tags=nethttpomithttp2 -trimpath -o /proxy-everything .

FROM cloudflare/proxy-everything:3cb1195@sha256:0ef6716c52430096900b150d84a3302057d6cd2319dae7987128c85d0733e3c8
COPY --from=builder /proxy-everything /proxy-everything
