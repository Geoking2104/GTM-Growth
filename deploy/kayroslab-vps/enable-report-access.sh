#!/usr/bin/env bash
# Use only the dedicated report mail settings already configured on this VPS.
set -euo pipefail
cd "$(dirname "$0")"
env_file=.env.local
compose=(docker compose --env-file "$env_file" -f docker-compose.prod.yml)
exec 9>.report-access.lock
flock -x 9

# Validate the effective production settings and authenticate without sending mail.
"${compose[@]}" run --rm --no-deps -T --entrypoint node gtm-growth --input-type=module - <<'JS'
import nodemailer from 'nodemailer';
import { smtpSettings } from './dist/report-access/mailer.js';
const missing = ['HOST','USER','PASSWORD','FROM'].map(k => 'REPORT_SMTP_' + k).filter(k => !process.env[k]);
if (missing.length) {
  console.error('Missing report mail settings: ' + missing.join(', '));
  process.exit(1);
}
const settings = smtpSettings();
if (!settings || settings.publicOrigin !== 'https://gtm.kayroslab.com' || (process.env.REPORT_ACCESS_SECRET || '').length < 32) {
  console.error('Check report SMTP settings, public origin and report signing secret.');
  process.exit(1);
}
const {host, port, user, password: pass} = settings;
const transport = nodemailer.createTransport({host, port, secure: port === 465, requireTLS: port !== 465, auth: {user, pass}, tls: {minVersion:'TLSv1.2'}, connectionTimeout:10000, socketTimeout:15000});
try { await transport.verify(); } catch { console.error('Report SMTP TLS or authentication failed.'); process.exitCode = 1; }
finally { transport.close(); }
JS
umask 077
backup=$(mktemp .env.local.backup.XXXXXX)
next=$(mktemp .env.local.next.XXXXXX)
trap 'rm -f "$backup" "$next"' EXIT
cp -p "$env_file" "$backup"
cp -p "$env_file" "$next"
sed -i '/^REPORT_ACCESS_ENABLED=/d' "$next"
printf '\nREPORT_ACCESS_ENABLED=true\n' >> "$next"
chmod 600 "$next"
mv "$next" "$env_file"
recreate() { "${compose[@]}" up -d --no-deps --no-build --force-recreate gtm-growth; }
if recreate; then
  for attempt in {1..30}; do
    if curl -fsS --max-time 4 http://127.0.0.1:4300/api/report-access/status 2>/dev/null | python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("enabled") is not True)' 2>/dev/null; then
      echo 'Report access enabled.'
      exit 0
    fi
    sleep 2
  done
fi
echo 'Report activation failed; restoring prior settings.' >&2
mv "$backup" "$env_file"
recreate
exit 1
