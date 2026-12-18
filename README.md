# AI Aircraft Maintenance Platform

An end-to-end containerized AI Aircraft Maintenance Platform deployed on **Amazon EKS** (`ap-southeast-2`) with automated **GitHub Actions** CI/CD, **Amazon ECR** image registries, and single-node rollout hardening for `t3.small` worker instances.

---

## Architecture & Infrastructure

| Component | Details |
| :--- | :--- |
| **Cloud Provider & Region** | AWS (`ap-southeast-2`) |
| **Compute (EKS Cluster)** | `aircraft-maintenance` (single-node `t3.small` worker setup) |
| **Container Registries (ECR)** | `223271593026.dkr.ecr.ap-southeast-2.amazonaws.com/maintenance-backend`<br>`223271593026.dkr.ecr.ap-southeast-2.amazonaws.com/maintenance-frontend` |
| **Networking** | Kubernetes `LoadBalancer` services exposing Elastic Load Balancers (`*.ap-southeast-2.elb.amazonaws.com`) |
| **CI/CD Pipeline** | GitHub Actions (`.github/workflows/deploy.yaml`) triggered on pushes to `main` |

---

## Repository Structure

```text
AI_AirCraft_Maintenance/
├── .github/
│   ├── modernize/                 # Unrelated modernization hooks/scripts (kept untouched)
│   └── workflows/
│       └── deploy.yaml            # CI/CD build, ECR push, manifest update, EKS rollout
├── backend/
│   └── dockerfile                 # Backend container build definition (lowercase in Git)
├── frontend/
│   ├── dockerfile                 # Frontend build with ARG/ENV VITE_API_BASE_URL fallback
│   └── .env                       # Non-secret public configuration (if present)
├── kubernetes/
│   ├── backend-deployment.yaml    # Backend Deployment (RollingUpdate: maxSurge 0, maxUnavailable 1)
│   ├── backend-service.yaml       # Backend LoadBalancer Service (port 8000)
│   ├── frontend-deployment.yaml   # Frontend Deployment (RollingUpdate: maxSurge 0, maxUnavailable 1)
│   └── frontend-service.yaml      # Frontend LoadBalancer Service
└── .gitignore                     # Excludes .env, keys, certificates, and credential JSON files
