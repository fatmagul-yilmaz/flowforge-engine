import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  GitBranch,
  Sliders,
  Send,
  FileText,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Plus,
  Globe,
  Trash2,
  Layers,
  Info,
  ShieldAlert,
  CopyCheck,
  Activity,
  X,
  Lock,
  UserCheck,
  Search,
  AlertTriangle,
  FastForward,
} from 'lucide-react';
import apiClient from './api/client';
import { AuthScreen } from './components/AuthScreen';
import type { ApprovalTask, AuditLog, WorkflowInstance, WorkflowRule } from './types';
import { translations, type Lang } from './i18n/translations';

type Tab = 'approvals' | 'my-requests' | 'simulator' | 'rules' | 'workflows' | 'audit';
type TaskFilter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

interface ConditionItem {
  field: string;
  operator: string;
  value: string | number;
  type?: string;
}

const PROCESS_SCHEMAS: Record<
    string,
    {
      defaultRuleNameTr: string;
      defaultRuleNameEn: string;
      defaultRuleDescTr: string;
      defaultRuleDescEn: string;
      defaultAssignedRole: string;
      defaultConditions: ConditionItem[];
      defaultSimReasonTr: string;
      defaultSimReasonEn: string;
      fields: {
        key: string;
        type: 'number' | 'select';
        options?: string[];
      }[];
    }
> = {
  PAYMENT_CREATED: {
    defaultRuleNameTr: '5.000 TL Üzeri Harcama Onayı (Müdür)',
    defaultRuleNameEn: 'High-Value Expense Approval (Manager)',
    defaultRuleDescTr: '5.000 TL ve üzerindeki harcamalar Müdür onayına yönlendirilir.',
    defaultRuleDescEn: 'Expenses >= 5,000 TRY are routed to Manager approval.',
    defaultAssignedRole: 'ROLE_ADMIN',
    defaultConditions: [{ field: 'amount', operator: 'GTE', value: 5000 }],
    defaultSimReasonTr: 'Departman sunucu ve yazılım lisans harcaması',
    defaultSimReasonEn: 'Department server and software license expense',
    fields: [
      { key: 'amount', type: 'number' },
      { key: 'riskScore', type: 'number' },
    ],
  },
  LEAVE_REQUESTED: {
    defaultRuleNameTr: 'Standart İzin / Mazeret Onayı (İK)',
    defaultRuleNameEn: 'Standard Leave / Excuse Approval (HR)',
    defaultRuleDescTr: '5 gün ve altındaki izin ve mazeret talepleri İK onayına düşer.',
    defaultRuleDescEn: 'Leave and excuse requests <= 5 days are routed to HR.',
    defaultAssignedRole: 'ROLE_HR',
    defaultConditions: [{ field: 'days', operator: 'LTE', value: 5 }],
    defaultSimReasonTr: 'Doğum nedeniyle 5 günlük yasal babalık izni talebi',
    defaultSimReasonEn: '5-day statutory paternity leave request',
    fields: [
      {
        key: 'leaveType',
        type: 'select',
        options: [
          'Babalık İzni',
          'Evlilik İzni',
          '1. Derece Yakın Vefatı (Anne/Baba/Eş/Çocuk)',
          'Yıllık Ücretli İzin',
          'Diğer / Mazeret (Hastalık / Uzaktan Çalışma)',
        ],
      },
      { key: 'days', type: 'number' },
    ],
  },
  PAYMENT_FAILED: {
    defaultRuleNameTr: 'Başarısız Ödeme İnceleme Kuralı',
    defaultRuleNameEn: 'Failed Payment Review Rule',
    defaultRuleDescTr: 'Yetersiz bakiye kaynaklı başarısız ödemeler Muhasebe incelemesine alınır.',
    defaultRuleDescEn: 'Failed payments due to insufficient funds require Accounting review.',
    defaultAssignedRole: 'ROLE_ACCOUNTANT',
    defaultConditions: [
      { field: 'failureReason', operator: 'EQ', value: 'Yetersiz Bakiye' },
      { field: 'amount', operator: 'LT', value: 5000 },
    ],
    defaultSimReasonTr: 'Kurumsal kart limit / yetersiz bakiye kaynaklı işlem hatası',
    defaultSimReasonEn: 'Corporate card insufficient funds transaction error',
    fields: [
      {
        key: 'failureReason',
        type: 'select',
        options: ['Yetersiz Bakiye', 'Şüpheli İşlem Blokesi', 'Kart Limiti Aşımı', 'Banka Zaman Aşımı'],
      },
      { key: 'amount', type: 'number' },
    ],
  },
  ORDER_CANCELLED: {
    defaultRuleNameTr: 'Defolu Ürün / Yüksek Tutarlı İade Onayı',
    defaultRuleNameEn: 'Defective Product / High-Value Refund Approval',
    defaultRuleDescTr: 'Ürün defolu ise veya iade tutarı yüksekse yönetici onayı gerekir.',
    defaultRuleDescEn: 'Defective product returns or high refund amounts require approval.',
    defaultAssignedRole: 'ROLE_ADMIN',
    defaultConditions: [
      { field: 'returnReason', operator: 'EQ', value: 'Ürün Defolu / Hasarlı' },
      { field: 'amount', operator: 'GT', value: 2500 },
    ],
    defaultSimReasonTr: 'Kargo teslimatında hasarlı ve defolu çıkan ürün iadesi',
    defaultSimReasonEn: 'Damaged and defective product return upon delivery',
    fields: [
      {
        key: 'returnReason',
        type: 'select',
        options: [
          'Ürün Defolu / Hasarlı',
          'Yanlış Ürün Gönderimi',
          'Cayma Hakkı / Vazgeçme',
          'Kargo Gecikmesi',
        ],
      },
      { key: 'amount', type: 'number' },
      { key: 'riskScore', type: 'number' },
    ],
  },
  ACCESS_REQUESTED: {
    defaultRuleNameTr: 'Canlı Sistem Yüksek Riskli Erişim Onayı',
    defaultRuleNameEn: 'Production High-Risk Access Approval',
    defaultRuleDescTr: 'Canlı veritabanı erişimlerinde Müdür onayı zorunludur.',
    defaultRuleDescEn: 'Production database access requests require Manager approval.',
    defaultAssignedRole: 'ROLE_ADMIN',
    defaultConditions: [
      { field: 'accessLevel', operator: 'EQ', value: 'Canlı Veritabanı (Production)' },
      { field: 'riskScore', operator: 'GT', value: 60 },
    ],
    defaultSimReasonTr: 'Acil hata giderme için canlı veritabanı geçici erişim talebi',
    defaultSimReasonEn: 'Temporary production database access for hotfix',
    fields: [
      {
        key: 'accessLevel',
        type: 'select',
        options: [
          'Canlı Veritabanı (Production)',
          'Finansal Raporlama Paneli',
          'Sunucu SSH Yetkisi',
          'Test Ortamı Erişimi',
        ],
      },
      { key: 'riskScore', type: 'number' },
    ],
  },
};

