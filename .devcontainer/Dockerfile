FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm

# psql (bootstrap) e pg_dump (dbmate dump) na mesma versão maior do servidor.
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-common \
  && /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y \
  && apt-get install -y --no-install-recommends postgresql-client-18 \
  && rm -rf /var/lib/apt/lists/*

# Bibliotecas de sistema do Chromium, para o E2E. A versão acompanha a do @playwright/test
# em e2e/package.json; o navegador em si é baixado no postCreateCommand.
RUN npx -y playwright@1.65.1 install-deps chromium \
  && rm -rf /var/lib/apt/lists/* /root/.npm

# Pré-cria o diretório do Claude Code com dono `node`, para que o volume nomeado
# montado aqui herde essa permissão (senão o Docker o cria como root).
RUN mkdir -p /home/node/.claude && chown node:node /home/node/.claude
