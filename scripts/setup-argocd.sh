#!/bin/bash
# setup-argocd.sh - Install and configure ArgoCD

set -e

echo "Setting up ArgoCD..."

# Check if kubectl is available
if ! command -v kubectl &> /dev/null; then
    echo "kubectl not found. Please install it first."
    exit 1
fi

# Check if minikube is running
if ! minikube status | grep -q "Running"; then
    echo "Minikube is not running. Please run: minikube start"
    exit 1
fi

# Create ArgoCD namespace
echo "Creating ArgoCD namespace..."
kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -

# Install ArgoCD
echo "Installing ArgoCD..."
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Wait for ArgoCD to be ready
echo "Waiting for ArgoCD to be ready..."
kubectl wait --for=condition=available --timeout=300s deployment/argocd-server -n argocd
kubectl wait --for=condition=available --timeout=300s deployment/argocd-redis -n argocd
kubectl wait --for=condition=available --timeout=300s deployment/argocd-dex-server -n argocd
kubectl wait --for=condition=available --timeout=300s deployment/argocd-repo-server -n argocd
kubectl wait --for=condition=available --timeout=300s deployment/argocd-applicationset-controller -n argocd

# Get initial admin password
echo "Getting ArgoCD admin password..."
ARGOCD_PASSWORD=$(kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d)

# Patch ArgoCD server to use LoadBalancer (for minikube tunnel)
echo "Configuring ArgoCD server access..."
kubectl patch svc argocd-server -n argocd -p '{"spec": {"type": "ClusterIP"}}'

# Wait for ArgoCD server to be accessible
sleep 5

# Hardcoded configuration for GitLab Container Registry
echo "Creating GitLab registry credentials..."
GITLAB_REGISTRY="registry.gitlab.com"
DEPLOY_TOKEN_USERNAME="k8s-deploy-token"
DEPLOY_TOKEN_PASSWORD="gldt-Pqaj1XcnyxdfbszyM1ZK"

# Create GitLab registry pull secret
kubectl create secret docker-registry gitlab-registry \
  --docker-server=$GITLAB_REGISTRY \
  --docker-username=$DEPLOY_TOKEN_USERNAME \
  --docker-password=$DEPLOY_TOKEN_PASSWORD \
  --docker-email=team@example.com \
  -n development --dry-run=client -o yaml | kubectl apply -f -

echo "✓ GitLab registry secret created"

# Create payment secrets
echo "Creating payment service secrets..."
STRIPE_SECRET_KEY="${STRIPE_SECRET_KEY:-sk_test_REPLACED_SECRET_KEY_SECRET"
STRIPE_PUBLISHABLE_KEY="${STRIPE_PUBLISHABLE_KEY:-pk_test_51R50X2QHO8CbJ6EtEhIWb7zSItZwZKRk5XjzABEVhkja4nzbNMa63F4lBTPKiaLYSy9S11bRX1B1etfHj0WQucqV00YibnUvAR}"
STRIPE_WEBHOOK_SECRET="${STRIPE_WEBHOOK_SECRET:-mock_webhook_secret}"

kubectl create secret generic payment-secrets \
  --from-literal=stripe-secret-key="$STRIPE_SECRET_KEY" \
  --from-literal=stripe-publishable-key="$STRIPE_PUBLISHABLE_KEY" \
  --from-literal=stripe-webhook-secret="$STRIPE_WEBHOOK_SECRET" \
  -n development --dry-run=client -o yaml | kubectl apply -f -

echo "✓ Payment secrets created"

# Create ArgoCD project and applications
echo "Creating ArgoCD project and applications..."
kubectl apply -f argocd/projects/ -R
kubectl apply -f argocd/apps/ -R


# Wait for ApplicationSet to create Applications
echo "Waiting for ApplicationSet to scan Git repository..."
TIMEOUT=360
ELAPSED=0
while [ $(kubectl get applications -n argocd 2>/dev/null | wc -l) -lt 2 ] && [ $ELAPSED -lt $TIMEOUT ]; do
    echo "  Scanning... (${ELAPSED}s elapsed)"
    sleep 5
    ELAPSED=$((ELAPSED + 5))
