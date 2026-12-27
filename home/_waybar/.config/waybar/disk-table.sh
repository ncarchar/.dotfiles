#!/usr/bin/env bash
# Waybar custom module: free space on / plus a tooltip table of mounted filesystems.
set -eu

free=$(df -h --output=avail / | tail -n1 | tr -d ' ')

# Mount point goes last so paths with spaces survive; df -h is base 2, like the old module.
rows=$(df -h -x tmpfs -x devtmpfs -x squashfs -x overlay -x efivarfs --output=size,used,avail,pcent,target |
    tail -n +2 |
    awk '{
        mount = $5; for (i = 6; i <= NF; i++) mount = mount " " $i
        if (length(mount) > 20) mount = substr(mount, 1, 19) "~"
        printf "%-20s %6s %6s %6s %5s\n", mount, $1, $2, $3, $4
    }')
head=$(printf '%-20s %6s %6s %6s %5s\n%s' "MOUNT" "SIZE" "USED" "FREE" "USE%" "$(printf '%.0s-' {1..48})")

tip=$(printf '%s\n%s' "$head" "$rows" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g')
jq -nc --arg text "DSK $free" --arg tip "$tip" \
    '{text: $text, tooltip: ("<tt>" + $tip + "</tt>")}'
