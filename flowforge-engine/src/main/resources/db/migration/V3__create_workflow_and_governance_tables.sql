-- 1. Dinamik Kural Tanımları (JSONB koşulları ve aksiyonları ile)
CREATE TABLE workflow_rules (
                                id BIGSERIAL PRIMARY KEY,
                                name VARCHAR(150) NOT NULL UNIQUE,
                                description TEXT,
                                event_type VARCHAR(100) NOT NULL,
                                conditions_json JSONB NOT NULL,
                                action_type VARCHAR(50) NOT NULL, -- REQUIRE_APPROVAL, AUTO_EXECUTE
                                action_config_json JSONB,
                                active BOOLEAN NOT NULL DEFAULT TRUE,
                                priority INT NOT NULL DEFAULT 100,
                                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                updated_at TIMESTAMP
);

CREATE INDEX idx_workflow_rules_event_type_active ON workflow_rules(event_type, active);

-- 2. İş Akışı Örnekleri (State Machine)
CREATE TABLE workflow_instances (
                                    id BIGSERIAL PRIMARY KEY,
                                    workflow_code VARCHAR(100) NOT NULL UNIQUE,
                                    event_id VARCHAR(100) NOT NULL,
                                    rule_id BIGINT NOT NULL REFERENCES workflow_rules(id),
                                    current_state VARCHAR(50) NOT NULL, -- CREATED, RUNNING, WAITING_FOR_APPROVAL, COMPLETED, REJECTED, FAILED
                                    context_json JSONB,
                                    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                    completed_at TIMESTAMP,
                                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                    updated_at TIMESTAMP
);

CREATE INDEX idx_workflow_instances_state ON workflow_instances(current_state);
CREATE INDEX idx_workflow_instances_event_id ON workflow_instances(event_id);

-- 3. İnsan Onay Görevleri (Optimistic Locking için @Version içerir)
CREATE TABLE approval_tasks (
                                id BIGSERIAL PRIMARY KEY,
                                task_code VARCHAR(100) NOT NULL UNIQUE,
                                workflow_instance_id BIGINT NOT NULL REFERENCES workflow_instances(id),
                                title VARCHAR(200) NOT NULL,
                                description TEXT,
                                assigned_role VARCHAR(50) NOT NULL,
                                status VARCHAR(30) NOT NULL, -- PENDING, APPROVED, REJECTED
                                decision_by VARCHAR(100),
                                decision_reason TEXT,
                                decided_at TIMESTAMP,
                                version BIGINT NOT NULL DEFAULT 0,
                                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                updated_at TIMESTAMP
);

CREATE INDEX idx_approval_tasks_status ON approval_tasks(status);

-- 4. Değiştirilemez Denetim Kayıtları (Immutable Audit Log)
CREATE TABLE audit_logs (
                            id BIGSERIAL PRIMARY KEY,
                            entity_type VARCHAR(50) NOT NULL, -- WORKFLOW_INSTANCE, APPROVAL_TASK, WORKFLOW_RULE
                            entity_id VARCHAR(100) NOT NULL,
                            action VARCHAR(80) NOT NULL, -- WORKFLOW_STARTED, TASK_CREATED, TASK_APPROVED, TASK_REJECTED, WORKFLOW_COMPLETED
                            actor VARCHAR(100) NOT NULL,
                            reason TEXT,
                            details_json JSONB,
                            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- Demo & Rapor Senaryosu İçin Başlangıç Kuralı (10.000 TL üzeri Yetersiz Bakiye ödemesi -> Finans Yönetici Onayı)
INSERT INTO workflow_rules (name, description, event_type, conditions_json, action_type, action_config_json, active, priority)
VALUES (
           'Yüksek Tutarlı Ödeme Hatası Onay Kuralı',
           '10.000 TL üzerindeki yetersiz bakiye kaynaklı başarısız ödemeleri finans yöneticisi onayına yönlendirir.',
           'PAYMENT_FAILED',
           '[
             {"field": "amount", "operator": "GT", "value": 10000},
             {"field": "reason", "operator": "EQ", "value": "yetersiz bakiye"}
           ]'::jsonb,
           'REQUIRE_APPROVAL',
           '{"assignedRole": "ROLE_ADMIN", "taskTitle": "Yüksek Tutarlı Ödeme Hatası Onayı"}'::jsonb,
           TRUE,
           10
       );