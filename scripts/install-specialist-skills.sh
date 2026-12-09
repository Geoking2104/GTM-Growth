#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
case "${1:-}" in
  codex) DEST="$PWD/.codex/skills" ;;
  claude) DEST="$PWD/.claude/skills" ;;
  *) echo "Usage: $0 {codex|claude} {all|skill-name}" >&2; exit 1 ;;
esac
selected="${2:-}"
names=(seo-project-setup seo-coach keyword-research keyword-clustering competitive-landscape competitor-analysis link-prospecting seo-audit ai-prompt-research ai-visibility-audit geo-readiness aeo-content-writer ai-crawler-analysis local-seo ga4-analytics gtm-tracking-audit campaign-strategist social-growth seo-report crm-journey ecommerce-growth growth-orchestrator accessibility-audit website-security-audit seo-release-regression international-seo mobile-first-audit javascript-seo-audit web-performance-audit image-seo-audit internal-link-optimization eeat-trust-audit html-validation-audit custom-audit-rules)
if [[ "$selected" != "all" ]]; then
  found=false
  for name in "${names[@]}"; do [[ "$name" != "$selected" ]] || found=true; done
  [[ "$found" == true ]] || { echo "Unknown skill" >&2; exit 1; }
  names=("$selected")
fi
mkdir -p "$DEST"
for name in "${names[@]}"; do
  if [[ -e "$DEST/$name" || -L "$DEST/$name" ]]; then echo "Skipping existing $DEST/$name"; continue; fi
  mkdir "$DEST/$name"
  cp "$ROOT/skills/$name/SKILL.md" "$DEST/$name/SKILL.md"
  echo "Installed $DEST/$name"
done
