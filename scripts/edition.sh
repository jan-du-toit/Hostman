# Sourced by setup-linux.sh. Read from the terminal even for a piped bootstrap.
choose_edition() {
  local answer=""
  if [[ -z "$EDITION" && -r "$INSTALL/edition" ]]; then
    EDITION="$(cat "$INSTALL/edition")"
  fi
  if ((UPDATING)); then
    EDITION="${EDITION:-cli}"
    return
  fi
  if [[ -z "$EDITION" ]]; then
    if [[ -t 0 ]]; then
      read -rp 'Install Hostman Desktop or CLI? [desktop/CLI] ' answer || true
    fi
    case "${answer,,}" in
      d|desktop) EDITION=desktop ;;
      ""|c|cli) EDITION=cli ;;
      *) echo 'Choose desktop or cli.' >&2; return 1 ;;
    esac
  fi
  if [[ "$EDITION" == desktop ]]; then
    [[ "$WEB_GUI" != no ]] || { echo 'Desktop needs the local dashboard.' >&2; return 1; }
    WEB_GUI=yes
  elif [[ -z "$WEB_GUI" && -t 0 ]]; then
    answer=""
    read -rp 'Install the local web GUI with Hostman CLI? [y/N] ' answer || true
    case "${answer,,}" in
      y|yes) WEB_GUI=yes ;;
      n|no) WEB_GUI=no ;;
      "") WEB_GUI="" ;; # Preserve any existing preference.
      *) echo 'Choose yes or no.' >&2; return 1 ;;
    esac
  fi
}
