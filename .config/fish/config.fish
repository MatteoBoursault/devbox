# MODE VI
fish_vi_key_bindings

set -g fish_greeting

# INIT
starship init fish | source
zoxide init fish --cmd cd | source

# ENV
if test -f ~/.secrets/.env
    for line in (cat ~/.secrets/.env)
        set kv (string split -m 1 '=' -- $line)
        if test (count $kv) -eq 2
            set -gx $kv[1] $kv[2]
        end
    end
end
fish_add_path ~/.local/bin
fish_add_path ~/scripts
set -gx STARSHIP_CONFIG ~/.config/starship/starship.toml
set -gx PI_CODING_AGENT_DIR ~/.config/pi
set -gx PI_HERMES_CONSOLIDATION_LOCK_DIR ~/.cache/pi/locks
set -gx EDITOR nvim

# ABBREVIATIONS
abbr -a ls 'eza --icons --group-directories-first'
abbr -a ll 'eza -la --icons --git --group-directories-first'
abbr -a lt 'eza -la --icons --tree --level=2 --group-directories-first'
abbr -a ps 'procs'
abbr -a htop 'btop'
abbr -a find 'fd'
abbr -a grep 'rg'
abbr -a netw 'bandwhich'
abbr -a regex 'grex'
abbr -a rm 'trash'
abbr -a gap 'git commit --amend --no-edit && git push --force-with-lease'
abbr -a gt 'git status'
abbr -a gd 'git diff'
abbr -a gl 'git log --oneline'

# HISTORY
source ~/.config/fish/functions/skim_key_bindings.fish
bind -M default \cr skim-history-widget
bind -M insert \cr skim-history-widget

# TODO_devbox: herdr (officiel) ne sait lancer qu'un shell dans un nouvel onglet,
# pas une commande directe (discussion herdrdev/herdr#1695). launch-in-herdr.sh crée donc l'onglet
# avec `--env HERDR_LAUNCH_CMD=<commande>` et on l'exécute ici, au démarrage du shell
# (avant l'invite) → pas de course. À retirer quand herdr aura `pane.split --argv`.
if set -q HERDR_LAUNCH_CMD
    set -l cmd "$HERDR_LAUNCH_CMD"
    set -e HERDR_LAUNCH_CMD
    eval $cmd
end
