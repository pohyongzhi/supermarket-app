#!/bin/bash

# Start script for payment service

echo "Starting Payment Service..."

# Check if .env file exists
if [ ! -f .env ]; then
    echo "Warning: .env file not found. Please copy env.example to .env and configure it."
    echo "Using default environment variables..."
fi

# Create logs directory if it doesn't exist
mkdir -p logs

# Start the application
if [ "$NODE_ENV" = "production" ]; then
    echo "Starting in production mode..."
    npm start
else
    echo "Starting in development mode..."
    npm run dev
fi
