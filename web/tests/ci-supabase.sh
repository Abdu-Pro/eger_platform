#!/usr/bin/env bash
# Test-only GitHub-hosted runner. No linked project, persistent services or real users.
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?Requires ephemeral runner temporary directory}"
: "${GITHUB_ACTIONS:?Requires GitHub Actions}"
workdir=$(mktemp -d "$RUNNER_TEMP/eger-supabase.XXXXXX")
export SUPABASE_HOME="$workdir/supabase-home" SUPABASE_TELEMETRY_DISABLED=1 SUPABASE_EXPERIMENTAL_STACK_ENABLED=0
version=3.8.0
archive="supabase_${version}_linux_amd64.tar.gz"
base="https://github.com/supabase/cli/releases/download/v${version}"
# Pin the published GitHub release asset SHA-256, checked on 2026-12-24.
expected=2400039a779e802bd6b347e153162b6bc22e9961d160e3fabe14d032a9dffc96
curl --fail --silent --show-error --location --retry 1 --max-time 120 "$base/$archive" -o "$workdir/$archive"
(cd "$workdir" && printf '%s  %s\n' "$expected" "$archive" | sha256sum --check -)
tar -xzf "$workdir/$archive" -C "$workdir" supabase
cli="$workdir/supabase"
"$cli" --version
docker version --format 'Docker server: {{.Server.Version}}'
docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 eger-ci-local >/dev/null
cleanup(){ if "$cli" stop > "$workdir/stop.log" 2>&1; then echo 'Ephemeral Supabase stack stopped.'; else echo 'Stack stop did not confirm; ephemeral runner will be discarded.'; fi; docker network rm eger-ci-local >/dev/null 2>&1 || true; }
trap cleanup EXIT
# Do not print CLI connection strings, even though all keys are short-lived test values.
if ! "$cli" start --network-id eger-ci-local -x realtime,storage-api,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta > "$workdir/start.log" 2>&1; then
  echo 'Supabase startup did not complete. No authentication results are available.'
  # Report a bounded diagnostic category only; the raw log may contain generated keys.
  python - "$workdir/start.log" <<'PY'
import sys,re
raw=open(sys.argv[1],errors='replace').read()
s=raw.lower()
for line in raw.splitlines()[-25:]:
    if re.search(r'(?i)secret|token|password|api.?key|authorization|credential|jwt|cookie|postgres(?:ql)?://',line): continue
    line=re.sub(r'https?://[^\s"\']+', '[URL]', line)
    line=re.sub(r'[A-Za-z0-9_+/=-]{28,}', '[redacted identifier]', line)
    if line.strip():print('Startup:',line[:500])
for label,patterns in [('migration',('migration','sqlstate')),('image or network',('image','download','network','pull')),('health check',('health','timed out')),('configuration',('config','frozen','lockfile')),('permission',('permission','denied'))]:
 if any(p in s for p in patterns):print('Startup diagnostic category:',label)
PY
  exit 1
fi
echo 'Standard Docker-backed Supabase stack started.'
if ! "$cli" status -o env > "$workdir/connection.env" 2> "$workdir/status.err"; then
  echo 'Local status export failed; refusing to run account tests.'
  exit 1
fi
echo 'Local status exported privately.'
# Validate the provider endpoint is on loopback before touching any database.
python - "$workdir/connection.env" <<'PY'
import re,sys,urllib.parse
v={}
for line in open(sys.argv[1]):
 m=re.match(r'([A-Z_]+)=(.*)',line.strip())
 if m:v[m[1]]=m[2].strip('"\'')
for names in [('API_URL','SUPABASE_URL'),('DB_URL','POSTGRES_URL')]:
 candidate=next((v[k] for k in names if k in v),None)
 if not candidate or urllib.parse.urlparse(candidate).hostname not in ('localhost','127.0.0.1','::1'):
  raise SystemExit('Expected a loopback-only test URL; refusing to continue.')
