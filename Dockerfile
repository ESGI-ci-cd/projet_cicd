# ---------------------------------------------------------------
# base : Node + dépendances (partagé par tous les stages)
# ---------------------------------------------------------------
# Version figée (Node 24 LTS "Krypton", npm 11.21.3, Alpine 3.25).
# Doit rester alignée avec NODE_VERSION dans .github/workflows/ci.yml
FROM node:24.23.0-alpine3.25 AS base

WORKDIR /app
RUN chown node:node /app
USER node

# Dépendances d'abord pour profiter du cache Docker
COPY --chown=node:node app/package.json app/package-lock.json ./
RUN npm ci

# ---------------------------------------------------------------
# dev : serveur Vite
# ---------------------------------------------------------------
FROM base AS dev

COPY --chown=node:node app/ .

EXPOSE 5173

# --host 0.0.0.0 pour que Vite soit joignable depuis l'extérieur du container
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ---------------------------------------------------------------
# build : vérification des types + compilation dans /app/dist
# ---------------------------------------------------------------
FROM base AS build

COPY --chown=node:node app/ .

RUN npm run build
