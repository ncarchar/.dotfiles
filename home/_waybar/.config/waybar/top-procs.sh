#!/usr/bin/env bash
# Waybar custom module: bar text plus a tooltip listing the top processes,
# grouped by executable name (first word of the command line, basename). Usage: top-procs.sh cpu|mem
set -eu

case "${1:-}" in
cpu)
    # Second top sample = live usage; the first is an average since process start.
    rows=$(top -bcn2 -d1 -w512 -o %CPU | awk -v n="$(nproc)" '
        function nm(s) {
            if (s ~ /^\[/) { gsub(/[][]/, "", s); return s }
            sub(/:$/, "", s); sub(/^-/, "", s); sub(/.*\//, "", s)
            return s
        }
        /^top -/ { delete sum; delete cnt; idle = 100; body = 0 }
        /^%Cpu/ { for (i = 2; i <= NF; i++) if ($i ~ /^id,?$/) idle = $(i - 1) }
        /^ *PID / { body = 1; next }
        body && NF >= 12 {
            name = nm($12)
            sum[name] += $9 / n; cnt[name]++
        }
        END {
            printf "TOTAL %.0f\n", 100 - idle
            for (k in sum) printf "%.1f %d %s\n", sum[k], cnt[k], k
        }')
    label="CPU"
    col="CPU %"
    ;;
mem)
    rows=$(
        awk '/^MemTotal/ { t = $2 } /^MemAvailable/ { a = $2 } END { printf "TOTAL %.0f\n", (t - a) * 100 / t }' /proc/meminfo
        ps -eo rss=,args= | awk '
        function nm(s) {
            if (s ~ /^\[/) { gsub(/[][]/, "", s); return s }
            sub(/:$/, "", s); sub(/^-/, "", s); sub(/.*\//, "", s)
            return s
        }
        {
            name = nm($2)
            sum[name] += $1 / 1024; cnt[name]++
        } END { for (k in sum) printf "%.0f %d %s\n", sum[k], cnt[k], k }'
    )
    label="MEM"
    col="MiB"
    ;;
*)
    echo "usage: $0 cpu|mem" >&2
    exit 1
    ;;
esac

total=$(awk '/^TOTAL/ { print $2 }' <<<"$rows")
list=$(grep -v '^TOTAL' <<<"$rows" | sort -rn | head -10 |
    awk '{
        name = $3
        if (length(name) > 20) name = substr(name, 1, 19) "~"
        printf "%-20s %3s %7s\n", name, ($2 > 1 ? $2 : ""), $1
    }')
head=$(printf '%-20s %3s %7s\n%s' "PROCESS" "#" "$col" "$(printf '%.0s-' {1..32})")

# shortcut: names are cut by byte, so a multibyte name may split mid-character; fine for process names.
tip=$(printf '%s\n%s' "$head" "$list" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g')
jq -nc --arg text "$label ${total}%" --arg tip "$tip" \
    '{text: $text, tooltip: ("<tt>" + $tip + "</tt>")}'
