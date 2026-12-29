FROM node:20-alpine

WORKDIR /app

# ffmpeg: a transcrição das reuniões descodifica e corta o áudio por falas
# (ver src/services/TranscricaoReuniaoService.ts).
RUN apk add --no-cache ffmpeg

COPY package*.json ./

RUN npm install

COPY . .

RUN npm run build

EXPOSE 3001

CMD ["npm", "start"]
