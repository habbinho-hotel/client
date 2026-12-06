# Hotel em Docker (Polaris + Octane): só o essencial

Este guia descreve o fluxo integrado anterior. Para editar ou construir o client, veja o [README atual](../README.md).

Três containers: **db** (MariaDB 11.4), **polaris** (emulador, Java 25) e **client** (Octane buildado, servido pelo nginx).
Fica de fora tudo o que o All-in-1 Manager instala além disso: Traefik, NGINX no host, PHP, CMS, Gitea, Fail2Ban etc.

## Subir

```bash
./setup.sh                  # clona os 3 repositórios, cria o .env e a pasta gamedata/
docker compose build        # compila o JAR e o cliente (a primeira vez demora)
docker compose up -d
docker compose logs -f polaris   # espere "Polaris has successfully loaded."
```

Abra `http://localhost:8080`. Na primeira subida o Polaris cria o schema sozinho (migrations automáticas), então não precisa importar SQL.

## Assets (obrigatório para o cliente carregar)

O cliente busca os arquivos de `./gamedata/` em `http://localhost:8080/gamedata/`. O `setup.sh` reaproveita essa pasta. Se você indicar um diretório em `GAMEDATA_DIR`, o script copia de lá as imagens e peças de emblemas para `./gamedata/`, preservando os arquivos que já existem. Você também pode importar arquivos com o [All-in-1 Converter](https://github.com/duckietm/all-in-1-converter) e copiá-los para essa pasta.

| Pasta em `gamedata/` | Conteúdo |
|---|---|
| `config/` | FurnitureData.json, ProductData.json, FigureData.json, FigureMap.json, EffectMap.json, HabboAvatarActions.json, ExternalTexts.json, UITexts.jsonc |
| `furniture/`, `clothes/`, `effect/`, `pets/`, `room/` | bundles `.hab` / `.nitro` |
| `icons/`, `sounds/`, `c_images/` | ícones, sons, emblemas e imagens de catálogo |

## Fonte opcional: HabboAssets (API pública)

O `setup.sh` pode mesclar itens do espelho público [HabboAssets](https://www.habboassets.com/) sem necessidade de token:

| O que adiciona | Endpoint | Onde cai em `gamedata/` |
|---|---|---|
| Badges (todos do hotel) | `/api/v2/badges/zip` | `c_images/` (não sobrescreve existentes) |
| Sons (MP3) | `/api/v2/sounds` | `sounds/` (não sobrescreve existentes) |
| Móveis (.nitro → `.hab`) | `/api/v2/furniture` + `/furniture/zip` | `furniture/nitro/` (exige token) |

Ative com `HABBO_ASSETS=1` (e opcionalmente `HABBO_HOTEL_ID=1`) no `.env`, depois rode `./setup.sh` novamente. Demanda rede, então fica desligado por padrão para manter o setup rápido.

Móveis exigem um token de API da HabboAssets — coloque em `HABBO_API_TOKEN` no `.env` (grátis, criado no site). Móveis já vêm do repositório `sphynxkitten/nitro-assets` integrado pelo `setup.sh`; esta etapa adiciona os do espelho da HabboAssets por cima.

## Primeiro usuário e admin

Registre uma conta na tela do Octane e dê rank 7 a ela:

```bash
docker compose exec db sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" "$MARIADB_DATABASE"'
# dentro do cliente SQL:
#   UPDATE users SET `rank` = 7 WHERE username = 'SeuNome';
```

## Dia a dia

```bash
docker compose ps                      # estado e healthchecks
docker compose logs -f polaris
docker compose restart polaris
docker compose down                    # para tudo (dados ficam nos volumes)
docker compose down -v                 # apaga também banco e segredos
```

Backup do banco (o backup automático do Polaris está desligado porque a imagem não tem `mariadb-dump`):

```bash
docker compose exec db sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" "$MARIADB_DATABASE"' > backup.sql
```

Atualizar para versões novas: `git -C polaris-emulator pull`, `git -C Octane pull`, `git -C Octane-Renderer pull`, depois `docker compose build && docker compose up -d`. As migrations rodam sozinhas.

## Acessar de outra máquina da rede

No `.env`: `HOTEL_HOST=<IP da máquina>` e `BIND_ADDR=0.0.0.0`; depois `docker compose up -d`. A configuração do cliente é regerada ao recriar o container.

## O que ficou de fora de propósito

- **Câmera e emblemas de grupo gerados pelo emulador**: precisam de chaves em `emulator_settings` e de uma pasta compartilhada de escrita entre emulador e nginx.
- **HTTPS / domínio / Cloudflare**: no instalador isso é o Traefik. Para produção, ponha um proxy reverso na frente da porta do `client` e do `polaris` (`/ws` e `/api`) e ajuste `ws.whitelist` no banco.
- **CMS** (AtomCMS, EpicNext): a tela de registro/login do próprio Octane já basta para testar.
- A porta do jogo `3000` (TCP legado) não é publicada; o Octane usa só o WebSocket em `2096`.
