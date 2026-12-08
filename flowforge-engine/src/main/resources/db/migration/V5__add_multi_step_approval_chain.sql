-- 1. ApprovalTask tablosuna zincir adım takibi alanlarını ekle
ALTER TABLE approval_tasks
    ADD COLUMN IF NOT EXISTS step_number INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS total_steps INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS chain_steps_json JSONB;

-- 2. Mevcut tek adımlı görevler için varsayılan değerleri garantiye al
UPDATE approval_tasks
SET step_number = 1, total_steps = 1
WHERE step_number IS NULL OR total_steps IS NULL;

-- 3. 50.000 TL ve üzeri harcamalar için 2 Aşamalı Sıralı Onay Kuralı (1. Muhasebe -> 2. Müdür)
INSERT INTO workflow_rules (name, description, event_type, conditions_json, action_type, action_config_json, active, priority)
VALUES (
           'Yüksek Bütçeli Harcama Zinciri (50.000+ TL: Muhasebe -> Müdür)',
           '50.000 TL ve üzeri harcamalar önce Muhasebe mali kontrolünden geçer, ardından Müdür nihai onayına sunulur.',
           'PAYMENT_CREATED',
           '[{"field": "amount", "operator": "GTE", "value": 50000}]'::jsonb,
           'REQUIRE_APPROVAL',
           '{
             "assignedRole": "ROLE_FINANCE",
             "taskTitle": "Çok Aşamalı Bütçe Onayı (50.000+ TL)",
             "approvalChain": ["ROLE_FINANCE", "ROLE_ADMIN"]
           }'::jsonb,
           TRUE,
           0
       )
    ON CONFLICT (name) DO UPDATE SET
    conditions_json = EXCLUDED.conditions_json,
                              action_config_json = EXCLUDED.action_config_json,
                              active = TRUE,
                              priority = 0;