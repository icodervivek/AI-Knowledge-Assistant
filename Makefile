COMPOSE = docker compose --env-file client/.env

.PHONY: install run reindex eval lint claim mcp docker-build docker-up docker-down docker-logs

# Install backend and frontend dependencies
install:
	cd server && python -m venv venv && venv/Scripts/python -m pip install -r requirements.txt
	cd client && npm install

# Start backend + frontend (Windows PowerShell)
run:
	powershell -ExecutionPolicy Bypass -File scripts/run.ps1

# Rebuild the whole index with the admin API_KEY from server/.env
reindex:
	powershell -ExecutionPolicy Bypass -File scripts/reindex.ps1

# Evaluation report → server/exports/eval_report.png
eval:
	powershell -ExecutionPolicy Bypass -File scripts/eval.ps1

# Type-check and lint the frontend
lint:
	cd client && npx tsc --noEmit && npx eslint app proxy.ts

# Assign pre-multi-user uploads to an account: make claim EMAIL=you@example.com
claim:
	cd server && venv/Scripts/python -m tools.claim_uploads $(EMAIL)

# Run the MCP server manually (normally your AI tool launches it): make mcp TOKEN=aka_pat_...
mcp:
	cd server && AKA_TOKEN=$(TOKEN) venv/Scripts/python mcp_server.py

docker-build:
	$(COMPOSE) build

docker-up:
	$(COMPOSE) up -d

docker-down:
	$(COMPOSE) down

docker-logs:
	$(COMPOSE) logs -f
