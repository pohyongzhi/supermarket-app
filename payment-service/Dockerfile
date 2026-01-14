FROM node:18-alpine

WORKDIR /app

RUN mkdir -p logs

COPY package*.json ./

RUN npm install --only=production

COPY src/ ./src/

RUN addgroup -g 1001 -S nodejs
RUN adduser -S payment-service -u 1001

RUN chown -R payment-service:nodejs /app
USER payment-service

EXPOSE 3003

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3003/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })"

# Start the application
CMD ["npm", "start"]
