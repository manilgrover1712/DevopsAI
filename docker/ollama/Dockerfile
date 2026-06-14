FROM ollama/ollama:latest

# Fixes TLS failures when the network uses Cloudflare Gateway MITM.
COPY certs/cloudflare-gateway-ca.crt /usr/local/share/ca-certificates/cloudflare-gateway-ca.crt
RUN update-ca-certificates

