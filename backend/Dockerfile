FROM python:3.12-slim

WORKDIR /app

# Install build deps + AWS CLI (EKS auth) + kubelogin (AKS auth) + gke-gcloud-auth-plugin (GKE auth)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential g++ curl unzip gnupg apt-transport-https ca-certificates && \
    \
    # AWS CLI — for EKS exec credential
    curl "https://awscli.amazonaws.com/awscli-exe-linux-$(uname -m).zip" -o /tmp/awscliv2.zip && \
    unzip -q /tmp/awscliv2.zip -d /tmp && \
    /tmp/aws/install && \
    rm -rf /tmp/aws /tmp/awscliv2.zip && \
    \
    # kubelogin — for AKS exec credential (kubelogin converts spn/azurecli tokens)
    KUBELOGIN_VER=v0.1.6 && \
    ARCH=$(dpkg --print-architecture) && \
    curl -fsSL "https://github.com/Azure/kubelogin/releases/download/${KUBELOGIN_VER}/kubelogin-linux-${ARCH}.zip" \
        -o /tmp/kubelogin.zip && \
    unzip -q /tmp/kubelogin.zip -d /tmp/kubelogin && \
    mv "/tmp/kubelogin/bin/linux_${ARCH}/kubelogin" /usr/local/bin/kubelogin && \
    chmod +x /usr/local/bin/kubelogin && \
    rm -rf /tmp/kubelogin* && \
    \
    # gke-gcloud-auth-plugin — for GKE exec credential
    curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | \
        gpg --dearmor -o /usr/share/keyrings/cloud.google.gpg && \
    echo "deb [signed-by=/usr/share/keyrings/cloud.google.gpg] https://packages.cloud.google.com/apt cloud-sdk main" | \
        tee /etc/apt/sources.list.d/google-cloud-sdk.list && \
    apt-get update && \
    apt-get install -y --no-install-recommends google-cloud-cli-gke-gcloud-auth-plugin && \
    \
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
