#!/bin/sh
# Gera a configuração do Octane a partir dos exemplos versionados,
# trocando as URLs de localhost pelas deste ambiente.
# Só cria o que ainda não existe: um arquivo seu montado por volume não é sobrescrito.
set -eu

CONF="${OCTANE_CONF_DIR:-/usr/share/nginx/html/configuration}"

# Valores sem barra final (usados como estão no client-mode.json)
U_RAW="${PUBLIC_URL:-http://localhost:8080}"; U_RAW="${U_RAW%/}"
W_RAW="${PUBLIC_WS_URL:-ws://localhost:2096}"; W_RAW="${W_RAW%/}"
A_RAW="${PUBLIC_API_URL:-http://localhost:2096}"; A_RAW="${A_RAW%/}"

# Versões escapadas para o lado direito do sed (\ / & |)
esc() { printf '%s' "$1" | sed 's/[\\/&|]/\\&/g'; }
U=$(esc "$U_RAW")
W=$(esc "$W_RAW")
A=$(esc "$A_RAW")

render() {
  src="$CONF/$1"
  dst="$CONF/$2"
  [ -f "$dst" ] && return 0
  [ -f "$src" ] || { echo "[octane-config] faltando $src" >&2; exit 1; }
  # Reserva a URL da API para a substituição do endereço web não capturar seu localhost.
  sed \
    -e "${3:-}" \
    -e 's|http://localhost:2096|@PUBLIC_API_URL@|g' \
    -e 's|http://localhost/camera/photo/temp|http://localhost/gamedata/camera|g' \
    -e 's|http://localhost/gamedata/badgeparts/|http://localhost/gamedata/c_images/groupbadge/badgeparts/|g' \
    -e 's|http://localhost/habbo-imaging/badge/|http://localhost/gamedata/c_images/groupbadge/badge/|g' \
    -e 's|${image.library.url}album1584/|${image.library.url}|g' \
    -e "s|http://localhost|$U|g" \
    -e "s|ws://localhost:2096|$W|g" \
    -e "s|@PUBLIC_API_URL@|$A|g" \
    "$src" > "$dst"
}

if [ ! -f "$CONF/config.jsonc" ]; then
  if [ -f "$CONF/renderer-config.json" ] || [ -f "$CONF/ui-config.json" ]; then
    # O bootstrap legado lê os dois arquivos. Complete uma configuração parcial
    # com os endereços do ambiente e deixe o arquivo montado intacto.
    render config.example/server.jsonc renderer-config.json '/^[[:space:]]*\/\//d'
    if [ ! -f "$CONF/ui-config.json" ]; then printf '{}\n' > "$CONF/ui-config.json"; fi
  else
    mkdir -p "$CONF/config"
    render config.example/server.jsonc config/server.jsonc
    render config.example/hotel.jsonc config/hotel.jsonc
    render config.example/features.jsonc config/features.jsonc
    render config.example/data.jsonc config/data.jsonc
    render config.example.jsonc config.jsonc
  fi
fi

render hotlooks.example.json hotlooks.json
render news.example.json news.json

if [ ! -f "$CONF/client-mode.json" ]; then
  # Sem ofuscação nem modo seguro (mesmo padrão do instalador para um arquivo novo)
  cat > "$CONF/client-mode.json" <<EOF
{
    "distObfuscationEnabled": false,
    "secureAssetsEnabled": false,
    "secureApiEnabled": false,
    "apiBaseUrl": "${A_RAW}",
    "plainConfigBaseUrl": "${U_RAW}/configuration/",
    "plainGamedataBaseUrl": "${U_RAW}/gamedata/"
}
EOF
fi

echo "[octane-config] cliente configurado para ${U_RAW} (ws: ${W_RAW})"
