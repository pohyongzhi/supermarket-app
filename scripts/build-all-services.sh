#!/bin/bash
# build-all-services.sh - Build all service Docker images for minikube

set -e

echo "Building Docker images for minikube..."

# Check if minikube is running
if ! minikube status | grep -q "Running"; then
    echo "ERROR: Minikube is not running. Please run: minikube start"
    exit 1
fi

# Point to minikube's Docker daemon
echo "Pointing to minikube Docker..."
eval $(minikube docker-env)

# Get timestamp for versioning (optional)
VERSION=$(date +%Y%m%d-%H%M%S)

# Build frontend service
echo "Building frontend-service..."
cd frontend-service
docker build -t frontend-service:latest -t frontend-service:$VERSION .
cd ..

# Build inventory service
echo "Building inventory-service..."
cd inventory-service
docker build -t inventory-service:latest -t inventory-service:$VERSION .
cd ..

# Build payment service
echo "Building payment-service..."
cd payment-service
docker build -t payment-service:latest -t payment-service:$VERSION .
cd ..

# Build order service
echo "Building order-service..."
cd order-service
docker build -t order-service:latest -t order-service:$VERSION .
cd ..

# Build notification service
echo "Building notification-service..."
cd notification-service
docker build -t notification-service:latest -t notification-service:$VERSION .
cd ..

echo ""
echo "All images built successfully!"
echo ""
echo "Built images:"
docker images | grep -E "(frontend|inventory|payment|order|notification)-service" | grep -E "(latest|$VERSION)"
echo ""
echo "To update running pods with new images:"
echo "  kubectl rollout restart deployment/frontend-service"
echo "  kubectl rollout restart deployment/inventory-service"
echo "  kubectl rollout restart deployment/payment-service"
echo "  kubectl rollout restart deployment/order-service"
echo "  kubectl rollout restart deployment/notification-service"
echo ""
echo "Or restart all at once:"
echo "  kubectl rollout restart deployment -l app.kubernetes.io/part-of=supermarket"