print('Loopback-only test URLs verified.')
PY
image=$(docker inspect --format '{{.Config.Image}}' supabase_auth_eger-ci-test)
if [[ "$image" =~ gotrue:v2\.([0-9]+)\.([0-9]+) ]] && (( BASH_REMATCH[1] >= 200 )); then
  echo "Checked Auth v2.${BASH_REMATCH[1]}.${BASH_REMATCH[2]}"
else
  echo 'Cannot verify patched Auth runtime. Stop before fixture sign-in.'
  exit 1
fi
# The CLI serves custom templates from the local Docker gateway. Restart only
# the disposable Auth service once its gateway is fully started so startup
# template loading cannot race gateway readiness.
docker restart supabase_auth_eger-ci-test >/dev/null
for attempt in $(seq 1 30); do
  if [[ "$(docker inspect --format '{{.State.Health.Status}}' supabase_auth_eger-ci-test)" == healthy ]]; then break; fi
  if [[ "$attempt" == 30 ]]; then echo 'Auth did not recover after local restart.'; exit 1; fi
  sleep 1
done
echo 'Enabling deletion only in the disposable test stack.'
"$cli" db query "insert into eger_private.synthetic_privacy_enabled values (true)" > "$workdir/privacy-enable.log" 2>&1
"$cli" db query "insert into eger_private.pilot_fixture_enabled values (true)" > "$workdir/pilot-enable.log" 2>&1
echo 'Seeding fictional catalog entries.'
"$cli" db query "insert into public.eger_catalog (college,cycle,display_name,source,checked_on) values ('qa-fictional','Fall 2027','Synthetic QA College','https://qa.invalid/catalog',current_date), ('northfield','Fall 2027','Northfield University','https://northfield.invalid/catalog',current_date), ('harbor','Fall 2027','Harbor College','https://harbor.invalid/catalog',current_date), ('harbor','Fall 2026','Harbor College','https://harbor.invalid/catalog',current_date), ('meadow','Fall 2027','Meadow Institute','https://meadow.invalid/catalog',current_date), ('cedar','Fall 2027','Cedar Arts College','https://cedar.invalid/catalog',current_date) on conflict do nothing" > "$workdir/seed.log" 2>&1
"$cli" db query "update public.eger_catalog set admission_date='2027-01-15',admission_source='https://northfield.invalid/admission',aid_date='2027-01-05',aid_source='https://northfield.invalid/aid' where college='northfield' and cycle='Fall 2027'" > "$workdir/seed-dates.log" 2>&1
"$cli" db query "update public.eger_catalog set checked_on=current_date-91, admission_date='2027-03-12',admission_source='https://meadow.invalid/admission' where college='meadow' and cycle='Fall 2027'" > "$workdir/seed-stale.log" 2>&1
"$cli" db query "insert into public.eger_catalog (college,cycle,display_name,source,checked_on,admission_date,admission_source,aid_date,aid_source) values ('pine-junction','Fall 2027','Pine Junction University','https://pine.invalid/catalog',current_date,'2027-01-15','https://pine.invalid/admission','2027-01-05','https://pine.invalid/aid')" > "$workdir/pine.log" 2>&1
"$cli" db query "update public.eger_catalog c set facts=(select jsonb_object_agg(k,jsonb_build_object('value',v,'source','https://'||c.college||'.invalid/tests','checked_on',current_date)) from (values ('pine-junction','sat','optional'),('pine-junction','english','required'),('pine-junction','aid_route','need-based'),('pine-junction','aid_eligibility','may-apply'),('harbor','sat','required'),('harbor','aid_route','merit-based'),('harbor','cover_tuition','full'),('harbor','cover_living','excluded'),('harbor','cover_travel','excluded')) as fixture(slug,k,v) where slug=c.college) where c.college in ('pine-junction','harbor') and cycle='Fall 2027'" > "$workdir/exams.log" 2>&1
python tests/supabase-auth-smoke.py "$workdir/connection.env" "$cli"