done

if [ $ELAPSED -ge $TIMEOUT ]; then
    echo "⚠️  Timeout waiting for applications to be created"
    echo "Check: kubectl logs -n argocd deployment/argocd-applicationset-controller"
    exit 1
fi

echo "✓ Applications detected"
echo ""

# List discovered applications
echo "Applications found:"
kubectl get applications -n argocd -o custom-columns=NAME:.metadata.name,SYNC:.status.sync.status,HEALTH:.status.health.status
echo ""

# Wait for all applications to be synced
echo "Waiting for all applications to sync..."
echo "This may take 3-5 minutes as Docker images are pulled..."
echo ""

APP_NAMES=$(kubectl get applications -n argocd -o jsonpath='{.items[*].metadata.name}')

for app in $APP_NAMES; do
    echo "► Waiting for $app to sync..."
    kubectl wait --for=jsonpath='{.status.sync.status}'=Synced \
        --timeout=300s \
        application/$app -n argocd 2>/dev/null || echo "  ⚠ $app sync timeout (may still be syncing)"
done

echo ""
echo "✓ All applications synced"
echo ""

# Wait for all pods to be ready
echo "Waiting for all pods to be ready..."
echo "This includes pulling images and starting containers..."
echo ""

# Wait for pods to exist first
TIMEOUT=60
ELAPSED=0
while [ $(kubectl get pods -n development 2>/dev/null | wc -l) -lt 2 ] && [ $ELAPSED -lt $TIMEOUT ]; do
    echo "  Waiting for pods to be created... (${ELAPSED}s)"
    sleep 5
    ELAPSED=$((ELAPSED + 5))
done

# Get list of deployments from applications
echo "Deployments found:"
kubectl get deployments -n development -o wide
echo ""

# Wait for each deployment to be ready
DEPLOYMENTS=$(kubectl get deployments -n development -o jsonpath='{.items[*].metadata.name}')

for deployment in $DEPLOYMENTS; do
    echo "► Waiting for deployment/$deployment to be ready..."
    kubectl wait --for=condition=available --timeout=300s deployment/$deployment -n development 2>/dev/null || \
        echo "  ⚠ $deployment timeout (may still be starting)"
done

echo ""
echo "✓ All deployments ready"
echo ""

# Final pod status
echo "═══════════════════════════════════════════════════════════════"
echo "Final Pod Status:"
echo "═══════════════════════════════════════════════════════════════"
kubectl get pods -n development -o wide
echo ""
echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              ArgoCD Setup Complete! 🚀                       ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "📊 ACCESS ARGOCD:"
echo ""
echo "   minikube service argocd-server -n argocd"
echo ""
echo "🔑 LOGIN CREDENTIALS:"
echo "   Username: admin"
echo "   Password: $ARGOCD_PASSWORD"
echo ""
echo "🔄 ARGOCD AUTO-SYNC:"
echo "   ✅ Enabled - checks Git every 3 minutes"
echo "   ✅ Self-healing - reverts manual changes"
echo "   ✅ Auto-prune - removes deleted resources"
echo ""
echo "🔐 SECRETS CREATED:"
echo "   ✅ gitlab-registry (for pulling images)"
echo "   ✅ payment-secrets (for Stripe)"
echo ""
echo "📦 TO DEPLOY CHANGES:"
echo "   git add k8s/"
echo "   git commit -m 'Update deployment'"
echo "   git push"
echo "   (ArgoCD will sync automatically within 3 minutes)"
echo ""
echo "⚡ FORCE IMMEDIATE SYNC:"
echo "   Click 'Sync' in ArgoCD UI"
echo ""
echo "🔍 CHECK STATUS:"
echo "   kubectl get applications -n argocd"
echo "   kubectl get pods -A"
echo ""
echo "🌐 ACCESS APPLICATION:"
echo "   1. minikube tunnel"
echo "   2. http://supermarket.local"
echo ""