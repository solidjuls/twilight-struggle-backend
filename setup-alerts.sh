#!/bin/bash
set -e

# ─── Configuration ───────────────────────────────────────────
PROJECT_ID="api-cron-service"
REGION="us-central1"
TMPDIR=$(mktemp -d)

# ensure all alpha components are installed
gcloud components install alpha --quiet

cleanup() { rm -rf "$TMPDIR"; }
trap cleanup EXIT

echo "🔔 Setting up Cloud Monitoring alerts for project: ${PROJECT_ID}"

# ─── Helper: write YAML and create policy ────────────────────
create_policy() {
  local name="$1"
  local file="$TMPDIR/$2.yaml"
  cat > "$file"
  echo "📊 Creating: ${name}..."
  gcloud alpha monitoring policies create \
    --project="${PROJECT_ID}" \
    --quiet \
    --policy-from-file="$file"
}

# ─── 1. CPU Warning (>80% for 5 min) ────────────────────────
create_policy "CPU Warning > 80%" "cpu-warning" <<EOF
displayName: "Cloud Run - CPU Warning > 80%"
conditions:
  - displayName: "CPU above 80% for 5 min"
    conditionThreshold:
      filter: 'resource.type = "cloud_run_revision" AND metric.type = "run.googleapis.com/container/cpu/utilizations"'
      comparison: COMPARISON_GT
      thresholdValue: 0.8
      duration: 300s
      aggregations:
        - alignmentPeriod: 60s
          perSeriesAligner: ALIGN_PERCENTILE_95
combiner: AND
alertStrategy:
  autoClose: 1800s
EOF

# ─── 2. CPU Critical (>95% for 1 min) ───────────────────────
create_policy "CPU Critical > 95%" "cpu-critical" <<EOF
displayName: "Cloud Run - CPU CRITICAL > 95%"
conditions:
  - displayName: "CPU above 95% for 1 min"
    conditionThreshold:
      filter: 'resource.type = "cloud_run_revision" AND metric.type = "run.googleapis.com/container/cpu/utilizations"'
      comparison: COMPARISON_GT
      thresholdValue: 0.95
      duration: 60s
      aggregations:
        - alignmentPeriod: 60s
          perSeriesAligner: ALIGN_PERCENTILE_95
combiner: AND
alertStrategy:
  autoClose: 1800s
EOF

# ─── 3. Memory Critical (>90% for 1 min) ────────────────────
create_policy "Memory Critical > 90%" "memory-critical" <<EOF
displayName: "Cloud Run - Memory CRITICAL > 90%"
conditions:
  - displayName: "Memory above 90% for 1 min"
    conditionThreshold:
      filter: 'resource.type = "cloud_run_revision" AND metric.type = "run.googleapis.com/container/memory/utilizations"'
      comparison: COMPARISON_GT
      thresholdValue: 0.9
      duration: 60s
      aggregations:
        - alignmentPeriod: 60s
          perSeriesAligner: ALIGN_PERCENTILE_95
combiner: AND
alertStrategy:
  autoClose: 1800s
EOF

# ─── 4. HTTP 5xx Errors (>5 in 5 min) ──────────────────────
create_policy "HTTP 5xx Errors" "http-5xx" <<EOF
displayName: "Cloud Run - HTTP 5xx Errors"
conditions:
  - displayName: "5xx errors > 5 in 5 min"
    conditionThreshold:
      filter: 'resource.type = "cloud_run_revision" AND metric.type = "run.googleapis.com/request_count" AND metric.labels.response_code_class = "5xx"'
      comparison: COMPARISON_GT
      thresholdValue: 5
      duration: 300s
      aggregations:
        - alignmentPeriod: 300s
          perSeriesAligner: ALIGN_SUM
combiner: AND
alertStrategy:
  autoClose: 1800s
EOF

# ─── 5. Max Instances Reached (>2 for 2 min, i.e. at 3) ─────
create_policy "Max Instances Reached" "max-instances" <<EOF
displayName: "Cloud Run - Max Instances Reached"
conditions:
  - displayName: "Instance count above 2 (at max 3)"
    conditionThreshold:
      filter: 'resource.type = "cloud_run_revision" AND metric.type = "run.googleapis.com/container/instance_count"'
      comparison: COMPARISON_GT
      thresholdValue: 2
      duration: 120s
      aggregations:
        - alignmentPeriod: 60s
          perSeriesAligner: ALIGN_MAX
combiner: AND
alertStrategy:
  autoClose: 1800s
EOF

# ─── 6. Log-based metric for exceptions ─────────────────────
echo "📊 Creating log-based metric for exceptions..."
gcloud logging metrics create cloud_run_exceptions \
  --project="${PROJECT_ID}" \
  --quiet \
  --description="Count of exception logs in Cloud Run" \
  --log-filter='resource.type="cloud_run_revision" AND (severity=ERROR OR severity=CRITICAL OR textPayload=~"Error" OR textPayload=~"Exception" OR jsonPayload.message=~"Error" OR jsonPayload.message=~"Exception")'

# ─── 7. Exception Alert ─────────────────────────────────────
create_policy "Exceptions Detected" "exceptions" <<EOF
displayName: "Cloud Run - Exceptions Detected"
conditions:
  - displayName: "Any exception in logs"
    conditionThreshold:
      filter: 'resource.type = "cloud_run_revision" AND metric.type = "logging.googleapis.com/user/cloud_run_exceptions"'
      comparison: COMPARISON_GT
      thresholdValue: 0
      duration: 60s
      aggregations:
        - alignmentPeriod: 60s
          perSeriesAligner: ALIGN_SUM
combiner: AND
alertStrategy:
  autoClose: 1800s
EOF

echo ""
echo "✅ Alert policies created!"
echo "📋 View alerts at: https://console.cloud.google.com/monitoring/alerting/policies?project=${PROJECT_ID}"
echo ""
echo "Note: Alerts will appear in Cloud Monitoring dashboard."
echo "To add email notifications later, edit each policy in the console."
