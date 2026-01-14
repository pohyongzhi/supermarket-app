# Supermarket Project

## Quick Start with Minikube

### Prerequisites
- Docker Desktop
- Minikube: `brew install minikube` (macOS) or [install guide](https://minikube.sigs.k8s.io/docs/start/)
- kubectl: `brew install kubectl` (macOS) or [install guide](https://kubernetes.io/docs/tasks/tools/)
- ArgoCD CLI (optional): `brew install argocd` (macOS)

---

## Initial Setup (One-Time per Developer)

### Recommended: GitOps with ArgoCD

```bash
# 1. Setup minikube with ingress and LoadBalancer
./scripts/setup-minikube.sh

# 2. Install ArgoCD and auto-deploy all services
./scripts/setup-argocd.sh

# 3. Start minikube tunnel (in separate terminal, keep running)
sudo minikube tunnel

# 4. Access application
open http://supermarket.local

# 5. Access ArgoCD UI
kubectl port-forward svc/argocd-server -n argocd 8080:443
# Then visit: https://localhost:8080
# Login: admin / (password shown in setup script output)
```

### Alternative: Manual Deployment (For Testing)

```bash
# 1. Setup minikube
./scripts/setup-minikube.sh

# 2. Deploy manually
./scripts/deploy-all-minikube-services.sh

# 3. Start tunnel
sudo minikube tunnel

# 4. Access application
open http://supermarket.local
```

---

## Daily Development Workflow

With ArgoCD (GitOps), **everything goes through Git**. No manual builds or kubectl commands needed!

### 1. When you change CODE (application logic)

**Example: Update cart service logic**

```bash
# 1. Make code changes
vim cart-service/src/cart.js

# 2. Commit and push
git add cart-service/
git commit -m "Fix cart total calculation"
git push origin main

# 3. GitLab CI automatically:
#    ✅ Runs tests (ESLint, Jest)
#    ✅ Builds Docker image
#    ✅ Pushes to GitLab Container Registry
#    Image: registry.gitlab.com/.../cart-service:latest

# 4. ArgoCD detects no k8s/ changes, so no auto-deploy
#    To deploy new image, update the image tag:

vim k8s/cart-service/cart-service-deployment.yaml
# Update image with new commit SHA or keep :latest

# 5. Commit and push k8s changes
git add k8s/cart-service/
git commit -m "Deploy cart-service with bug fix"
git push origin main

# 6. ArgoCD auto-syncs within 3 minutes ✅
#    Or click "Sync" in ArgoCD UI for immediate deployment
```

**Using :latest tag (simpler, less control):**
```yaml
# k8s/cart-service/cart-service-deployment.yaml
image: registry.gitlab.com/.../cart-service:latest
imagePullPolicy: Always  # Always pull latest
```

**Using specific tags (recommended, better tracking):**
```yaml
# k8s/cart-service/cart-service-deployment.yaml
image: registry.gitlab.com/.../cart-service:abc123def  # Git commit SHA
```

**Check deployment status:**
```bash
# Watch ArgoCD sync status
kubectl get applications -n argocd

# Watch pods update
kubectl get pods -w | grep cart-service

# Check logs
kubectl logs -f deployment/cart-service
```

---

### 2. When you change CONFIG (replicas, env vars, resources)

**Example: Scale frontend service**

```bash
# 1. Edit Kubernetes manifest
vim k8s/frontend-service/frontend-service-deployment.yaml

# Change replicas from 1 to 3
spec:
  replicas: 3

# 2. Commit and push to Git (source of truth!)
git add k8s/frontend-service/
git commit -m "Scale frontend to 3 replicas"
git push origin main

# 3. ArgoCD auto-syncs within 3 minutes ✅
#    Or click "Sync" in ArgoCD UI for immediate deployment
```

**Other config examples:**
```yaml
# Update environment variables
env:
  - name: LOG_LEVEL
    value: "debug"  # Changed from "info"

# Update resource limits
resources:
  limits:
    memory: "512Mi"  # Changed from "256Mi"
    cpu: "500m"

# Update replicas
spec:
  replicas: 5  # Scale up

# Always: git add → git commit → git push
# ArgoCD handles the rest!
```

---

### 3. Running Local Tests

Run all tests:
```bash
chmod +x scripts/run-all-ci-tests.sh
./scripts/run-all-ci-tests.sh
```

Run specific tests:
```bash
chmod +x scripts/run-all-ci-tests.sh
./scripts/run-all-ci-tests.sh account-service
./scripts/run-all-ci-tests.sh cart-service
./scripts/run-all-ci-tests.sh inventory-service
./scripts/run-all-ci-tests.sh notification-service
./scripts/run-all-ci-tests.sh orchestrator-service
./scripts/run-all-ci-tests.sh order-service
./scripts/run-all-ci-tests.sh payment-service
```

### 4. Accessing UI through port-forwarding

Use these to open the admin UIs locally (keep each command running in its own terminal):

- RabbitMQ Management UI
  - Port-forward:
    ```bash
    kubectl port-forward svc/rabbitmq-management 15672:15672
    ```
  - Open: http://127.0.0.1:15672
  - Login: admin / password

- MinIO Console
  - Port-forward:
    ```bash
    kubectl port-forward svc/minio-console 9001:9001
    ```
  - Open: http://127.0.0.1:9001
  - Login: minioadmin / minioadmin123

- Argo CD UI
  - Port-forward:
    ```bash
    kubectl -n argocd port-forward svc/argocd-server 8080:80
    ```
  - Open: http://127.0.0.1:8080
  - Login:
    - Username: admin
    - Initial password:
      ```bash
      kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d; echo
      ```
