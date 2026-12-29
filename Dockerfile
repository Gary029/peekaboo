# The website and the plan server in one image. Match data is never copied in: see .dockerignore.
FROM node:24-alpine AS site
WORKDIR /site
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY index.html vite.config.js tsconfig.json ./
COPY src ./src
COPY public ./public
# Empty: no database, so plans stay in the visitor's browser. Use "." once the database is connected.
ARG PLANS_API=
# This image has the server beside the site, so the page may ask whether the chat is on.
RUN VITE_PLANS_API=$PLANS_API CHAT_UI=on npx vite build

FROM node:24-alpine
WORKDIR /app/server
ENV NODE_ENV=production SITE_DIR=/app/site
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/migrations ./migrations
COPY server/src ./src
# The round engine is shared with the website.
COPY src /app/src
COPY --from=site /site/package.json /app/
COPY --from=site /site/dist /app/site
USER node
CMD ["node", "src/main.ts"]
