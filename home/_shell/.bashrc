#!/bin/sh

# Only run for interactive shells
[[ $- == *i* ]] || return

export PATH="$HOME/.scripts:$PATH"

# Secrets (not committed); may be absent on some systems
[[ -f ~/.env ]] && source ~/.env

source ~/.shell/alias.sh
source ~/.shell/fzfconf.sh

if [[ "$(uname -s)" != "Darwin" ]]; then
    source ~/.shell/bleconf.sh
fi

bind 'set show-all-if-ambiguous on'

# disable shell exit on Ctrl+d
export IGNOREEOF=999

# history
shopt -s histappend
HISTFILESIZE=5000
HISTCONTROL=ignorespace:ignoredups
HISTTIMEFORMAT="%F %T "

# Scale QT & GDK Apps
export QT_SCALE_FACTOR=1.4
export GDK_SCALE=1.0
export GDK_DPI_SCALE=1.4

# direnv
eval "$(direnv hook bash)"

# prompt
eval "$(starship init bash --print-full-init)"

# pi (and other TUIs) set the terminal title via OSC 0 and never clear it on exit;
# restore a neutral title whenever tmux shows this shell's prompt again.
if [[ $- == *i* && -n $TMUX ]]; then
    __pi_reset_title() { printf '\033]0;%s\007' "${HOSTNAME}"; }
    PROMPT_COMMAND="__pi_reset_title${PROMPT_COMMAND:+; $PROMPT_COMMAND}"
fi

# manually alias zoxide
export _ZO_ECHO=1
eval "$(zoxide init bash --no-cmd)"
alias z="__zoxide_z"

# pi-bolt is installed by hand in ~/.pi-bolt, not via nix
# alias pi="pi-bolt"

todo() { mkdir -p "$HOME/todo" && touch "$HOME/todo/todo.md"; nvim "$HOME/todo/todo.md"; }

# atuin history
eval "$(atuin init bash --disable-up-arrow)"

if [[ $HOSTNAME == COV* ]]; then
    export PATH="/home/cvhew/.local/bin:$PATH"
    alias ps-copy="/mnt/c/WINDOWS/system32/clip.exe"
    export BROWSER="/mnt/c/Users/CVHEW/AppData/Local/Mozilla Firefox/firefox.exe"
    export JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStore=$HOME/.certs-java/ca-trust.p12 -Djavax.net.ssl.trustStorePassword=changeit"
    # Bun (pi-bolt) ships its own CA list; trust the system bundle (Zscaler, Covestro CAs)
    export NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
    export COV=1
    export wstore=/mnt/c/Store
    export whome=/mnt/c/Users/CVHEW
fi

# Pi-Bolt
export PATH="$HOME/.local/bin:$PATH"
