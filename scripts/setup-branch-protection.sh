#!/usr/bin/env bash
# setup-branch-protection.sh — idempotent branch protection, merge settings and
# immutable tag rulesets for the Dirgha-AI repositories.
#
# Applies, per repository:
#   - merge settings: squash + rebase allowed, merge commits off, delete branch
#     on merge, auto-merge on, update branch on;
#   - main protection: PR required (0 approvals; independent review is enforced
#     by the required review-guard and river-review checks), enforce_admins on,
#     linear history, no force pushes, no deletions, conversation resolution,
#     required status checks per repository (strict: false);
#   - tag ruleset `immutable-release-tags` on refs/tags/v*: deletion,
#     non-fast-forward and update blocked, no bypass actors.
#
# Usage:
#   bash scripts/setup-branch-protection.sh [--check] [--dry-run] [--repo owner/name]...
#
# Default repositories: Dirgha-AI/dirgha, arniko, lokahi, savvy, abundance.
# Hetu is archived and skipped with a warning.
# Exit codes: 0 clean or applied, 1 drift (--check) or apply failure, 2 usage or
# missing admin permission (the dock PAT lacks Administration; run from an
# admin gh session).
set -uo pipefail

REPOS=()
CHECK=0
DRY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --check) CHECK=1; shift ;;
    --dry-run) DRY=1; shift ;;
    --repo) REPOS+=("$2"); shift 2 ;;
    -h|--help) sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "setup-branch-protection: unknown option $1" >&2; exit 2 ;;
  esac
done

if [ ${#REPOS[@]} -eq 0 ]; then
  REPOS=(Dirgha-AI/dirgha Dirgha-AI/arniko Dirgha-AI/lokahi Dirgha-AI/savvy Dirgha-AI/abundance)
fi

checks_for() {
  case "$1" in
    dirgha) echo '["lint","typecheck","unit","drift","secret-scan","review-guard","drift-gate / Drift gate (dirgha)","river-review"]' ;;
    arniko) echo '["lint","typecheck","unit","drift","secret-scan","review-guard","drift-gate / Drift gate (arniko)","river-review"]' ;;
    lokahi) echo '["lint","unit","dak-rust","drift","secret-scan","review-guard","drift-gate / Drift gate (lokahi)","river-review"]' ;;
    savvy) echo '["lint","unit","drift","secret-scan","review-guard","drift-gate / Drift gate (savvy)","river-review"]' ;;
    abundance) echo '["Release gate","Contract static analysis","drift-gate / Drift gate (abundance)"]' ;;
    *) echo '[]' ;;
  esac
}

protection_payload() {
  local repo="$1" name="${1##*/}" checks
  checks=$(checks_for "$name")
  cat <<EOF
{
  "required_status_checks": { "strict": false, "contexts": $checks },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "required_approving_review_count": 0,
    "dismiss_stale_reviews": false,
    "require_code_owner_reviews": false
  },
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
EOF
}

ruleset_payload() {
  cat <<'EOF'
{
  "name": "immutable-release-tags",
  "target": "tag",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/tags/v*"], "exclude": [] } },
  "rules": [{ "type": "deletion" }, { "type": "non_fast_forward" }, { "type": "update" }],
  "bypass_actors": []
}
EOF
}

DRIFT=0
FAILED=0

