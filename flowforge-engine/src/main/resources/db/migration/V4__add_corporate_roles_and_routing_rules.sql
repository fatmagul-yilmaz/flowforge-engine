-- 1. Yeni Kurumsal Departman Rolleri
INSERT INTO roles (name, description)
VALUES ('ROLE_HR', 'İnsan Kaynakları Uzmanı - İzin ve mazeret onayları'),
       ('ROLE_ACCOUNTANT', 'Muhasebe Uzmanı - 5.000 TL altı harcama onayları')
    ON CONFLICT (name) DO NOTHING;

-- 2. Onay Görevlerine Talebi Açan Kişi (Maker-Checker) Sütunu
ALTER TABLE approval_tasks
    ADD COLUMN IF NOT EXISTS requested_by VARCHAR(100);

-- 3. Mevcut Eski Tekil Kuralı Pasife Alıp Kurumsal Departman Kurallarını Tanımlama
UPDATE workflow_rules
SET active = FALSE
WHERE name = 'Yüksek Tutarlı Ödeme Hatası Onay Kuralı';

INSERT INTO workflow_rules (name, description, event_type, conditions_json, action_type, action_config_json, active, priority)
VALUES
    -- Rol Yükseltme Talebi -> Müdür Onayı
    ('Departman Yetki / Rol Yükseltme Onayı',
     'Yeni kayıt olan kullanıcıların İK veya Muhasebe rol taleplerini Müdür onayına sunar.',
     'ROLE_UPGRADE_REQUESTED',
     '[]'::jsonb,
     'REQUIRE_APPROVAL',
     '{"assignedRole": "ROLE_ADMIN", "taskTitle": "Departman Yetki / Rol Tanımlama Onayı"}'::jsonb,
     TRUE, 1),

    -- 5 Gün Üzeri Uzun İzinler -> Müdür Onayı (Öncelik 10)
    ('Uzun Süreli İzin Talebi (Müdür Onayı)',
     '5 gün üzerindeki izin taleplerini doğrudan Müdür onayına yönlendirir.',
     'LEAVE_REQUESTED',
     '[{"field": "days", "operator": "GT", "value": 5}]'::jsonb,
     'REQUIRE_APPROVAL',
     '{"assignedRole": "ROLE_ADMIN", "taskTitle": "Uzun Süreli Personel İzin Onayı (5+ Gün)"}'::jsonb,
     TRUE, 10),

    -- 5 Gün ve Altı İzinler / Babalık / Diğer Mazeret -> İK Onayı (Öncelik 20)
    ('Standart İzin ve Mazeret Talebi (İK Onayı)',
     '5 gün ve altındaki babalık, evlilik ve günlük mazeret/uzaktan çalışma taleplerini İK onayına yönlendirir.',
     'LEAVE_REQUESTED',
     '[{"field": "days", "operator": "LTE", "value": 5}]'::jsonb,
     'REQUIRE_APPROVAL',
     '{"assignedRole": "ROLE_HR", "taskTitle": "İK Personel İzin / Mazeret Onayı"}'::jsonb,
     TRUE, 20),

    -- 5.000 TL ve Üzeri Harcamalar -> Müdür Onayı (Öncelik 10)
    ('Yüksek Tutarlı Harcama Talebi (Müdür Onayı)',
     '5.000 TL ve üzerindeki harcama/ödeme taleplerini Müdür onayına yönlendirir.',
     'PAYMENT_CREATED',
     '[{"field": "amount", "operator": "GTE", "value": 5000}]'::jsonb,
     'REQUIRE_APPROVAL',
     '{"assignedRole": "ROLE_ADMIN", "taskTitle": "Yüksek Tutarlı Harcama Onayı (5.000+ TL)"}'::jsonb,
     TRUE, 10),

    -- 5.000 TL Altı Harcamalar -> Muhasebe Onayı (Öncelik 20)
    ('Standart Harcama Talebi (Muhasebe Onayı)',
     '5.000 TL altındaki harcama ve ödeme taleplerini Muhasebe incelemesine yönlendirir.',
     'PAYMENT_CREATED',
     '[{"field": "amount", "operator": "LT", "value": 5000}]'::jsonb,
     'REQUIRE_APPROVAL',
     '{"assignedRole": "ROLE_ACCOUNTANT", "taskTitle": "Muhasebe Harcama İnceleme ve Onayı"}'::jsonb,
     TRUE, 20)
    ON CONFLICT (name) DO NOTHING;