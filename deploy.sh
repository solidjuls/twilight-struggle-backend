#!/bin/bash
set -e

# ─── Configuration ───────────────────────────────────────────
PROJECT_ID="api-cron-service"
REGION="us-central1"

# ─── Environment selection ───────────────────────────────────
# Usage: ./deploy.sh prod | test
ENV="${1:-prod}"

if [[ "${ENV}" != "prod" && "${ENV}" != "test" ]]; then
  echo "❌ Usage: ./deploy.sh [prod|test]"
  exit 1
fi

SERVICE_NAME="twilight-struggle-backend-${ENV}"
IMAGE="gcr.io/${PROJECT_ID}/twilight-struggle-backend"

echo "🎯 Environment: ${ENV}"
echo "📋 Service: ${SERVICE_NAME}"

# ─── Non-sensitive env vars ──────────────────────────────────
ENV_VARS=(
  "NODE_ENV=production"
  "NEXT_PUBLIC_TOKEN_COOKIE_NAME=__access_token__"
  "SMTP_USER_JUNTA=its.junta@gmail.com"
  "SMTP_HOST=smtp.gmail.com"
  "SMTP_PORT=587"
  "SMTP_SECURE=true"
)

if [[ "${ENV}" == "prod" ]]; then
  ENV_VARS+=(
    "NEXT_PUBLIC_API_URL=https://twilight-struggle-backend-prod-346529809697.us-central1.run.app/api"
    "NEXT_PUBLIC_URL=https://twilight-struggle.com"
    "CORS_ORIGINS=https://twilight-struggle.com"
    "SHRKBOT_API_URL=https://shrkbot.com/api/twilight-struggle/v1"
    "GCP_PROJECT_ID=api-cron-service"
    "GCP_REGION=us-central1"
    "GMAIL_DAILY_SEND_LIMIT=300"
  )
else
  ENV_VARS+=(
    "NEXT_PUBLIC_API_URL=http://localhost:4002/api"
    "NEXT_PUBLIC_URL=http://localhost:3000"
  )
fi

# ─── Secret Manager mappings ─────────────────────────────────
# Format: ENV_VAR_NAME=secret-name:version
# Cloud Run resolves these to env vars at runtime — no code changes needed
#
# GCP Secret Manager free tier = 6 secret versions max (across ALL envs).
# 2 envs × 3 secrets = 6. APP_SECRETS is a JSON blob combining SMTP_PWD_JUNTA,
# SHRKBOT_API_KEY, and TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET — unpacked in main.ts.
# Do NOT add new secrets here without removing others or raising the limit.
SECRETS=(
  "DATABASE_URL=${ENV}-DATABASE_URL:latest"
  "JWT_SECRET=${ENV}-JWT_SECRET:latest"
  "APP_SECRETS=${ENV}-APP_SECRETS:latest"
)

# ─── Build --set-env-vars and --set-secrets flags ────────────
ENV_VARS_FLAGS=()
for var in "${ENV_VARS[@]}"; do
  ENV_VARS_FLAGS+=(--set-env-vars "${var}")
done

SECRETS_FLAGS=()
for secret in "${SECRETS[@]}"; do
  SECRETS_FLAGS+=(--set-secrets "${secret}")
done

# ─── Deploy ──────────────────────────────────────────────────
echo "📦 Building ${SERVICE_NAME} (${ENV})..."
gcloud builds submit --tag "${IMAGE}" --project "${PROJECT_ID}"

echo "🚀 Deploying ${SERVICE_NAME} to Cloud Run (${ENV})..."
gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" \
  --platform managed \
  --region "${REGION}" \
  --project "${PROJECT_ID}" \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 3 \
  "${ENV_VARS_FLAGS[@]}" \
  "${SECRETS_FLAGS[@]}"

echo ""
echo "✅ Deployed ${SERVICE_NAME} (${ENV})!"
echo "🔗 URL: $(gcloud run services describe ${SERVICE_NAME} --region ${REGION} --format 'value(status.url)')"

# ─── Cloud Tasks & Scheduler setup (run once per environment) ─
# Uncomment and run these manually after first deploy.
# They are idempotent — safe to re-run.
#
# SERVICE_URL=$(gcloud run services describe ${SERVICE_NAME} --region ${REGION} --format 'value(status.url)')
#
# # Create email queue (rate-limited to 2 dispatches/sec for Gmail)
# gcloud tasks queues create email-queue \
#   --project="${PROJECT_ID}" \
#   --location="${REGION}" \
#   --max-dispatches-per-second=2 \
#   --max-attempts=5 \
#   --min-backoff=60s \
#   --max-backoff=3600s \
#   --max-doublings=3
#
# # Create Discord queue (higher rate, Discord can handle it)
# gcloud tasks queues create discord-queue \
#   --project="${PROJECT_ID}" \
#   --location="${REGION}" \
#   --max-dispatches-per-second=5 \
#   --max-attempts=5 \
#   --min-backoff=30s \
#   --max-backoff=1800s \
#   --max-doublings=3
#
# # Create daily reminder scheduler job (9:00 AM UTC)
# gcloud scheduler jobs create http daily-reminders-${ENV} \
#   --project="${PROJECT_ID}" \
#   --location="${REGION}" \
#   --schedule="0 9 * * *" \
#   --uri="${SERVICE_URL}/api/tasks/daily-reminders" \
#   --http-method=POST \
#   --oidc-service-account-email="${ENV}-cloud-tasks@${PROJECT_ID}.iam.gserviceaccount.com" \
#   --oidc-token-audience="${SERVICE_URL}"
#
# # After creating queues, set SERVICE_URL and CLOUD_TASKS_SERVICE_ACCOUNT env vars:
# gcloud run services update ${SERVICE_NAME} \
#   --set-env-vars="SERVICE_URL=${SERVICE_URL},CLOUD_TASKS_SERVICE_ACCOUNT=${ENV}-cloud-tasks@${PROJECT_ID}.iam.gserviceaccount.com" \
#   --region=${REGION} \
#   --project=${PROJECT_ID}
