FROM node:alpine

# sharp rend le texte de la fiche de partage du Rewind via fontconfig, et
# l'image node:alpine n'embarque aucune police : sans ce paquet, la fiche
# sort avec son fond et ses cadres, mais sans un seul caractère.
RUN apk add --no-cache font-dejavu fontconfig

WORKDIR /usr/src/app

COPY . .

RUN npm install
RUN npm run build

EXPOSE 3000

CMD ["node", "dist/index.js"]
