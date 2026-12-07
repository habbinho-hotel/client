# Habbinho Client

O client web reúne `Octane/` (interface React) e `Octane-Renderer/` (SDK e protocolo). O stack do hotel monta em runtime o pack mantido no repositório de gamedata. [Stack do hotel](https://github.com/habbinho-hotel/hotel) · [Gamedata](https://github.com/habbinho-hotel/gamedata)

O [índice da documentação](docs/README.md) reúne arquitetura, contratos, testes E2E e decisões de design. As instruções para agentes ficam em [AGENTS.md](AGENTS.md).

## Desenvolvimento

Use Node 22.12+ e Corepack. O Yarn 4 vem fixado no `package.json` de cada pasta. Instale as dependências a partir da raiz do repositório.

```sh
corepack enable
(cd Octane-Renderer && yarn install --immutable)
(cd Octane && yarn install --immutable)
```

Para desenvolver com as fontes, mantenha `hotel/`, `client/`, `emulator/` e `gamedata/` em diretórios irmãos. Na raiz do client, clone o repositório de gamedata e exporte o caminho do pack.

```sh
git clone https://github.com/habbinho-hotel/gamedata.git ../gamedata
export GAMEDATA_DIR="$(cd ../gamedata && pwd)"
```

Com `GAMEDATA_DIR` exportado, suba o stack com `make local` na raiz de `hotel/`. Se estiver usando um pack de release, defina `GAMEDATA_DIR` com o caminho absoluto do mesmo pack extraído e montado pelo stack. [Instruções do stack](https://github.com/habbinho-hotel/hotel#trabalhar-nas-fontes)

Com o stack em `localhost:8080`, renderize as configurações locais e inicie o Vite na raiz do client.

```sh
OCTANE_CONF_DIR="$PWD/Octane/public/configuration" \
  PUBLIC_URL=http://localhost:5173 \
  PUBLIC_API_URL=http://localhost:5173 \
  PUBLIC_WS_URL=ws://localhost:8080/ws \
  sh docker/client/entrypoint.sh --config-only

cd Octane
OCTANE_GAMEDATA_DIR="${GAMEDATA_DIR:?defina o caminho do pack do stack}" \
  AUTH_PROXY_TARGET=http://127.0.0.1:8080 \
  yarn start --host 127.0.0.1
```

O Vite carrega o código do renderer irmão, serve o pack fora da árvore observada e encaminha `/api`, `/profile-images` e `/nitro-sec` para o stack. O navegador abre o WebSocket pela rota `/ws` do edge. Em diretório novo, o gerador cria `configuration/config.jsonc` e os quatro arquivos que ele lista em `configuration/config/`. Arquivos locais existentes são preservados. Se mudar de porta ou host, ajuste as URLs nos arquivos já gerados.

Para validar uma mudança, rode `yarn compile:fast` e `yarn test` em `Octane-Renderer/`, e `yarn typecheck`, `yarn test` e `yarn build` em `Octane/`. A CI na raiz executa esse fluxo.

### Depurar com o Playwright MCP

Abra `habbinho-client` como projeto confiável no Codex e inicie um novo chat. Use `/mcp` para conferir se o servidor `playwright` está disponível. Depois de iniciar o Vite, peça ao agente para abrir `http://localhost:5173` e inspecionar o console, as requisições ou a interface. O Chromium roda sem janela em uma sessão isolada. Para investigar a renderização do hotel, o agente também pode capturar a tela e interagir com o canvas por coordenadas.

Se precisar instalar o Chromium manualmente, execute na raiz de `habbinho-client`.

```sh
bash .codex/playwright-mcp.sh install-browser chromium
```

## Acompanhar upstream

Em checkout raso, rode `git fetch --unshallow origin` antes de sincronizar. Puxe cada subtree separadamente numa branch de integração. Resolva conflitos e abra o PR após testar.

```sh
git subtree pull --prefix=Octane https://github.com/duckietm/Octane.git main
git subtree pull --prefix=Octane-Renderer https://github.com/duckietm/Octane-Renderer.git main
```

## Imagem

Da raiz, `docker build -t habbinho/client:local .` produz a imagem nginx na porta 80. Configure `PUBLIC_URL` com a URL do edge. Por padrão, a API usa essa URL como base e o WebSocket usa a rota `/ws` do mesmo host. Para sobrescrever esses valores em runtime, defina `PUBLIC_API_URL` e `PUBLIC_WS_URL`. Monte o pack em `/usr/share/nginx/gamedata`.

O workflow `Client` pode publicar no GHCR em `linux/amd64` e `linux/arm64`. Revise as licenças dos assets embarcados e a disponibilidade do código-fonte correspondente antes de despachar manualmente uma tag `image-vX.Y.Z` com `publish_image=true`. Promova o digest do índice multiarch em um PR no stack.

Octane e Octane-Renderer têm seus [termos GPLv3](Octane/LICENSE) nas duas árvores. Assets de terceiros podem ter condições próprias. Preserve a procedência e os avisos aplicáveis.