for repo in "${REPOS[@]}"; do
  name="${repo##*/}"
  echo "== $repo"
  if [ "$name" = "Hetu" ]; then
    echo "  skip: archived repository (successor: lokahi.witness)"
    continue
  fi
  info=$(gh api "repos/$repo" 2>/dev/null) || { echo "  error: cannot read $repo"; FAILED=1; continue; }
  archived=$(printf '%s' "$info" | python3 -c 'import json,sys; print(str(json.load(sys.stdin).get("archived", False)).lower())')
  if [ "$archived" = "true" ]; then
    echo "  skip: archived repository"
    continue
  fi
  admin=$(printf '%s' "$info" | python3 -c 'import json,sys; print(str(json.load(sys.stdin).get("permissions", {}).get("admin", False)).lower())')
  if [ "$admin" != "true" ]; then
    echo "  error: token has no admin permission on $repo (Administration: read and write is required)" >&2
    exit 2
  fi

  # 1. merge settings
  merge_drift=$(printf '%s' "$info" | python3 -c '
import json,sys
d=json.load(sys.stdin)
want={"allow_squash_merge":True,"allow_rebase_merge":True,"allow_merge_commit":False,"delete_branch_on_merge":True,"allow_auto_merge":True,"allow_update_branch":True}
print("1" if any(d.get(k)!=v for k,v in want.items()) else "0")')
  if [ "$merge_drift" = "1" ]; then
    DRIFT=1
    if [ "$CHECK" = "1" ]; then echo "  drift: merge settings"; elif [ "$DRY" = "1" ]; then echo "  would patch: merge settings"; else
      gh api -X PATCH "repos/$repo" -f allow_squash_merge=true -f allow_rebase_merge=true -f allow_merge_commit=false -f delete_branch_on_merge=true -f allow_auto_merge=true -f allow_update_branch=true >/dev/null && echo "  patched: merge settings" || { echo "  error: merge settings patch failed"; FAILED=1; }
    fi
  else
    echo "  ok: merge settings"
  fi

  # 2. main protection
  current=$(gh api "repos/$repo/branches/main/protection" 2>/dev/null || echo '')
  prot_drift=$(printf '%s' "$current" | python3 -c '
import json,sys
raw=sys.stdin.read().strip()
if not raw:
    print("1"); sys.exit(0)
try:
    d=json.loads(raw)
except Exception:
    print("1"); sys.exit(0)
if "message" in d and "required_status_checks" not in d:
    print("1"); sys.exit(0)
checks=json.loads(sys.argv[1])
ok = (
    d.get("enforce_admins",{}).get("enabled") is True
    and d.get("required_linear_history",{}).get("enabled") is True
    and d.get("allow_force_pushes",{}).get("enabled") is False
    and d.get("allow_deletions",{}).get("enabled") is False
    and d.get("required_conversation_resolution",{}).get("enabled") is True
    and d.get("required_pull_request_reviews") is not None
    and d.get("required_pull_request_reviews",{}).get("required_approving_review_count") == 0
    and sorted((d.get("required_status_checks") or {}).get("contexts", [])) == sorted(checks)
    and (d.get("required_status_checks") or {}).get("strict") is False
)
print("0" if ok else "1")' "$(checks_for "$name")")
  if [ "$prot_drift" = "1" ]; then
    DRIFT=1
    if [ "$CHECK" = "1" ]; then echo "  drift: main protection"; elif [ "$DRY" = "1" ]; then echo "  would put: main protection"; else
      payload=$(protection_payload "$repo")
      if printf '%s' "$payload" | gh api -X PUT "repos/$repo/branches/main/protection" --input - >/dev/null 2>&1; then
        echo "  applied: main protection"
      else
        echo "  error: main protection write failed (admin token required)" >&2; FAILED=1
      fi
    fi
  else
    echo "  ok: main protection"
  fi

  # 3. immutable tag ruleset
  rulesets=$(gh api "repos/$repo/rulesets" 2>/dev/null || echo '[]')
  rs_id=$(printf '%s' "$rulesets" | python3 -c '
import json,sys
try:
    d=json.load(sys.stdin)
except Exception:
    d=[]
for r in d if isinstance(d,list) else []:
    if r.get("name")=="immutable-release-tags":
        print(r.get("id")); break')
  rs_drift=1
  if [ -n "$rs_id" ]; then
    detail=$(gh api "repos/$repo/rulesets/$rs_id" 2>/dev/null || echo '{}')
    rs_drift=$(printf '%s' "$detail" | python3 -c '
import json,sys
try:
    d=json.load(sys.stdin)
except Exception:
    print("1"); sys.exit(0)
types=sorted(r.get("type") for r in d.get("rules",[]))
inc=(d.get("conditions") or {}).get("ref_name",{}).get("include",[])
ok = (d.get("enforcement")=="active" and d.get("target")=="tag" and types==["deletion","non_fast_forward","update"] and inc==["refs/tags/v*"] and not d.get("bypass_actors"))
print("0" if ok else "1")')
  fi
  if [ "$rs_drift" = "1" ]; then
    DRIFT=1
    if [ "$CHECK" = "1" ]; then echo "  drift: tag ruleset"; elif [ "$DRY" = "1" ]; then echo "  would ${rs_id:+put}${rs_id:-post}: tag ruleset"; else
      payload=$(ruleset_payload)
      if [ -n "$rs_id" ]; then
        if printf '%s' "$payload" | gh api -X PUT "repos/$repo/rulesets/$rs_id" --input - >/dev/null 2>&1; then echo "  applied: tag ruleset"; else echo "  error: tag ruleset update failed" >&2; FAILED=1; fi
      else
        if printf '%s' "$payload" | gh api -X POST "repos/$repo/rulesets" --input - >/dev/null 2>&1; then echo "  applied: tag ruleset"; else echo "  error: tag ruleset create failed" >&2; FAILED=1; fi
      fi
    fi
  else
    echo "  ok: tag ruleset"
  fi
done

if [ "$FAILED" = "1" ]; then exit 1; fi
if [ "$CHECK" = "1" ] && [ "$DRIFT" = "1" ]; then echo "setup-branch-protection: drift found"; exit 1; fi
if [ "$CHECK" = "1" ]; then echo "setup-branch-protection: clean"; fi
exit 0
