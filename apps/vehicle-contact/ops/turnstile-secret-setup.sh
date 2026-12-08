#!/usr/bin/env bash
# VC-ADR-093: store the Cloudflare Turnstile SECRET key in Secret Manager (p6vc-turnstile-secret) and let the core's runtime
# service account read it. Run ONCE by the owner in Cloud Shell (gcloud signed in as the owner). The key is typed with hidden
# input, never echoed, never written to a file or the shell history. Run again to replace the key (adds a new version).
# The next backend deploy mounts it (the deploy checks that the secret exists); only then switch the CAPTCHA ON in settings.
set -euo pipefail
PROJECT_ID="mt-iam-core-2026"
REGION="asia-southeast3"
SECRET="p6vc-turnstile-secret"
RUNTIME_EMAIL="p6vc-api-runtime@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud config set project "$PROJECT_ID" >/dev/null

echo "Paste the Turnstile SECRET key from the Cloudflare dashboard (input is hidden), then Enter:"
read -rs KEY
echo
if [ "${#KEY}" -lt 20 ]; then echo "The value looks too short - nothing saved."; exit 1; fi
if gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
  printf '%s' "$KEY" | gcloud secrets versions add "$SECRET" --data-file=- >/dev/null
  echo "New version added to ${SECRET}."
else
  printf '%s' "$KEY" | gcloud secrets create "$SECRET" --replication-policy=user-managed --locations="$REGION" --data-file=- >/dev/null
  echo "Secret ${SECRET} created."
fi
unset KEY
gcloud secrets add-iam-policy-binding "$SECRET" --member="serviceAccount:${RUNTIME_EMAIL}" \
  --role="roles/secretmanager.secretAccessor" >/dev/null
echo "The core's service account can read ${SECRET}. Done."
