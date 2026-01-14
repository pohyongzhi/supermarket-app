#!/bin/bash
# deploy-all.sh - Deployment script that pulls from GitLab registry
# Initializes all required secrets if they don't exist

set -e

echo "Deploying Supermarket services to minikube..."

# Ensure minikube is running
if ! minikube status | grep -q "Running"; then
    echo "Minikube is not running. Please run: minikube start"
    exit 1
fi

# Configuration - Will be shared via secret in production environment
GITLAB_REGISTRY="registry.gitlab.com"
GITLAB_GROUP="cs302-2025/g2-team8/supermarket"
DEPLOY_TOKEN_USERNAME="k8s-deploy-token"
DEPLOY_TOKEN_PASSWORD="gldt-Pqaj1XcnyxdfbszyM1ZK"

# Create GitLab registry pull secret if it doesn't exist
echo "Setting up GitLab registry credentials..."
if ! kubectl get secret gitlab-registry >/dev/null 2>&1; then
    echo "Creating gitlab-registry secret..."
    kubectl create secret docker-registry gitlab-registry \
      --docker-server=$GITLAB_REGISTRY \
      --docker-username=$DEPLOY_TOKEN_USERNAME \
      --docker-password=$DEPLOY_TOKEN_PASSWORD \
      --docker-email=team@example.com
    echo "GitLab registry secret created"
else
    echo "GitLab registry secret already exists"
fi

# Create payment secrets if they don't exist
echo "Setting up payment service secrets..."
STRIPE_SECRET_KEY="${STRIPE_SECRET_KEY:-sk_test_REPLACED_SECRET_KEY_SECRET"
STRIPE_PUBLISHABLE_KEY="${STRIPE_PUBLISHABLE_KEY:-pk_test_51R50X2QHO8CbJ6EtEhIWb7zSItZwZKRk5XjzABEVhkja4nzbNMa63F4lBTPKiaLYSy9S11bRX1B1etfHj0WQucqV00YibnUvAR}"
STRIPE_WEBHOOK_SECRET="${STRIPE_WEBHOOK_SECRET:-mock_webhook_secret}"

if ! kubectl get secret payment-secrets >/dev/null 2>&1; then
    echo "Creating payment-secrets..."
    kubectl create secret generic payment-secrets \
      --from-literal=stripe-secret-key="$STRIPE_SECRET_KEY" \
      --from-literal=stripe-publishable-key="$STRIPE_PUBLISHABLE_KEY" \
      --from-literal=stripe-webhook-secret="$STRIPE_WEBHOOK_SECRET"
    echo "Payment secrets created"
else
    echo "Payment secrets already exist"
fi

# Set image tag (use latest or a specific version)
IMAGE_TAG="${IMAGE_TAG:-latest}"
echo "Using image tag: $IMAGE_TAG"

# Update image references in deployments (optional - or update k8s files directly)
echo ""
echo "Note: Make sure your k8s deployment files reference:"
echo "  image: $GITLAB_REGISTRY/$GITLAB_GROUP/<service>:$IMAGE_TAG"
echo ""

# Deploy services
echo "Deploying services..."
kubectl apply -f k8s/ -R

# Wait for deployments
echo ""
echo "Waiting for deployments to be ready..."
echo "This may take a few minutes as images are pulled from GitLab..."
echo ""

# Wait for infrastructure services first
echo "► Waiting for infrastructure services..."
kubectl wait --for=condition=available --timeout=300s deployment/rabbitmq 2>/dev/null || echo "  ⚠ rabbitmq not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/minio 2>/dev/null || echo "  ⚠ minio not ready yet"

# Wait for database services
echo "► Waiting for database services..."
kubectl wait --for=condition=available --timeout=300s deployment/mongodb-inventory 2>/dev/null || echo "  ⚠ mongodb-inventory not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/mongodb-payment 2>/dev/null || echo "  ⚠ mongodb-payment not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/mongodb-order 2>/dev/null || echo "  ⚠ mongodb-order not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/mongodb-notification 2>/dev/null || echo "  ⚠ mongodb-notification not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/mongodb-cart 2>/dev/null || echo "  ⚠ mongodb-cart not ready yet"

# Wait for application services
echo "► Waiting for application services..."
kubectl wait --for=condition=available --timeout=300s deployment/frontend-service 2>/dev/null || echo "  ⚠ frontend-service not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/inventory-service 2>/dev/null || echo "  ⚠ inventory-service not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/payment-service 2>/dev/null || echo "  ⚠ payment-service not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/cart-service 2>/dev/null || echo "  ⚠ cart-service not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/order-service 2>/dev/null || echo "  ⚠ order-service not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/orchestrator-service 2>/dev/null || echo "  ⚠ orchestrator-service not ready yet"
kubectl wait --for=condition=available --timeout=300s deployment/notification-service 2>/dev/null || echo "  ⚠ notification-service not ready yet"

