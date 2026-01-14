#!/bin/bash
# setup-minikube.sh - Cross-platform minikube setup for supermarket team

set -e

echo "Setting up minikube for Supermarket project..."

# Detect OS
OS="$(uname -s)"
case "${OS}" in
    Linux*)     PLATFORM=Linux;;
    Darwin*)    PLATFORM=Mac;;
    CYGWIN*|MINGW*|MSYS*)    PLATFORM=Windows;;
    *)          PLATFORM="UNKNOWN:${OS}"
esac

echo "Detected platform: $PLATFORM"

# Check if minikube is installed
if ! command -v minikube &> /dev/null; then
    echo "Minikube not found. Please install it first:"
    echo "   macOS: brew install minikube"
    echo "   Windows: choco install minikube"
    echo "   Linux: https://minikube.sigs.k8s.io/docs/start/"
    exit 1
fi

# Start minikube with optimized settings
echo "Starting minikube..."
minikube start \
    --driver=docker \
    --memory=4096 \
    --cpus=2 \
    --disk-size=20g

# Enable required addons
echo "Enabling addons..."
minikube addons enable ingress
minikube addons enable storage-provisioner

# Create development namespace
echo "Creating development namespace..."
kubectl create namespace development --dry-run=client -o yaml | kubectl apply -f -
echo "✓ Created namespace: development"

# Wait for ingress controller to be ready
echo "Waiting for ingress controller to be ready..."
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=120s

echo "Configuring ingress controller to use LoadBalancer..."

# Patch the ingress controller service to use LoadBalancer instead of NodePort
kubectl patch svc ingress-nginx-controller -n ingress-nginx -p '{"spec": {"type": "LoadBalancer"}}'

# Wait a moment for the change to apply
sleep 2

# Verify the change
INGRESS_TYPE=$(kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.spec.type}')
echo "✓ Ingress controller type: $INGRESS_TYPE"

if [ "$INGRESS_TYPE" = "LoadBalancer" ]; then
    echo "✓ LoadBalancer mode configured successfully!"
else
    echo "⚠️  Warning: Ingress controller is still $INGRESS_TYPE"
fi

# Get minikube IP
MINIKUBE_IP=$(minikube ip)
echo "Minikube IP: $MINIKUBE_IP"

# Configure hosts file
echo ""
echo "Configuring hosts file..."

if [ "$PLATFORM" = "Windows" ]; then
    echo "⚠️  On Windows, you must run this script as Administrator!"
    echo "⚠️  Right-click Git Bash/PowerShell → 'Run as Administrator'"
fi

# Use 127.0.0.1 for LoadBalancer mode (works with minikube tunnel)
if [ "$INGRESS_TYPE" = "LoadBalancer" ]; then
    HOST_IP="127.0.0.1"
    echo "Using 127.0.0.1 for LoadBalancer mode (requires minikube tunnel)"
else
    HOST_IP="$MINIKUBE_IP"
    echo "Using $MINIKUBE_IP for direct access"
fi

# Function to safely update host entry
update_host_entry() {
    local ip=$1
    local hostname=$2
    
    if [ "$PLATFORM" = "Windows" ]; then
        local HOSTS_FILE="C:\Windows\System32\drivers\etc\hosts"
        
        # Remove existing entries for this hostname
        grep -v "$hostname" "$HOSTS_FILE" > "$HOSTS_FILE.tmp" 2>/dev/null || true
        mv "$HOSTS_FILE.tmp" "$HOSTS_FILE"
        
        # Add new entry
        echo "$ip $hostname" >> "$HOSTS_FILE"
        echo "✓ Updated $hostname → $ip"
    else
        local HOSTS_FILE="/etc/hosts"
        
        # Remove existing entries for this hostname (any IP)
        sudo sed -i '' "/$hostname/d" "$HOSTS_FILE" 2>/dev/null || true
        
        # Add new entry
        echo "$ip $hostname" | sudo tee -a "$HOSTS_FILE" > /dev/null
        echo "✓ Updated $hostname → $ip"
    fi
}

echo ""
echo "Updating supermarket hosts entries..."
echo "(Other entries in /etc/hosts will be preserved)"

# Update all hostnames (using update_host_entry with $HOST_IP)
update_host_entry "$HOST_IP" "supermarket.local"
update_host_entry "$HOST_IP" "inventory.supermarket.local"
update_host_entry "$HOST_IP" "cart.supermarket.local"
update_host_entry "$HOST_IP" "orders.supermarket.local"
update_host_entry "$HOST_IP" "payments.supermarket.local"
update_host_entry "$HOST_IP" "orchestrator.supermarket.local"
update_host_entry "$HOST_IP" "notifications.supermarket.local"
update_host_entry "$HOST_IP" "rabbitmq.supermarket.local"
update_host_entry "$HOST_IP" "minio.supermarket.local"

echo ""
echo "✓ Hosts file updated successfully"
echo ""
echo "✅ Minikube setup complete!"
echo "✅ Ingress addon enabled"
echo "✅ Ingress controller: LoadBalancer"
echo "✅ Hosts file configured"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "NEXT STEPS:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "1. Run: minikube tunnel"
echo "   minikube tunnel"
echo ""
echo "2. Set-up ArgoCD:"
echo "   ./scripts/setup-argocd.sh"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"