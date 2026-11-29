FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm

# Pré-cria o diretório do Claude Code com dono `node`, para que o volume nomeado
# montado aqui herde essa permissão (senão o Docker o cria como root).
RUN mkdir -p /home/node/.claude && chown node:node /home/node/.claude