echo ""
echo "╔══════════════════════════════════════════════════════════════════════════════╗"
echo "║                         DEPLOYMENT COMPLETE! 🚀                              ║"
echo "╚══════════════════════════════════════════════════════════════════════════════╝"
echo ""
echo "┌──────────────────────────────────────────────────────────────────────────────┐"
echo "│  DEPLOYMENT INFO                                                             │"
echo "├──────────────────────────────────────────────────────────────────────────────┤"
echo "│  Images pulled from: $GITLAB_REGISTRY/$GITLAB_GROUP                          │"
echo "│  Image tag:          $IMAGE_TAG                                              │"
echo "└──────────────────────────────────────────────────────────────────────────────┘"
echo ""
echo "┌──────────────────────────────────────────────────────────────────────────────┐"
echo "│  ⚠️  NEXT STEP - REQUIRED TO ACCESS THE APPLICATION                          │"
echo "├──────────────────────────────────────────────────────────────────────────────┤"
echo "│                                                                              │"
echo "│  1. Open a NEW terminal and run:                                            │"
echo "│                                                                              │"
echo "│     sudo minikube tunnel                                                     │"
echo "│                                                                              │"
echo "│  2. Keep that terminal running (don't close it)                             │"
echo "│                                                                              │"
echo "│  3. Visit in your browser:                                                  │"
echo "│                                                                              │"
echo "│     🌐  http://supermarket.local                                             │"
echo "│                                                                              │"
echo "└──────────────────────────────────────────────────────────────────────────────┘"
echo ""
echo "┌──────────────────────────────────────────────────────────────────────────────┐"
echo "│  ACCESS URLS (after running minikube tunnel)                                │"
echo "├──────────────────────────────────────────────────────────────────────────────┤"
echo "│                                                                              │"
echo "│  APPLICATION                                                                 │"
echo "│  ────────────────────────────────────────────────────────────────────────────│"
echo "│  Frontend:                http://supermarket.local                           │"
echo "│                                                                              │"
echo "│  API SERVICES                                                                │"
echo "│  ────────────────────────────────────────────────────────────────────────────│"
echo "│  Cart API:                http://supermarket.local/api/cart                  │"
echo "│  Inventory API:           http://supermarket.local/api/inventory             │"
echo "│  Orders API:              http://supermarket.local/api/orders                │"
echo "│  Payments API:            http://supermarket.local/api/payments              │"
echo "│  Orchestrator API:        http://supermarket.local/api/orchestrator          │"
echo "│  Notifications API:       http://supermarket.local/api/notifications         │"
echo "│                                                                              │"
echo "│  MANAGEMENT INTERFACES                                                       │"
echo "│  ────────────────────────────────────────────────────────────────────────────│"
echo "│  RabbitMQ Management:     http://supermarket.local/rabbitmq                  │"
echo "│                           Username: admin  |  Password: password             │"
echo "│                                                                              │"
echo "│  MinIO Console:           http://supermarket.local/minio                     │"
echo "│                           Username: minioadmin  |  Password: minioadmin123   │"
echo "│                                                                              │"
echo "└──────────────────────────────────────────────────────────────────────────────┘"
echo ""
echo "┌──────────────────────────────────────────────────────────────────────────────┐"
echo "│  ALTERNATIVE: Direct Service Access (without Ingress)                       │"
echo "├──────────────────────────────────────────────────────────────────────────────┤"
echo "│  If you prefer to access services individually:                             │"
echo "│                                                                              │"
echo "│  Frontend:                minikube service frontend-service                  │"
echo "│  Cart Service:            minikube service cart-service                      │"
echo "│  Inventory Service:       minikube service inventory-service                 │"
echo "│  Order Service:           minikube service order-service                     │"
echo "│  Payment Service:         minikube service payment-service                   │"
echo "│  Orchestrator Service:    minikube service orchestrator-service              │"
echo "│  Notification Service:    minikube service notification-service              │"
echo "│  RabbitMQ Management:     minikube service rabbitmq-management               │"
echo "│  MinIO Console:           minikube service minio-console                     │"
echo "│  MinIO API:               minikube service minio-api                         │"
echo "│                                                                              │"
echo "└──────────────────────────────────────────────────────────────────────────────┘"
echo ""
echo "USEFUL COMMANDS:"
echo "   kubectl get pods              # Check pod status"
echo "   kubectl get services          # List all services"
echo "   kubectl get ingress           # Check ingress status"
echo "   kubectl logs <pod-name>       # View pod logs"
echo "   kubectl describe pod <name>   # Debug pod issues"
echo ""
echo "TO DEPLOY SPECIFIC VERSION:"
echo "   IMAGE_TAG=v1.0.0 ./scripts/deploy-all-minikube-services.sh"
echo ""
echo "TO FORCE PULL LATEST:"
echo "   kubectl rollout restart deployment/<service-name>"
echo ""
echo "CONTROL:"
echo "   minikube stop                 # Stop cluster"
echo "   minikube delete               # Delete cluster"
echo ""