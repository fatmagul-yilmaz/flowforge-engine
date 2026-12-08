# ⚡ FlowForge – Event-Driven Workflow & Governance Orchestration Engine

![Java](https://img.shields.io/badge/Java-17%2B-orange?style=for-the-badge&logo=openjdk)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.x-6DB33F?style=for-the-badge&logo=springboot)
![Apache Kafka](https://img.shields.io/badge/Apache_Kafka-Event_Driven-231F20?style=for-the-badge&logo=apachekafka)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?style=for-the-badge&logo=react)

**FlowForge** is an enterprise-grade, event-driven workflow automation and approval governance platform built with **Java 17**, **Spring Boot 3**, **Apache Kafka**, **PostgreSQL**, and **React (TypeScript)**.

Designed around distributed systems reliability and corporate compliance, FlowForge evaluates incoming domain events against dynamic business rules, orchestrates multi-step approval chains, enforces **Maker-Checker (Segregation of Duties)** policies, and automatically escalates breached **SLA** tasks while recording an immutable audit trail.

---

## 🎯 Project Objectives

- Build a resilient **Event-Driven Architecture** using Apache Kafka and the **Transactional Outbox Pattern**
- Prevent duplicate processing with **Idempotent Consumer** deduplication and isolate poison-pill messages via **Retry & Dead Letter Topics (DLT)**
- Evaluate runtime business conditions dynamically through a database-backed **Rule Engine**
- Enforce **Maker-Checker (Segregation of Duties)** rules and role-based access control (**RBAC**)
- Orchestrate both single-step and **multi-step sequential approval chains**
- Monitor task deadlines automatically with an **SLA Scheduler & Escalation Engine**
- Provide real-time observability through an interactive **React + TypeScript** Governance Dashboard

---

## 🏗️ System Architecture & Core Patterns

FlowForge decouples event ingestion from workflow execution to guarantee zero data loss and eventual consistency across services.

### Event Processing Pipeline

```text
[Client / UI] ──▶ [REST API] ──▶ [PostgreSQL + Outbox Table]
                                         │
                                  (Outbox Relay)
                                         ▼
                                 [Apache Kafka Topic]
                                         │
                             ┌───────────┴───────────┐
                             ▼                       ▼
                  [Idempotent Consumer]     [Retry & DLT Topic]
                             │
                             ▼
                    [Dynamic Rule Engine]
                             │
                             ▼
             [Workflow & Approval Orchestrator] ──▶ [SLA Escalation Monitor]
```

### Architectural Layers

| Layer | Responsibility |
|------|---------|
| **API (`controller`)** | Exposes REST endpoints for authentication, event ingestion, rules, approvals, workflows, and SLA simulation |
| **Orchestration (`service`)** | Implements Rule Engine evaluation, Maker-Checker validation, multi-step chain advancement, and SLA escalation |
| **Messaging (`kafka` / `outbox`)** | Guarantees atomic event persistence via Transactional Outbox, idempotent consumption, and DLT routing |
| **Security (`security`)** | Stateless JWT authentication with granular RBAC (`ROLE_USER`, `ROLE_HR`, `ROLE_ACCOUNTANT`, `ROLE_ADMIN`) |
| **Persistence (`repository` / `model`)** | PostgreSQL 16 entities managed with Flyway database migrations |
| **Dashboard (`flowforge-ui`)** | Bilingual (TR/EN) React & TypeScript interface for live approvals, chain steppers, and SLA countdowns |

---

## ✨ Key Governance Features

### 🔐 Maker-Checker & RBAC Enforcement
- **Segregation of Duties:** Users cannot approve or reject their own requests—even if they hold administrative privileges.
- **Role-Based Queues:** Incoming requests are automatically routed to the responsible department (`ROLE_HR`, `ROLE_ACCOUNTANT`, or `ROLE_ADMIN`) based on rule evaluation.

### 🔗 Multi-Step Approval Chains
- High-impact operations (e.g., expenses `>= 50,000 TRY`) trigger sequential approval workflows (`Step 1: Accounting ➔ Step 2: Manager`), locking downstream steps until upstream approvals succeed.

### ⏱️ SLA Tracking & Automated Escalation
- Every approval task is assigned a target SLA deadline upon creation and upon advancing to subsequent chain steps.
- A background scheduler continuously monitors pending tasks; if a deadline expires, the task is flagged as **SLA Breached** and automatically escalated to `ROLE_ADMIN`.
- Includes a one-click **Simulate SLA Timeout** trigger on the UI to demonstrate escalation behavior immediately.

### 📜 Immutable Audit Trail
- Every state transition—event ingestion, rule match, task creation, approval/rejection, chain progression, and SLA escalation—is recorded in `audit_logs` with actor and payload context.

### 🌐 Bilingual Interface (Turkish & English Localization)
- **Instant Language Switching:** Supports seamless runtime switching between **Turkish (TR)** and **English (EN)** across all dashboard views, approval queues, dynamic rule builders, SLA countdown badges, and workflow lifecycle timelines.

---

## 🖥️ Live Dashboard Preview

### 1. Event Ingestion & Live Processing Pipeline
> Submitting a high-value expense request (`50,000 TRY`) and visualizing the Transactional Outbox ➔ Apache Kafka ➔ Rule Engine pipeline.

<img width="1920" height="910" alt="1 görsel" src="https://github.com/user-attachments/assets/5a84b3d6-ad7b-49c1-8164-41a4081cc85c" />

---

### 2. Multi-Step Approval Chain & Active SLA Countdown
> Sequential approval workflow (`Step 1: Accounting ➔ Step 2: Manager`) with real-time SLA deadline tracking.

<img width="1920" height="909" alt="2 görsel" src="https://github.com/user-attachments/assets/f9e12129-b53d-4ec9-881c-238fac53d84e" />

---

### 3. Automated SLA Breach Escalation
> Automatic escalation to the Manager queue (`ROLE_ADMIN`) upon SLA timeout, assigning a fresh SLA target window.

<img width="1920" height="909" alt="3 görsel" src="https://github.com/user-attachments/assets/7e4cb0a2-8565-4444-8bf4-0f378037c5b9" />

---

### 4. Dynamic Rule Engine Management
> Creating and managing runtime business rules without code deployments.

<img width="1904" height="909" alt="4 görsel" src="https://github.com/user-attachments/assets/d381ea35-ee03-4bfa-b42c-081f270a43b5" />

---

### 5. End-to-End Workflow Lifecycle Timeline
> Step-by-step execution trace from Outbox persistence and Kafka consumption to approval task creation.

<img width="506" height="419" alt="7 görsel" src="https://github.com/user-attachments/assets/a8f2379f-f8ae-4525-bb54-2edb7c4547e3" />

---

### 6. Immutable Audit Log Trail
> Full governance audit history tracking system events, SLA monitor escalations, and user decisions.

<img width="1901" height="912" alt="5 görsel" src="https://github.com/user-attachments/assets/3c725ef3-bed3-41bf-862b-1af64bdd37a7" />

---

## 📊 Observability & System Metrics

> Real-time JVM, CPU, memory, and HikariCP connection pool monitoring via **Spring Boot Actuator, Prometheus & Grafana**.

<img width="1920" height="909" alt="Grafana Görüntüsü" src="https://github.com/user-attachments/assets/b76f6bdd-d2c4-432d-92e4-1c0807447504" />

---

## 🛠️ Technologies Used

### Backend
- Java 17+
- Spring Boot 3.x (Web, Data JPA, Security, Validation, Scheduling)
- Apache Kafka (Spring Kafka, RetryableTopic, DLT)
- PostgreSQL 16 & Flyway Migrations
- JWT (`jjwt`)
- Lombok & Jackson
- Maven

### Frontend
- React 19 & TypeScript
- Vite
- Tailwind CSS
- Axios & Lucide Icons

### DevOps & Infrastructure
- Docker & Docker Compose
- Prometheus & Grafana / Spring Boot Actuator

---

## ▶️ Running the Application

### Requirements
- Docker & Docker Compose
- Node.js 18+ (for running the frontend dev server)
- Git

---

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/fatmagul-yilmaz/flowforge-engine.git
cd flowforge-engine
```

---

### 2️⃣ Start Backend, PostgreSQL & Kafka via Docker

```bash
docker-compose up -d --build
```

This starts PostgreSQL, Apache Kafka, and the Spring Boot engine (`http://localhost:8080`), automatically applying all Flyway migrations and seed data.

---

### 3️⃣ Start the React Governance UI

```bash
cd flowforge-ui
npm install
npm run dev
```

Open the dashboard in your browser:

```text
http://localhost:5173
```

---

### 4️⃣ Demo Accounts (Pre-Seeded)

| Username | Role | Department |
|------|---------|---------|
| `fatmagul` | `ROLE_ADMIN` | Manager (Executive Approver & Rule Admin) |
| `ceren_ik` | `ROLE_HR` | Human Resources |
| `muhasebe_ceren` | `ROLE_ACCOUNTANT` | Accounting & Finance |
| `poyraz` | `ROLE_USER` | Employee (Requester) |

---

### 5️⃣ Stop the Containers

```bash
docker-compose down
```

---

### 👩‍💻 Developer

**Fatmagül Yılmaz**