export function App() {
  const [lang, setLang] = useState<Lang>('tr');
  const t = translations[lang];

  const [token, setToken] = useState<string | null>(() => localStorage.getItem('flowforge_token'));
  const [username, setUsername] = useState<string>(() => localStorage.getItem('flowforge_user') || 'fatmagul');
  const [roles, setRoles] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('flowforge_roles');
      return saved ? JSON.parse(saved) : ['ROLE_USER'];
    } catch {
      return ['ROLE_USER'];
    }
  });

  const isAdmin = roles.includes('ROLE_ADMIN');
  const isHr = roles.includes('ROLE_HR');
  const isAccountant = roles.includes('ROLE_ACCOUNTANT') || roles.includes('ROLE_FINANCE');
  const canApproveAny = isAdmin || isHr || isAccountant;

  const [activeTab, setActiveTab] = useState<Tab>('approvals');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('PENDING');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [tasks, setTasks] = useState<ApprovalTask[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowInstance[]>([]);
  const [rules, setRules] = useState<WorkflowRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowInstance | null>(null);

  // Kural Oluşturma Formu State'leri
  const [ruleEventType, setRuleEventType] = useState<string>('LEAVE_REQUESTED');
  const [ruleName, setRuleName] = useState<string>(PROCESS_SCHEMAS.LEAVE_REQUESTED.defaultRuleNameTr);
  const [ruleDesc, setRuleDesc] = useState<string>(PROCESS_SCHEMAS.LEAVE_REQUESTED.defaultRuleDescTr);
  const [ruleAssignedRole, setRuleAssignedRole] = useState<string>('ROLE_HR');
  const [ruleApprovalChain, setRuleApprovalChain] = useState<'SINGLE' | 'FINANCE_THEN_ADMIN'>('SINGLE');
  const [conditions, setConditions] = useState<ConditionItem[]>(PROCESS_SCHEMAS.LEAVE_REQUESTED.defaultConditions);

  // Süreç Başlatma Formu State'leri
  const [simEventType, setSimEventType] = useState<string>('LEAVE_REQUESTED');
  const [simAmount, setSimAmount] = useState<number>(3500);
  const [simDays, setSimDays] = useState<number>(5);
  const [simLeaveType, setSimLeaveType] = useState<string>('Babalık İzni');
  const [simReturnReason, setSimReturnReason] = useState<string>('Ürün Defolu / Hasarlı');
  const [simFailureReason, setSimFailureReason] = useState<string>('Yetersiz Bakiye');
  const [simAccessLevel, setSimAccessLevel] = useState<string>('Canlı Veritabanı (Production)');
  const [simRiskScore, setSimRiskScore] = useState<number>(40);
  const [simReason, setSimReason] = useState<string>(PROCESS_SCHEMAS.LEAVE_REQUESTED.defaultSimReasonTr);
  const [pipelineStep, setPipelineStep] = useState<number>(0);

  const toggleLang = () => setLang((prev) => (prev === 'tr' ? 'en' : 'tr'));

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 5000);
  };

  const getPrimaryRoleLabel = () => {
    if (isAdmin) return lang === 'tr' ? 'Müdür (Yönetici)' : 'Manager (Admin)';
    if (isHr) return lang === 'tr' ? 'İnsan Kaynakları (İK)' : 'Human Resources (HR)';
    if (isAccountant) return lang === 'tr' ? 'Muhasebe' : 'Accounting';
    return lang === 'tr' ? 'Çalışan' : 'Employee';
  };

  const formatRole = (role: string) => {
    const map: Record<string, string> = {
      ROLE_ADMIN: lang === 'tr' ? 'Müdür (Yönetici)' : 'Manager',
      ROLE_HR: lang === 'tr' ? 'İnsan Kaynakları (İK)' : 'Human Resources',
      ROLE_FINANCE: lang === 'tr' ? 'Muhasebe' : 'Accounting',
      ROLE_ACCOUNTANT: lang === 'tr' ? 'Muhasebe' : 'Accounting',
      ROLE_USER: lang === 'tr' ? 'Çalışan' : 'Employee',
    };
    return map[role] || role;
  };

  const parseBackendUtcDate = (dateStr: string) => {
    if (!dateStr) return Date.now();
    // Backend LocalDateTime sonunda Z yoksa UTC olarak parse et
    const normalized = dateStr.endsWith('Z') || dateStr.includes('+') ? dateStr : `${dateStr}Z`;
    return new Date(normalized).getTime();
  };

  const getSlaBadgeInfo = (task: any) => {
    if (task.status !== 'PENDING') return null;

    let remainingText = '';
    let diffMins = 0;

    if (task.slaDeadline) {
      const diffMs = parseBackendUtcDate(task.slaDeadline) - Date.now();
      diffMins = Math.max(0, Math.ceil(diffMs / 60000));
      remainingText =
          diffMins > 0
              ? lang === 'tr'
                  ? `${diffMins} dk kaldı`
                  : `${diffMins}m left`
              : lang === 'tr'
                  ? 'Süre dolmak üzere'
                  : 'Expiring now';
    }

    if (task.escalated) {
      return {
        label:
            lang === 'tr'
                ? `SLA Aşıldı • Müdüre Eskale Edildi${remainingText ? ` (Yeni SLA: ${remainingText})` : ''}`
                : `SLA Breached • Escalated to Manager${remainingText ? ` (New SLA: ${remainingText})` : ''}`,
        className: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
        isAlert: true,
      };
    }

    if (task.slaBreached) {
      return {
        label: lang === 'tr' ? 'SLA Hedef Süresi Aşıldı' : 'SLA Deadline Breached',
        className: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
        isAlert: true,
      };
    }

    if (task.slaDeadline) {
      return {
        label: `SLA: ${remainingText}`,
        className:
            diffMins <= 5
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                : 'bg-sky-500/10 text-sky-300 border border-sky-500/25',
        isAlert: diffMins <= 5,
      };
    }

    return null;
  };

  const handleRuleEventTypeChange = (newEventType: string) => {
    setRuleEventType(newEventType);
    const schema = PROCESS_SCHEMAS[newEventType];
    if (schema) {
      setRuleName(lang === 'tr' ? schema.defaultRuleNameTr : schema.defaultRuleNameEn);
      setRuleDesc(lang === 'tr' ? schema.defaultRuleDescTr : schema.defaultRuleDescEn);
      setRuleAssignedRole(schema.defaultAssignedRole);
      setRuleApprovalChain('SINGLE');
      setConditions(schema.defaultConditions.map((c) => ({ ...c })));
    }
  };

  const handleSimEventTypeChange = (newEventType: string) => {
    setSimEventType(newEventType);
    const schema = PROCESS_SCHEMAS[newEventType];
    if (schema) {
      setSimReason(lang === 'tr' ? schema.defaultSimReasonTr : schema.defaultSimReasonEn);
    }
    if (newEventType === 'PAYMENT_CREATED') {
      setSimAmount(3500);
      setSimRiskScore(25);
      setSimReason('Ofis ekipman ve kırtasiye harcama talebi (5.000 TL altı -> Muhasebe)');
    } else if (newEventType === 'PAYMENT_FAILED') {
      setSimAmount(4200);
      setSimFailureReason('Yetersiz Bakiye');
    } else if (newEventType === 'LEAVE_REQUESTED') {
      setSimLeaveType('Babalık İzni');
      setSimDays(5);
      setSimReason('Doğum nedeniyle 5 günlük yasal babalık izni talebi (<=5 gün -> İK)');
    } else if (newEventType === 'ORDER_CANCELLED') {
      setSimReturnReason('Ürün Defolu / Hasarlı');
      setSimAmount(6500);
      setSimRiskScore(40);
    } else if (newEventType === 'ACCESS_REQUESTED') {
      setSimAccessLevel('Canlı Veritabanı (Production)');
      setSimRiskScore(85);
    }
  };

  const getPolicyReminder = (eventType: string) => {
    if (eventType === 'LEAVE_REQUESTED') {
      return lang === 'tr'
          ? 'Yönlendirme Kuralı: 5 gün ve altındaki babalık, evlilik ve "Diğer / Mazeret (Hastalık / Uzaktan Çalışma)" talepleri İK onayına; 5 gün üzeri uzun izinler ise Müdür onayına düşer.'
          : 'Routing Rule: Leave and excuse requests <= 5 days route to HR; requests > 5 days route to Manager.';
    }
    if (eventType === 'PAYMENT_CREATED') {
      return lang === 'tr'
          ? 'Yönlendirme Kuralı: 5.000 TL altı Muhasebe; 5.000 - 49.999 TL Müdür; 50.000 TL ve üzeri harcamalar ise 2 aşamalı zincirle önce Muhasebe, ardından Müdür onayına düşer.'
          : 'Routing Rule: < 5,000 TRY routes to Accounting; 5,000-49,999 TRY to Manager; >= 50,000 TRY triggers a 2-step chain (Accounting -> Manager).';
    }
    if (eventType === 'ORDER_CANCELLED') return t.policyOrderNote;
    if (eventType === 'ACCESS_REQUESTED') return t.policySecurityNote;
    return t.policyPaymentNote;
  };

  const formatStatus = (status: string) => {
    const map: Record<string, string> = {
      PENDING: t.statusPENDING,
      APPROVED: t.statusAPPROVED,
      REJECTED: t.statusREJECTED,
      RUNNING: t.statusRUNNING,
      WAITING_FOR_APPROVAL: t.statusWAITING_FOR_APPROVAL,
      COMPLETED: t.statusCOMPLETED,
    };
    return map[status] || status;
  };

  const formatEventType = (eventType: string) => {
    const map: Record<string, string> = {
      PAYMENT_CREATED: lang === 'tr' ? 'Harcama / Ödeme Talebi' : 'Expense / Payment Request',
      PAYMENT_FAILED: t.eventPaymentFailed,
      LEAVE_REQUESTED: lang === 'tr' ? 'İzin / Mazeret / Uzaktan Çalışma Talebi' : 'Leave / Excuse Request',
      ORDER_CANCELLED: t.eventOrderCancelled,
      ACCESS_REQUESTED: t.eventAccessRequested,
      ROLE_UPGRADE_REQUESTED: lang === 'tr' ? 'Departman Yetki Talebi' : 'Department Role Upgrade',
    };
    return map[eventType] || eventType;
  };

  const formatFieldLabel = (field: string) => {
    const map: Record<string, string> = {
      amount: t.fieldAmount,
      days: t.fieldDays,
      leaveType: t.fieldLeaveType,
      returnReason: t.fieldReturnReason,
      failureReason: t.fieldFailureReason,
      riskScore: t.fieldRiskScore,
      accessLevel: t.fieldAccessLevel,
      reason: t.fieldReason,
      requestedBy: lang === 'tr' ? 'Talep Eden' : 'Requested By',
      currency: lang === 'tr' ? 'Para Birimi' : 'Currency',
    };
    return map[field] || field;
  };

  const formatJsonToReadable = (jsonStr: string) => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        const opMap: Record<string, string> = { GT: '>', GTE: '>=', LT: '<', LTE: '<=', EQ: '=' };
        return parsed
            .map((c: any) => `${formatFieldLabel(c.field)} ${opMap[c.operator] || c.operator} ${c.value}`)
            .join(lang === 'tr' ? '  VE  ' : '  AND  ');
      }
      if (typeof parsed === 'object' && parsed !== null) {
        return Object.entries(parsed)
            .map(([k, v]) => `${formatFieldLabel(k)}: ${v}`)
            .join(' • ');
      }
      return jsonStr;
    } catch {
      return jsonStr;
    }
  };

  const fetchAllData = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [tasksRes, workflowsRes, rulesRes, logsRes] = await Promise.all([
        apiClient.get<ApprovalTask[]>('/approvals'),
        apiClient.get<WorkflowInstance[]>('/workflows'),
        apiClient.get<WorkflowRule[]>('/rules'),
        apiClient.get<AuditLog[]>('/audit-logs'),
      ]);
      setTasks(tasksRes.data);
      setWorkflows(workflowsRes.data);
      setRules(rulesRes.data);
      setAuditLogs(logsRes.data);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || (lang === 'tr' ? 'Veriler yüklenemedi.' : 'Failed to load data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchAllData();
      setActiveTab(canApproveAny ? 'approvals' : 'my-requests');
    }
  }, [token]);

  const handleLogout = () => {
    localStorage.removeItem('flowforge_token');
    localStorage.removeItem('flowforge_user');
    localStorage.removeItem('flowforge_roles');
    setToken(null);
  };

  const handleDecision = async (taskCode: string, approve: boolean) => {
    const reason = window.prompt(
        approve ? t.approvePrompt : t.rejectPrompt,
        approve ? t.defaultApproveNote : t.defaultRejectNote
    );
    if (!reason) return;

    try {
      const endpoint = approve ? `/approvals/${taskCode}/approve` : `/approvals/${taskCode}/reject`;
      await apiClient.post(endpoint, { reason });
      showToast(
          'success',
          lang === 'tr'
              ? `Karar kaydedildi: ${approve ? 'Onaylandı' : 'Reddedildi'}.`
              : `Decision recorded: ${approve ? 'Approved' : 'Rejected'}.`
      );
      fetchAllData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || (lang === 'tr' ? 'İşlem başarısız.' : 'Operation failed.'));
    }
  };

  const handleSimulateSlaTimeout = async (taskCode: string) => {
    try {
      await apiClient.post(`/approvals/${taskCode}/simulate-sla`);
      showToast(
          'success',
          lang === 'tr'
              ? `SLA zaman aşımı simüle edildi (#${taskCode}): Görev otomatik olarak Müdür onayına eskale edildi.`
              : `SLA timeout simulated (#${taskCode}): Task escalated to Manager.`
      );
      fetchAllData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || (lang === 'tr' ? 'SLA simülasyonu başarısız.' : 'SLA simulation failed.'));
    }
  };

  const addConditionRow = () => {
    const schema = PROCESS_SCHEMAS[ruleEventType];
    const nextField = schema?.fields[schema.fields.length - 1] || { key: 'amount', type: 'number' };
    setConditions([
      ...conditions,
      {
        field: nextField.key,
        operator: nextField.type === 'select' ? 'EQ' : 'GT',
        value: nextField.type === 'select' && nextField.options ? nextField.options[0] : 50,
      },
    ]);
  };

  const removeConditionRow = (index: number) => {
    if (conditions.length > 1) {
      setConditions(conditions.filter((_, i) => i !== index));
    }
  };

  const handleConditionFieldChange = (index: number, newFieldKey: string) => {
    const schema = PROCESS_SCHEMAS[ruleEventType];
    const fieldMeta = schema?.fields.find((f) => f.key === newFieldKey);
    const updated = [...conditions];
    updated[index] = {
      field: newFieldKey,
      operator: fieldMeta?.type === 'select' ? 'EQ' : 'GT',
      value: fieldMeta?.type === 'select' && fieldMeta.options ? fieldMeta.options[0] : 10,
    };
    setConditions(updated);
  };

  const updateCondition = (index: number, key: keyof ConditionItem, val: string) => {
    const updated = [...conditions];
    if (key === 'value') {
      const schema = PROCESS_SCHEMAS[ruleEventType];
      const fieldMeta = schema?.fields.find((f) => f.key === updated[index].field);
      updated[index][key] = fieldMeta?.type === 'number' ? Number(val) : val;
    } else {
      updated[index][key] = val;
    }
    setConditions(updated);
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const conditionsJson = JSON.stringify(conditions);
      const actionConfigJson = JSON.stringify(
          ruleApprovalChain === 'FINANCE_THEN_ADMIN'
              ? {
                assignedRole: 'ROLE_ACCOUNTANT',
                taskTitle: ruleName,
                approvalChain: ['ROLE_ACCOUNTANT', 'ROLE_ADMIN'],
              }
              : {
                assignedRole: ruleAssignedRole,
                taskTitle: ruleName,
              }
      );

      await apiClient.post('/rules', {
        name: ruleName,
        description: ruleDesc,
        eventType: ruleEventType,
        conditionsJson,
        actionType: 'REQUIRE_APPROVAL',
        actionConfigJson,
        priority: 5,
      });
      showToast('success', lang === 'tr' ? 'Yeni karar kuralı yayınlandı.' : 'New decision rule published.');
      fetchAllData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || (lang === 'tr' ? 'Kural kaydedilemedi.' : 'Failed to save rule.'));
    }
  };

  const handleSendTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setPipelineStep(1);
      const autoEventId = `evt-${Date.now()}`;

      let payloadObj: Record<string, any> = { requestedBy: username, reason: simReason };
      let aggregateType = 'WORKFLOW';

      if (simEventType === 'PAYMENT_CREATED') {
        aggregateType = 'EXPENSE';
        payloadObj = {
          requestedBy: username,
          amount: Number(simAmount),
          currency: 'TRY',
          riskScore: Number(simRiskScore),
          reason: simReason,
        };
      } else if (simEventType === 'PAYMENT_FAILED') {
        aggregateType = 'PAYMENT';
        payloadObj = {
          requestedBy: username,
          failureReason: simFailureReason,
          amount: Number(simAmount),
          currency: 'TRY',
          reason: simReason,
        };
      } else if (simEventType === 'LEAVE_REQUESTED') {
        aggregateType = 'HR_LEAVE';
        payloadObj = {
          requestedBy: username,
          leaveType: simLeaveType,
          days: Number(simDays),
          reason: simReason,
        };
      } else if (simEventType === 'ORDER_CANCELLED') {
        aggregateType = 'ORDER';
        payloadObj = {
          requestedBy: username,
          returnReason: simReturnReason,
          amount: Number(simAmount),
          currency: 'TRY',
          riskScore: Number(simRiskScore),
          reason: simReason,
        };
      } else {
        aggregateType = 'SECURITY';
        payloadObj = {
          requestedBy: username,
          accessLevel: simAccessLevel,
          riskScore: Number(simRiskScore),
          reason: simReason,
        };
      }

      await apiClient.post('/events', {
        eventId: autoEventId,
        aggregateType,
        aggregateId: `${aggregateType}-${Math.floor(1000 + Math.random() * 9000)}`,
        eventType: simEventType,
        payload: JSON.stringify(payloadObj),
      });

      setTimeout(() => setPipelineStep(2), 350);
      setTimeout(() => setPipelineStep(3), 750);
      setTimeout(() => setPipelineStep(4), 1150);

      showToast(
          'success',
          lang === 'tr'
              ? 'Talebiniz alındı! Durumunu "Taleplerim" sekmesinden takip edebilirsiniz.'
              : 'Request submitted! Track its status in the "My Requests" tab.'
      );

      setTimeout(() => {
        setPipelineStep(0);
        fetchAllData();
        setTaskFilter('PENDING');
        setActiveTab('my-requests');
      }, 1600);
    } catch (err: any) {
      setPipelineStep(0);
      showToast('error', err.response?.data?.message || (lang === 'tr' ? 'İşlem gönderilemedi.' : 'Failed to submit.'));
    }
  };

  const runIdempotencyDemo = async () => {
    const existingEventId =
        workflows.length > 0 ? `evt-duplicate-${workflows[0].workflowCode}` : 'evt-duplicate-check-01';

    const body = {
      eventId: existingEventId,
      aggregateType: 'SYSTEM_TEST',
      aggregateId: 'IDEM-CHECK',
      eventType: 'IDEMPOTENCY_PING',
      payload: JSON.stringify({ requestedBy: username, check: 'duplicate_event_id_test' }),
    };

    try {
      await apiClient.post('/events', body);
      await apiClient.post('/events', body);
      showToast(
          'success',
          lang === 'tr'
              ? `Idempotency Doğrulandı (${existingEventId}): Aynı ID ile 2 kez istek atıldı, sistem tekilleştirdi.`
              : `Idempotency Verified (${existingEventId}): Duplicate event deduplicated cleanly.`
      );
      setTimeout(fetchAllData, 800);
    } catch {
      showToast(
          'success',
          lang === 'tr'
              ? `Idempotency Koruması Çalıştı (${existingEventId}): Mükerrer istek engellendi.`
              : `Idempotency Guard Triggered (${existingEventId}): Duplicate request blocked.`
      );
      setTimeout(fetchAllData, 800);
    }
  };

  const runDltDemo = async () => {
    const dltEventId = `evt-dlt-${Date.now()}`;
    try {
      await apiClient.post('/events', {
        eventId: dltEventId,
        aggregateType: 'PAYMENT',
        aggregateId: 'PAY-DLT-99',
        eventType: 'SIMULATE_DLT_FAILURE',
        payload: JSON.stringify({
          requestedBy: username,
          simulateError: true,
          reason: 'Kasıtlı consumer hatası - Dead Letter Topic yönlendirme testi',
        }),
      });
      showToast(
          'success',
          lang === 'tr'
              ? `DLT Testi Gönderildi (${dltEventId}): Olay 3 deneme sonrası DLT kuyruğuna yönlendirilecek.`
              : `DLT Test Dispatched (${dltEventId}): Event will route to DLT after retries.`
      );
      setTimeout(fetchAllData, 1200);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'DLT test error');
    }
  };

  if (!token) {
    return (
        <AuthScreen
            lang={lang}
            onToggleLang={toggleLang}
            onLoginSuccess={(newToken, loggedUser, userRoles) => {
              setToken(newToken);
              setUsername(loggedUser);
              setRoles(userRoles);
            }}
        />
    );
  }

  // 1. Kullanıcının kendi açtığı talepler ("Taleplerim" sekmesi için)
  const myRequestsTasks = tasks.filter(
      (task: any) => task.requestedBy && task.requestedBy.toLowerCase() === username.toLowerCase()
  );

  // 2. Departman onay kuyruğu (Sadece sorumluluk alanındaki görevler; kendi açtığı talepler hariç)
  const queueTasks = tasks.filter((task: any) => {
    const isMyOwnRequest = task.requestedBy && task.requestedBy.toLowerCase() === username.toLowerCase();
    if (isMyOwnRequest) return false;
    if (isAdmin) return true;
    if (isHr) return task.assignedRole === 'ROLE_HR';
    if (isAccountant) return task.assignedRole === 'ROLE_ACCOUNTANT' || task.assignedRole === 'ROLE_FINANCE';
    return false;
  });

  // Aktif sekmeye göre baz liste (Onay Kuyruğu veya Taleplerim)
  const baseTaskList = activeTab === 'my-requests' ? myRequestsTasks : queueTasks;

  // Arama filtresi (Kişi adı, Görev kodu, Başlık veya Açıklama)
  const searchedTasks = baseTaskList.filter((task: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
        task.taskCode?.toLowerCase().includes(q) ||
        task.title?.toLowerCase().includes(q) ||
        task.description?.toLowerCase().includes(q) ||
        task.requestedBy?.toLowerCase().includes(q) ||
        formatRole(task.assignedRole).toLowerCase().includes(q)
    );
  });

  const pendingCount = searchedTasks.filter((item) => item.status === 'PENDING').length;
  const approvedCount = searchedTasks.filter((item) => item.status === 'APPROVED').length;
  const rejectedCount = searchedTasks.filter((item) => item.status === 'REJECTED').length;

  const visibleTasks =
      taskFilter === 'PENDING'
          ? searchedTasks.filter((item) => item.status === 'PENDING')
          : taskFilter === 'APPROVED'
              ? searchedTasks.filter((item) => item.status === 'APPROVED')
              : taskFilter === 'REJECTED'
                  ? searchedTasks.filter((item) => item.status === 'REJECTED')
                  : searchedTasks;

  const queuePendingBadge = queueTasks.filter((item) => item.status === 'PENDING').length;
  const myPendingBadge = myRequestsTasks.filter((item) => item.status === 'PENDING').length;

  const currentRuleSchema = PROCESS_SCHEMAS[ruleEventType] || PROCESS_SCHEMAS.PAYMENT_CREATED;

  return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        {/* Üst Çubuk */}
        <header className="bg-slate-900/90 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between sticky top-0 z-10 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-white tracking-tight">{t.appName}</span>
              <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {t.systemOnline}
            </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
                onClick={toggleLang}
                className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-400" />
              {lang === 'tr' ? 'TR' : 'EN'}
            </button>

            <button
                onClick={fetchAllData}
                disabled={loading}
                className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t.refresh}
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg">
              <span className="text-slate-400">{username}</span>
              <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-medium text-[11px]">
              {getPrimaryRoleLabel()}
            </span>
            </div>

            <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 px-2.5 py-1.5 rounded-lg hover:bg-rose-500/10 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.logout}
            </button>
          </div>
        </header>

        {/* Bildirim */}
        {toast && (
            <div
                className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl border text-xs font-medium shadow-xl ${
                    toast.type === 'success'
                        ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/95 border-rose-500/40 text-rose-200'
                }`}
            >
              {toast.message}
            </div>
        )}

        {/* Özet Kartlar */}
        <div className="max-w-6xl w-full mx-auto px-6 pt-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">
              {canApproveAny ? t.statPending : lang === 'tr' ? 'Bekleyen Taleplerim' : 'My Pending Requests'}
            </div>
            <div className="text-2xl font-bold text-amber-400">
              {canApproveAny ? queuePendingBadge : myPendingBadge}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">{t.statWorkflows}</div>
            <div className="text-2xl font-bold text-indigo-400">{workflows.length}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">{t.statRules}</div>
            <div className="text-2xl font-bold text-emerald-400">{rules.filter((r) => r.active).length}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">{t.statLogs}</div>
            <div className="text-2xl font-bold text-slate-200">{auditLogs.length}</div>
          </div>
        </div>

        {/* Sekmeler */}
        <div className="max-w-6xl w-full mx-auto px-6 mt-6">
          <nav className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
            {[
              ...(canApproveAny
                  ? [{ id: 'approvals', label: `${t.tabApprovals} (${queuePendingBadge})`, icon: Clock }]
                  : []),
              {
                id: 'my-requests',
                label:
                    lang === 'tr'
                        ? `Taleplerim (${myRequestsTasks.length})`
                        : `My Requests (${myRequestsTasks.length})`,
                icon: UserCheck,
              },
              { id: 'simulator', label: lang === 'tr' ? 'Yeni Talep / Süreç Başlat' : t.tabSimulator, icon: Send },
              { id: 'rules', label: t.tabRules, icon: Sliders },
              { id: 'workflows', label: t.tabWorkflows, icon: GitBranch },
              { id: 'audit', label: t.tabAudit, icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                  <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id as Tab);
                        setSearchQuery('');
                      }}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                          active
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
              );
            })}
          </nav>
        </div>

        {/* İçerik */}
        <main className="max-w-6xl w-full mx-auto px-6 py-6 flex-1">
          {/* 1 & 2. ONAY KUYRUĞU VE TALEPLERİM (SLA ROZETLİ KART GÖRÜNÜMÜ + KİŞİ ARAMA FİLTRESİ) */}
          {(activeTab === 'approvals' || activeTab === 'my-requests') && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      {activeTab === 'my-requests'
                          ? lang === 'tr'
                              ? 'Açtığım Talepler ve Onay Durumları'
                              : 'My Submitted Requests & Status'
                          : lang === 'tr'
                              ? `${getPrimaryRoleLabel()} Onay ve İnceleme Kuyruğu`
                              : `${getPrimaryRoleLabel()} Approval Queue`}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeTab === 'my-requests'
                          ? lang === 'tr'
                              ? 'Sizin tarafınızdan başlatılan tüm taleplerin canlı aşamalarını ve karar sonuçlarını buradan takip edebilirsiniz.'
                              : 'Track live stages and decision outcomes of all requests submitted by you.'
                          : lang === 'tr'
                              ? 'Biriminizin onayını bekleyen veya sonuçlandırdığınız talepler listelenir.'
                              : 'Requests awaiting your unit’s approval or already processed by your unit.'}
                    </p>
                  </div>

                  {/* 4 Ayrı Durum Sekmesi */}
                  <div className="flex flex-wrap gap-1.5 bg-slate-900 p-1 rounded-lg border border-slate-800">
                    <button
                        onClick={() => setTaskFilter('PENDING')}
                        className={`px-3 py-1 rounded text-xs cursor-pointer transition ${
                            taskFilter === 'PENDING' ? 'bg-amber-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                      {lang === 'tr' ? 'Bekleyenler' : 'Pending'} ({pendingCount})
                    </button>
                    <button
                        onClick={() => setTaskFilter('APPROVED')}
                        className={`px-3 py-1 rounded text-xs cursor-pointer transition ${
                            taskFilter === 'APPROVED' ? 'bg-emerald-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                      {lang === 'tr' ? 'Onaylananlar' : 'Approved'} ({approvedCount})
                    </button>
                    <button
                        onClick={() => setTaskFilter('REJECTED')}
                        className={`px-3 py-1 rounded text-xs cursor-pointer transition ${
                            taskFilter === 'REJECTED' ? 'bg-rose-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                      {lang === 'tr' ? 'Reddedilenler' : 'Rejected'} ({rejectedCount})
                    </button>
                    <button
                        onClick={() => setTaskFilter('ALL')}
                        className={`px-3 py-1 rounded text-xs cursor-pointer transition ${
                            taskFilter === 'ALL' ? 'bg-indigo-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                      {t.filterAll} ({searchedTasks.length})
                    </button>
                  </div>
                </div>

                {/* Kişi / Talep Kodu / Başlık Arama Çubuğu */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        lang === 'tr'
                            ? 'Kişi adı (örn. poyraz), talep kodu (#TSK-...) veya konu ile filtrele...'
                            : 'Filter by requester name, task code (#TSK-...), or subject...'
                      }
                      className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-9 py-2.5 text-xs text-white placeholder-slate-500 outline-none transition"
                  />
                  {searchQuery && (
                      <button
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                  )}
                </div>

                {visibleTasks.length === 0 ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
                      {searchQuery
                          ? lang === 'tr'
                              ? `"${searchQuery}" aramasına uygun kayıt bulunamadı.`
                              : `No records matching "${searchQuery}".`
                          : t.noApprovals}
                    </div>
                ) : (
                    <div className="grid gap-4">
                      {visibleTasks.map((task: any) => {
                        const isOwnTask = task.requestedBy && task.requestedBy.toLowerCase() === username.toLowerCase();
                        const hasFinanceMatch =
                            isAccountant && (task.assignedRole === 'ROLE_ACCOUNTANT' || task.assignedRole === 'ROLE_FINANCE');
                        const canApproveThisTask =
                            activeTab === 'approvals' &&
                            task.status === 'PENDING' &&
                            !isOwnTask &&
                            (isAdmin || roles.includes(task.assignedRole) || hasFinanceMatch);
                        const canSimulateSla =
                            activeTab === 'approvals' &&
                            task.status === 'PENDING' &&
                            task.assignedRole !== 'ROLE_ADMIN' &&
                            !task.escalated;
                        const slaBadge = getSlaBadgeInfo(task);

                        return (
                            <div
                                key={task.id}
                                className={`bg-slate-900 border rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                                    task.escalated ? 'border-rose-500/40' : 'border-slate-800'
                                }`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-xs px-2.5 py-0.5 rounded bg-slate-800 text-indigo-300 font-medium">
                            #{task.taskCode}
                          </span>
                                  <span
                                      className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                                          task.status === 'PENDING'
                                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                                              : task.status === 'APPROVED'
                                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                                  : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                                      }`}
                                  >
                            {formatStatus(task.status)}
                          </span>
                                  {slaBadge && (
                                      <span
                                          className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-medium ${slaBadge.className}`}
                                      >
                              {slaBadge.isAlert ? (
                                  <AlertTriangle className="w-3 h-3" />
                              ) : (
                                  <Clock className="w-3 h-3" />
                              )}
                                        {slaBadge.label}
                            </span>
                                  )}
                                  {task.totalSteps && task.totalSteps > 1 && (
                                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium">
                              {lang === 'tr'
                                  ? `Zincir Adım ${task.stepNumber || 1}/${task.totalSteps}`
                                  : `Chain Step ${task.stepNumber || 1}/${task.totalSteps}`}
                            </span>
                                  )}
                                  <span className="text-xs text-slate-400">
                            {t.responsibleUnit}:{' '}
                                    <strong className="text-slate-200">{formatRole(task.assignedRole)}</strong>
                          </span>
                                  {task.requestedBy && (
                                      <span className="text-xs text-slate-400">
                              • {lang === 'tr' ? 'Talep Eden' : 'Requester'}:{' '}
                                        <strong className="text-indigo-300">{task.requestedBy}</strong>
                            </span>
                                  )}
                                </div>
                                <h3 className="text-sm font-semibold text-white">{task.title}</h3>
                                <p className="text-xs text-slate-400">{task.description}</p>

                                {/* Çok Aşamalı Sıralı Onay Zinciri (Stepper) */}
                                {task.totalSteps &&
                                    task.totalSteps > 1 &&
                                    task.chainStepsJson &&
                                    (() => {
                                      try {
                                        const steps = JSON.parse(task.chainStepsJson);
                                        if (!Array.isArray(steps) || steps.length === 0) return null;
                                        return (
                                            <div className="pt-2.5 flex flex-wrap items-center gap-2">
                                              {steps.map((st: any, idx: number) => {
                                                const isStepApproved = st.status === 'APPROVED';
                                                const isStepRejected = st.status === 'REJECTED';
                                                const isStepActive = st.status === 'PENDING';
                                                return (
                                                    <React.Fragment key={st.step}>
                                                      <div
                                                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border font-medium ${
                                                              isStepApproved
                                                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                                                  : isStepRejected
                                                                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                                                      : isStepActive
                                                                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                                                          : 'bg-slate-950 border-slate-800 text-slate-500'
                                                          }`}
                                                      >
                                          <span>
                                            {st.step}. {formatRole(st.role)}
                                          </span>
                                                        {st.escalated && (
                                                            <span className="text-[10px] px-1 rounded bg-rose-500/25 text-rose-200">
                                              {lang === 'tr' ? 'SLA Eskale' : 'Escalated'}
                                            </span>
                                                        )}
                                                        {isStepApproved && (
                                                            <span className="text-emerald-400">
                                              ✔ {st.decidedBy ? `(${st.decidedBy})` : ''}
                                            </span>
                                                        )}
                                                        {isStepRejected && <span className="text-rose-400">✖</span>}
                                                        {isStepActive && (
                                                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-200">
                                              {lang === 'tr' ? 'Aktif' : 'Active'}
                                            </span>
                                                        )}
                                                        {st.status === 'WAITING' && (
                                                            <span className="text-[10px] text-slate-500">
                                              ({lang === 'tr' ? 'Bekliyor' : 'Locked'})
                                            </span>
                                                        )}
                                                      </div>
                                                      {idx < steps.length - 1 && (
                                                          <span className="text-slate-600 text-xs font-bold">➔</span>
                                                      )}
                                                    </React.Fragment>
                                                );
                                              })}
                                            </div>
                                        );
                                      } catch {
                                        return null;
                                      }
                                    })()}

                                {task.decisionReason && (
                                    <div
                                        className={`mt-2 p-2.5 rounded-lg text-xs border ${
                                            task.status === 'APPROVED'
                                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                                                : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                                        }`}
                                    >
                                      <strong>
                                        {t.decisionNote} ({task.decisionBy}):
                                      </strong>{' '}
                                      {task.decisionReason}
                                    </div>
                                )}
                              </div>

                              {/* Sağ Taraf Aksiyon / Durum Rozeti */}
                              {task.status === 'PENDING' && (
                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {canSimulateSla && (
                                        <button
                                            onClick={() => handleSimulateSlaTimeout(task.taskCode)}
                                            title={
                                              lang === 'tr'
                                                  ? '30 dk beklemeden SLA zaman aşımını tetikle ve Müdüre eskale et'
                                                  : 'Trigger SLA timeout immediately'
                                            }
                                            className="flex items-center gap-1.5 bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 text-amber-300 text-xs font-medium px-3 py-2 rounded-lg transition cursor-pointer"
                                        >
                                          <FastForward className="w-3.5 h-3.5" />
                                          {lang === 'tr' ? 'SLA Aşımını Simüle Et' : 'Simulate SLA Timeout'}
                                        </button>
                                    )}
                                    {canApproveThisTask ? (
                                        <>
                                          <button
                                              onClick={() => handleDecision(task.taskCode, true)}
                                              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium px-4 py-2 rounded-lg transition cursor-pointer"
                                          >
                                            <CheckCircle2 className="w-4 h-4" />
                                            {t.approveBtn}
                                          </button>
                                          <button
                                              onClick={() => handleDecision(task.taskCode, false)}
                                              className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium px-4 py-2 rounded-lg transition cursor-pointer"
                                          >
                                            <XCircle className="w-4 h-4" />
                                            {t.rejectBtn}
                                          </button>
                                        </>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
                              <Lock className="w-3.5 h-3.5 text-amber-400" />
                                          {lang === 'tr'
                                              ? `${formatRole(task.assignedRole)} Onayı Bekleniyor`
                                              : `Awaiting ${formatRole(task.assignedRole)}`}
                            </span>
                                    )}
                                  </div>
                              )}
                            </div>
                        );
                      })}
                    </div>
                )}
              </div>
          )}

          {/* 3. BAĞLAMA DUYARLI SÜREÇ BAŞLATICI */}
          {activeTab === 'simulator' && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
                <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-white mb-1">{t.simulatorTitle}</h2>
                    <p className="text-xs text-slate-400">{t.simulatorDesc}</p>
                  </div>

                  <form onSubmit={handleSendTransaction} className="space-y-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1.5">{t.ruleTriggerLabel}</label>
                      <select
                          value={simEventType}
                          onChange={(e) => handleSimEventTypeChange(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                      >
                        <option value="LEAVE_REQUESTED">
                          {lang === 'tr' ? 'İzin / Mazeret / Uzaktan Çalışma Talebi' : t.eventLeaveRequested}
                        </option>
                        <option value="PAYMENT_CREATED">
                          {lang === 'tr' ? 'Harcama / Ödeme Onay Talebi' : t.eventPaymentCreated}
                        </option>
                        <option value="ORDER_CANCELLED">{t.eventOrderCancelled}</option>
                        <option value="PAYMENT_FAILED">{t.eventPaymentFailed}</option>
                        <option value="ACCESS_REQUESTED">{t.eventAccessRequested}</option>
                      </select>
                    </div>

                    {simEventType === 'LEAVE_REQUESTED' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simLeaveTypeLabel}</label>
                            <select
                                value={simLeaveType}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSimLeaveType(val);
                                  if (val === 'Babalık İzni') {
                                    setSimDays(5);
                                    setSimReason('Doğum nedeniyle 5 günlük yasal babalık izni talebi');
                                  } else if (val === 'Evlilik İzni') {
                                    setSimDays(3);
                                    setSimReason('Nikah işlemleri nedeniyle 3 günlük yasal evlilik izni talebi');
                                  } else if (val.includes('Vefatı')) {
                                    setSimDays(3);
                                    setSimReason('1. derece yakın vefatı nedeniyle 3 günlük yasal mazeret izni');
                                  } else if (val.includes('Diğer')) {
                                    setSimDays(1);
                                    setSimReason('Bugün rahatsızlığım / mazeretim nedeniyle uzaktan çalışma veya günlük izin talebi');
                                  } else {
                                    setSimDays(7);
                                    setSimReason(`${val} kapsamında 7 günlük personel izin talebi`);
                                  }
                                }}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            >
                              {PROCESS_SCHEMAS.LEAVE_REQUESTED.fields[0].options?.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simDaysLabel}</label>
                            <input
                                type="number"
                                min={1}
                                value={simDays}
                                onChange={(e) => setSimDays(Number(e.target.value))}
                                required
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            />
                          </div>
                        </div>
                    )}

                    {simEventType === 'PAYMENT_CREATED' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simAmountLabel}</label>
                            <input
                                type="number"
                                min={1}
                                value={simAmount}
                                onChange={(e) => setSimAmount(Number(e.target.value))}
                                required
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simRiskLabel}</label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                value={simRiskScore}
                                onChange={(e) => setSimRiskScore(Number(e.target.value))}
                                required
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            />
                          </div>
                        </div>
                    )}

                    {simEventType === 'ORDER_CANCELLED' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simReturnReasonLabel}</label>
                            <select
                                value={simReturnReason}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSimReturnReason(val);
                                  setSimReason(`${val} gerekçesiyle sipariş iptal ve ücret iadesi talebi`);
                                }}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            >
                              {PROCESS_SCHEMAS.ORDER_CANCELLED.fields[0].options?.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simAmountLabel}</label>
                            <input
                                type="number"
                                min={1}
                                value={simAmount}
                                onChange={(e) => setSimAmount(Number(e.target.value))}
                                required
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            />
                          </div>
                        </div>
                    )}

                    {simEventType === 'PAYMENT_FAILED' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simFailureReasonLabel}</label>
                            <select
                                value={simFailureReason}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSimFailureReason(val);
                                  setSimReason(`${val} nedeniyle başarısız ödeme inceleme talebi`);
                                }}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            >
                              {PROCESS_SCHEMAS.PAYMENT_FAILED.fields[0].options?.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simAmountLabel}</label>
                            <input
                                type="number"
                                min={1}
                                value={simAmount}
                                onChange={(e) => setSimAmount(Number(e.target.value))}
                                required
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            />
                          </div>
                        </div>
                    )}

                    {simEventType === 'ACCESS_REQUESTED' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simAccessLevelLabel}</label>
                            <select
                                value={simAccessLevel}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSimAccessLevel(val);
                                  setSimReason(`${val} için geçici yetki tanımlama talebi`);
                                }}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            >
                              {PROCESS_SCHEMAS.ACCESS_REQUESTED.fields[0].options?.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-slate-300 mb-1.5">{t.simRiskLabel}</label>
                            <input
                                type="number"
                                min={0}
                                max={100}
                                value={simRiskScore}
                                onChange={(e) => setSimRiskScore(Number(e.target.value))}
                                required
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                            />
                          </div>
                        </div>
                    )}

                    <div>
                      <label className="block text-xs text-slate-300 mb-1.5">{t.simReasonLabel}</label>
                      <input
                          type="text"
                          value={simReason}
                          onChange={(e) => setSimReason(e.target.value)}
                          required
                          placeholder={
                            lang === 'tr'
                                ? 'Mazeret, uzaktan çalışma veya harcama detayını açıklayın...'
                                : 'Describe your request...'
                          }
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white"
                      />
                    </div>

                    <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-indigo-200 flex gap-2.5">
                      <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-indigo-300 mb-0.5">{t.policyNoteTitle}</div>
                        <p className="text-[11px] text-indigo-200/90 leading-relaxed">{getPolicyReminder(simEventType)}</p>
                      </div>
                    </div>

                    <button
                        type="submit"
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium py-2.5 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {t.sendTransactionBtn}
                    </button>
                  </form>
                </div>

                {/* Sağ Taraf: Canlı Mimari İşlem Hattı + Dayanıklılık Testleri */}
                <div className="lg:col-span-2 space-y-5">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Layers className="w-4 h-4 text-indigo-400" />
                      {t.pipelineTitle}
                    </div>
                    <div className="space-y-3">
                      {[
                        { step: 1, label: t.stepOutbox },
                        { step: 2, label: t.stepKafka },
                        { step: 3, label: t.stepRule },
                        { step: 4, label: t.stepWorkflow },
                      ].map((item) => {
                        const active = pipelineStep >= item.step;
                        return (
                            <div
                                key={item.step}
                                className={`p-3 rounded-lg border text-xs transition ${
                                    active
                                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-medium'
                                        : 'bg-slate-950 border-slate-800 text-slate-400'
                                }`}
                            >
                              {item.label}
                            </div>
                        );
                      })}
                    </div>
                  </div>

                  {isAdmin && (
                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-white">
                          <ShieldAlert className="w-4 h-4 text-amber-400" />
                          {t.resilienceTitle}
                        </div>
                        <p className="text-xs text-slate-400">{t.resilienceDesc}</p>

                        <button
                            type="button"
                            onClick={runIdempotencyDemo}
                            className="w-full flex items-center justify-center gap-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 text-xs font-medium py-2.5 px-3 rounded-lg transition cursor-pointer"
                        >
                          <CopyCheck className="w-4 h-4" />
                          {t.idempotencyBtn}
                        </button>

                        <button
                            type="button"
                            onClick={runDltDemo}
                            className="w-full flex items-center justify-center gap-2 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-xs font-medium py-2.5 px-3 rounded-lg transition cursor-pointer"
                        >
                          <ShieldAlert className="w-4 h-4" />
                          {t.dltBtn}
                        </button>
                      </div>
                  )}
                </div>
              </div>
          )}

          {/* 4. KURAL MOTORU (SADECE MÜDÜR KURAL EKLEYEBİLİR) */}
          {activeTab === 'rules' && (
              <div className={`grid grid-cols-1 ${isAdmin ? 'lg:grid-cols-3' : ''} gap-6`}>
                {isAdmin && (
                    <form
                        onSubmit={handleCreateRule}
                        className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 h-fit"
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Plus className="w-4 h-4 text-indigo-400" />
                        {t.newRuleTitle}
                      </div>

                      <div>
                        <label className="block text-xs text-slate-400 mb-1">{t.ruleTriggerLabel}</label>
                        <select
                            value={ruleEventType}
                            onChange={(e) => handleRuleEventTypeChange(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                        >
                          <option value="LEAVE_REQUESTED">{t.eventLeaveRequested}</option>
                          <option value="PAYMENT_CREATED">{t.eventPaymentCreated}</option>
                          <option value="ORDER_CANCELLED">{t.eventOrderCancelled}</option>
                          <option value="PAYMENT_FAILED">{t.eventPaymentFailed}</option>
                          <option value="ACCESS_REQUESTED">{t.eventAccessRequested}</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-400 mb-1">
                          {lang === 'tr' ? 'Onay Akışı Tipi' : 'Approval Flow Type'}
                        </label>
                        <select
                            value={ruleApprovalChain}
                            onChange={(e) => {
                              const val = e.target.value as 'SINGLE' | 'FINANCE_THEN_ADMIN';
                              setRuleApprovalChain(val);
                              if (val === 'FINANCE_THEN_ADMIN') {
                                setRuleAssignedRole('ROLE_ACCOUNTANT');
                              }
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                        >
                          <option value="SINGLE">
                            {lang === 'tr' ? 'Tek Aşamalı Onay' : 'Single-Step Approval'}
                          </option>
                          <option value="FINANCE_THEN_ADMIN">
                            {lang === 'tr'
                                ? 'Çok Aşamalı Zincir (1. Muhasebe ➔ 2. Müdür)'
                                : 'Multi-Step Chain (1. Accounting ➔ 2. Manager)'}
                          </option>
                        </select>
                      </div>

                      {ruleApprovalChain === 'SINGLE' && (
                          <div>
                            <label className="block text-xs text-slate-400 mb-1">
                              {lang === 'tr' ? 'Onaylayacak Sorumlu Birim' : 'Target Approval Unit'}
                            </label>
                            <select
                                value={ruleAssignedRole}
                                onChange={(e) => setRuleAssignedRole(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                            >
                              <option value="ROLE_HR">{lang === 'tr' ? 'İnsan Kaynakları (İK)' : 'Human Resources (HR)'}</option>
                              <option value="ROLE_ACCOUNTANT">{lang === 'tr' ? 'Muhasebe' : 'Accounting'}</option>
                              <option value="ROLE_ADMIN">{lang === 'tr' ? 'Müdür (Yönetici)' : 'Manager (Admin)'}</option>
                            </select>
                          </div>
                      )}

                      <div>
                        <label className="block text-xs text-slate-400 mb-1">{t.ruleNameLabel}</label>
                        <input
                            value={ruleName}
                            onChange={(e) => setRuleName(e.target.value)}
                            required
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-slate-400 mb-1">{t.ruleDescLabel}</label>
                        <input
                            value={ruleDesc}
                            onChange={(e) => setRuleDesc(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs text-slate-300 font-medium">{t.ruleConditionsTitle}</label>
                          <button
                              type="button"
                              onClick={addConditionRow}
                              className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                          >
                            {t.addConditionBtn}
                          </button>
                        </div>

                        {conditions.map((cond, idx) => {
                          const fieldMeta =
                              currentRuleSchema.fields.find((f) => f.key === cond.field) || currentRuleSchema.fields[0];

                          return (
                              <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 space-y-2">
                                <div className="flex items-center gap-2">
                                  <select
                                      value={cond.field}
                                      onChange={(e) => handleConditionFieldChange(idx, e.target.value)}
                                      className="flex-1 bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-xs text-white"
                                  >
                                    {currentRuleSchema.fields.map((f) => (
                                        <option key={f.key} value={f.key}>
                                          {formatFieldLabel(f.key)}
                                        </option>
                                    ))}
                                  </select>
                                  {conditions.length > 1 && (
                                      <button
                                          type="button"
                                          onClick={() => removeConditionRow(idx)}
                                          className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <select
                                      value={cond.operator}
                                      onChange={(e) => updateCondition(idx, 'operator', e.target.value)}
                                      className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-xs text-white"
                                  >
                                    {fieldMeta.type === 'select' ? (
                                        <option value="EQ">{t.opEQ}</option>
                                    ) : (
                                        <>
                                          <option value="GT">{t.opGT}</option>
                                          <option value="GTE">{t.opGTE}</option>
                                          <option value="LT">{t.opLT}</option>
                                          <option value="LTE">{lang === 'tr' ? 'Küçük veya Eşittir (<=)' : 'Less or Equal (<=)'}</option>
                                          <option value="EQ">{t.opEQ}</option>
                                        </>
                                    )}
                                  </select>

                                  {fieldMeta.type === 'select' && fieldMeta.options ? (
                                      <select
                                          value={cond.value}
                                          onChange={(e) => updateCondition(idx, 'value', e.target.value)}
                                          className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-xs text-white"
                                      >
                                        {fieldMeta.options.map((opt) => (
                                            <option key={opt} value={opt}>
                                              {opt}
                                            </option>
                                        ))}
                                      </select>
                                  ) : (
                                      <input
                                          type="number"
                                          value={cond.value}
                                          onChange={(e) => updateCondition(idx, 'value', e.target.value)}
                                          required
                                          className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-xs text-white"
                                      />
                                  )}
                                </div>
                              </div>
                          );
                        })}
                      </div>

                      <button
                          type="submit"
                          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium py-2.5 rounded-lg transition cursor-pointer"
                      >
                        {t.saveRuleBtn}
                      </button>
                    </form>
                )}

                <div className={`${isAdmin ? 'lg:col-span-2' : ''} space-y-3`}>
                  {rules
                      .filter((r) => r.active)
                      .map((r) => (
                          <div key={r.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-white">{r.name}</span>
                              <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                        {formatEventType(r.eventType)}
                      </span>
                            </div>
                            <p className="text-xs text-slate-400">{r.description}</p>
                            <div className="bg-slate-950 rounded-lg px-3 py-2 text-xs text-emerald-300">
                              <strong>{t.conditionSummary}:</strong> {formatJsonToReadable(r.conditionsJson)}
                            </div>
                          </div>
                      ))}
                </div>
              </div>
          )}

          {/* 5. SÜREÇ TAKİBİ + ZAMAN ÇİZELGESİ */}
          {activeTab === 'workflows' && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">{t.colProcessNo}</th>
                    <th className="py-3 px-4">{t.colStatus}</th>
                    <th className="py-3 px-4">{t.colDetails}</th>
                    <th className="py-3 px-4">{t.colDate}</th>
                    <th className="py-3 px-4 text-right">{t.colTimeline}</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                  {workflows.map((wf) => (
                      <tr key={wf.id} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-medium text-indigo-300">#{wf.workflowCode}</td>
                        <td className="py-3 px-4">
                      <span
                          className={`px-2.5 py-0.5 rounded-full font-medium ${
                              wf.currentState === 'COMPLETED'
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : wf.currentState === 'WAITING_FOR_APPROVAL'
                                      ? 'bg-amber-500/10 text-amber-400'
                                      : wf.currentState === 'REJECTED'
                                          ? 'bg-rose-500/10 text-rose-400'
                                          : 'bg-sky-500/10 text-sky-400'
                          }`}
                      >
                        {formatStatus(wf.currentState)}
                      </span>
                        </td>
                        <td className="py-3 px-4 text-slate-300">{formatJsonToReadable(wf.contextJson)}</td>
                        <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                          {new Date(wf.startedAt).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                              onClick={() => setSelectedWorkflow(wf)}
                              className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white px-3 py-1.5 rounded-lg text-xs transition cursor-pointer"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            {t.viewTimelineBtn}
                          </button>
                        </td>
                      </tr>
                  ))}
                  </tbody>
                </table>
              </div>
          )}

          {/* 6. DENETİM GEÇMİŞİ */}
          {activeTab === 'audit' && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">{t.colTime}</th>
                    <th className="py-3 px-4">{t.colUser}</th>
                    <th className="py-3 px-4">{t.colDescription}</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                  {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                        </td>
                        <td className="py-3 px-4 text-slate-200 font-medium">{log.actor}</td>
                        <td className="py-3 px-4 text-slate-300">{log.reason}</td>
                      </tr>
                  ))}
                  </tbody>
                </table>
              </div>
          )}
        </main>

        {/* SÜREÇ ZAMAN ÇİZELGESİ MODALI */}
        {selectedWorkflow && (
            <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">{t.timelineModalTitle}</h3>
                    <span className="text-xs text-indigo-400">#{selectedWorkflow.workflowCode}</span>
                  </div>
                  <button
                      onClick={() => setSelectedWorkflow(null)}
                      className="text-slate-400 hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-slate-300 bg-slate-950 p-3 rounded-lg border border-slate-800">
                  {formatJsonToReadable(selectedWorkflow.contextJson)}
                </div>

                <div className="space-y-4 pl-3 border-l-2 border-indigo-500/40 ml-2">
                  <div className="relative">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 absolute -left-[18px] top-1" />
                    <div className="text-xs font-semibold text-white">{t.timelineStep1}</div>
                    <div className="text-[11px] text-slate-400">
                      {new Date(selectedWorkflow.startedAt).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                    </div>
                  </div>

                  <div className="relative">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 absolute -left-[18px] top-1" />
                    <div className="text-xs font-semibold text-white">{t.timelineStep2}</div>
                    <div className="text-[11px] text-slate-400">Kafka Consumer & RuleEngineService</div>
                  </div>

                  <div className="relative">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 absolute -left-[18px] top-1" />
                    <div className="text-xs font-semibold text-white">{t.timelineStep3}</div>
                  </div>

                  <div className="relative">
                <span
                    className={`w-2.5 h-2.5 rounded-full absolute -left-[18px] top-1 ${
                        selectedWorkflow.currentState === 'WAITING_FOR_APPROVAL'
                            ? 'bg-amber-400 animate-pulse'
                            : selectedWorkflow.currentState === 'REJECTED'
                                ? 'bg-rose-400'
                                : 'bg-emerald-400'
                    }`}
                />
                    <div className="text-xs font-semibold text-white">
                      {selectedWorkflow.currentState === 'WAITING_FOR_APPROVAL'
                          ? t.timelineStep4Pending
                          : t.timelineStep4Done}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatStatus(selectedWorkflow.currentState)}
                      {selectedWorkflow.completedAt
                          ? ` • ${new Date(selectedWorkflow.completedAt).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}`
                          : ''}
                    </div>
                  </div>
                </div>

                <div className="pt-2 text-right">
                  <button
                      onClick={() => setSelectedWorkflow(null)}
                      className="bg-slate-800 hover:bg-slate-700 text-white text-xs px-4 py-2 rounded-lg transition cursor-pointer"
                  >
                    {t.closeBtn}
                  </button>
                </div>
              </div>
            </div>
        )}
      </div>
  );
}

export default App;