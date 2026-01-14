FROM node:20-alpine AS base

FROM base AS deps

WORKDIR /app

RUN mkdir -p logs

COPY package*.json ./

RUN npm install --only=production

COPY src/ ./src/
COPY config/ ./config/
COPY models/ ./models/

RUN addgroup -g 1001 -S nodejs
RUN adduser -S cart-service -u 1001

RUN chown -R cart-service:nodejs /app
USER cart-service                    

EXPOSE 8000 

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:8000/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

CMD ["npm", "start"]