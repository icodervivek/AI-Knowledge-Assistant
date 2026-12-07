# Python version matches the local venv the requirements were pinned with
FROM python:3.14-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/app/.cache/huggingface

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# CPU-only PyTorch first: the default Linux wheel pulls in several GB of CUDA
# libraries the embedding and reranking models don't need
COPY requirements.txt .
RUN pip install --index-url https://download.pytorch.org/whl/cpu \
        "torch==$(grep -i '^torch==' requirements.txt | cut -d= -f3 | tr -d '\r')" \
    && pip install -r requirements.txt

# Copy source code
COPY . .

# Create required folders (data/, logs/, exports/ and vector_db/ are volumes in docker-compose)
RUN mkdir -p data/raw data/uploads/users data/processed data/chats logs exports vector_db

# Expose port
EXPOSE 8000

# The models load at startup, so give the first health check time
HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/openapi.json', timeout=5)"

# Start server
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]
