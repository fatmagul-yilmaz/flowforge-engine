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
  Activity,
} from 'lucide-react';
import apiClient from './api/client';
import { AuthScreen } from './components/AuthScreen';
import type { ApprovalTask, AuditLog, WorkflowInstance, WorkflowRule } from './types';

type Tab = 'approvals' | 'workflows' | 'rules' | 'simulator' | 'audit';

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('flowforge_token'));
  const [username, setUsername] = useState<string>(() => localStorage.getItem('flowforge_user') || 'admin');
  const [activeTab, setActiveTab] = useState<Tab>('approvals');

  const [tasks, setTasks] = useState<ApprovalTask[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowInstance[]>([]);
  const [rules, setRules] = useState<WorkflowRule[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Kural oluşturma formu
  const [ruleName, setRuleName] = useState('High Value Payment Approval');
  const [ruleDesc, setRuleDesc] = useState('10.000 TL üzerindeki ödemeler yönetici onayına düşer');
  const [ruleEventType, setRuleEventType] = useState('PAYMENT_CREATED');
  const [ruleConditions, setRuleConditions] = useState('[{"field":"amount","operator":"GT","value":10000}]');
  const [ruleActionConfig, setRuleActionConfig] = useState('{"assignedRole":"ROLE_ADMIN","taskTitle":"Yüksek Tutarlı Ödeme Onayı"}');
  const [rulePriority, setRulePriority] = useState(1);

  // Event simülatörü formu
  const [eventId, setEventId] = useState(() => `evt-${Date.now()}`);
  const [aggregateType, setAggregateType] = useState('PAYMENT');
  const [aggregateId, setAggregateId] = useState('PAY-1001');
  const [eventType, setEventType] = useState('PAYMENT_CREATED');
  const [eventPayload, setEventPayload] = useState('{"amount": 25000, "currency": "TRY"}');

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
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
      showToast('error', err.response?.data?.message || 'Veriler yüklenirken hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchAllData();
    }
  }, [token]);

  const handleLogout = () => {
    localStorage.removeItem('flowforge_token');
    localStorage.removeItem('flowforge_user');
    setToken(null);
  };

  const handleDecision = async (taskCode: string, approve: boolean) => {
    const reason = window.prompt(
        approve ? 'Onay gerekçesini girin:' : 'Red gerekçesini girin:',
        approve ? 'Uygun görüldü, onaylandı.' : 'Risk kriterleri nedeniyle reddedildi.'
    );
    if (!reason) return;

    try {
      const endpoint = approve ? `/approvals/${taskCode}/approve` : `/approvals/${taskCode}/reject`;
      await apiClient.post(endpoint, { reason });
      showToast('success', `${taskCode} görevi ${approve ? 'ONAYLANDI' : 'REDDEDİLDİ'}.`);
      fetchAllData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'İşlem sırasında hata oluştu.');
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/rules', {
        name: ruleName,
        description: ruleDesc,
        eventType: ruleEventType,
        conditionsJson: ruleConditions,
        actionType: 'REQUIRE_APPROVAL',
        actionConfigJson: ruleActionConfig,
        priority: Number(rulePriority),
      });
      showToast('success', 'Yeni kural başarıyla oluşturuldu ve önbellek güncellendi.');
      fetchAllData();
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Kural oluşturulamadı (ADMIN yetkisi gerekebilir).');
    }
  };

  const handleSendEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/events', {
        eventId,
        aggregateType,
        aggregateId,
        eventType,
        payload: eventPayload,
      });
      showToast('success', `Olay (${eventId}) Transactional Outbox'a kaydedildi. Kafka üzerinden işleniyor...`);
      setEventId(`evt-${Date.now()}`);
      setTimeout(() => fetchAllData(), 1500);
    } catch (err: any) {
      showToast('error', err.response?.data?.message || 'Olay gönderilemedi.');
    }
  };

  if (!token) {
    return (
        <AuthScreen
            onLoginSuccess={(newToken, loggedUser) => {
              setToken(newToken);
              setUsername(loggedUser);
            }}
        />
    );
  }

  const pendingCount = tasks.filter((t) => t.status === 'PENDING').length;

  return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        {/* Üst Bar */}
        <header className="bg-slate-900/90 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between sticky top-0 z-10 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-white tracking-tight">FlowForge</span>
              <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Engine Online
            </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button
                onClick={fetchAllData}
                disabled={loading}
                className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Yenile
            </button>
            <span className="text-xs text-slate-400">
            Kullanıcı: <strong className="text-slate-200">{username}</strong>
          </span>
            <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 px-2.5 py-1.5 rounded-lg hover:bg-rose-500/10 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Çıkış
            </button>
          </div>
        </header>

        {/* Bildirim Toast */}
        {toast && (
            <div
                className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-medium shadow-xl ${
                    toast.type === 'success'
                        ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                }`}
            >
              {toast.message}
            </div>
        )}

        {/* Özet Kartlar */}
        <div className="max-w-7xl w-full mx-auto px-6 pt-6 grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">Bekleyen Onaylar</div>
            <div className="text-2xl font-bold text-amber-400">{pendingCount}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">Toplam İş Akışı</div>
            <div className="text-2xl font-bold text-indigo-400">{workflows.length}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">Aktif Kurallar</div>
            <div className="text-2xl font-bold text-emerald-400">{rules.filter((r) => r.active).length}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400 mb-1">Denetim Kayıtları</div>
            <div className="text-2xl font-bold text-slate-200">{auditLogs.length}</div>
          </div>
        </div>

        {/* Sekme Menüsü */}
        <div className="max-w-7xl w-full mx-auto px-6 mt-6">
          <nav className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
            {[
              { id: 'approvals', label: `Onay Görevleri (${pendingCount})`, icon: Clock },
              { id: 'workflows', label: 'İş Akışları (Workflows)', icon: GitBranch },
              { id: 'rules', label: 'Kural Motoru (Rules)', icon: Sliders },
              { id: 'simulator', label: 'Event Simülatörü', icon: Send },
              { id: 'audit', label: 'Audit Logs', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                  <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as Tab)}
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

        {/* İçerik Alanı */}
        <main className="max-w-7xl w-full mx-auto px-6 py-6 flex-1">
          {/* 1. ONAY GÖREVLERİ */}
          {activeTab === 'approvals' && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-white">Human-in-the-Loop Onay Kuyruğu</h2>
                {tasks.length === 0 ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
                      Henüz onay görevi bulunmuyor. "Event Simülatörü" sekmesinden kural tetikleyen bir olay gönderebilirsiniz.
                    </div>
                ) : (
                    <div className="grid gap-4">
                      {tasks.map((task) => (
                          <div
                              key={task.id}
                              className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                          {task.taskCode}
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
                          {task.status}
                        </span>
                                <span className="text-xs text-slate-500">Rol: {task.assignedRole}</span>
                              </div>
                              <h3 className="text-sm font-semibold text-white">{task.title}</h3>
                              <p className="text-xs text-slate-400">{task.description}</p>
                              {task.decisionReason && (
                                  <p className="text-xs text-slate-300 pt-1">
                                    <strong>Karar Notu ({task.decisionBy}):</strong> {task.decisionReason}
                                  </p>
                              )}
                            </div>

                            {task.status === 'PENDING' && (
                                <div className="flex items-center gap-2.5 shrink-0">
                                  <button
                                      onClick={() => handleDecision(task.taskCode, true)}
                                      className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    Onayla
                                  </button>
                                  <button
                                      onClick={() => handleDecision(task.taskCode, false)}
                                      className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition cursor-pointer"
                                  >
                                    <XCircle className="w-4 h-4" />
                                    Reddet
                                  </button>
                                </div>
                            )}
                          </div>
                      ))}
                    </div>
                )}
              </div>
          )}

          {/* 2. WORKFLOW INSTANCES */}
          {activeTab === 'workflows' && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Workflow Kodu</th>
                    <th className="py-3 px-4">Event ID</th>
                    <th className="py-3 px-4">Durum (State)</th>
                    <th className="py-3 px-4">Payload Bağlamı</th>
                    <th className="py-3 px-4">Başlangıç</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                  {workflows.map((wf) => (
                      <tr key={wf.id} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono text-indigo-300">{wf.workflowCode}</td>
                        <td className="py-3 px-4 font-mono text-slate-300">{wf.eventId}</td>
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
                        {wf.currentState}
                      </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-400 max-w-xs truncate">{wf.contextJson}</td>
                        <td className="py-3 px-4 text-slate-400">{new Date(wf.startedAt).toLocaleString('tr-TR')}</td>
                      </tr>
                  ))}
                  </tbody>
                </table>
              </div>
          )}

          {/* 3. KURAL MOTORU */}
          {activeTab === 'rules' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form
                    onSubmit={handleCreateRule}
                    className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3.5 h-fit"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Plus className="w-4 h-4 text-indigo-400" />
                    Yeni Kural Tanımla
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Kural Adı</label>
                    <input
                        value={ruleName}
                        onChange={(e) => setRuleName(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Açıklama</label>
                    <input
                        value={ruleDesc}
                        onChange={(e) => setRuleDesc(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Event Type</label>
                      <input
                          value={ruleEventType}
                          onChange={(e) => setRuleEventType(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Öncelik</label>
                      <input
                          type="number"
                          value={rulePriority}
                          onChange={(e) => setRulePriority(Number(e.target.value))}
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Koşullar (JSON)</label>
                    <textarea
                        rows={2}
                        value={ruleConditions}
                        onChange={(e) => setRuleConditions(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-emerald-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Aksiyon Konfigürasyonu (JSON)</label>
                    <textarea
                        rows={2}
                        value={ruleActionConfig}
                        onChange={(e) => setRuleActionConfig(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-indigo-300 font-mono"
                    />
                  </div>
                  <button
                      type="submit"
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium py-2.5 rounded-lg transition cursor-pointer"
                  >
                    Kuralı Kaydet
                  </button>
                </form>

                <div className="lg:col-span-2 space-y-3">
                  {rules.map((r) => (
                      <div key={r.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm text-white">{r.name}</span>
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                      {r.eventType}
                    </span>
                        </div>
                        <p className="text-xs text-slate-400">{r.description}</p>
                        <div className="bg-slate-950 rounded-lg p-2.5 font-mono text-[11px] text-emerald-300 overflow-x-auto">
                          {r.conditionsJson}
                        </div>
                      </div>
                  ))}
                </div>
              </div>
          )}

          {/* 4. EVENT SİMÜLATÖRÜ */}
          {activeTab === 'simulator' && (
              <div className="max-w-xl bg-slate-900 border border-slate-800 rounded-xl p-6">
                <div className="flex items-center gap-2 text-sm font-semibold text-white mb-4">
                  <Activity className="w-4 h-4 text-indigo-400" />
                  Transactional Outbox Olay Tetikleyici
                </div>
                <form onSubmit={handleSendEvent} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Event ID (Idempotency Key)</label>
                      <input
                          value={eventId}
                          onChange={(e) => setEventId(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Event Type</label>
                      <input
                          value={eventType}
                          onChange={(e) => setEventType(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Aggregate Type</label>
                      <input
                          value={aggregateType}
                          onChange={(e) => setAggregateType(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Aggregate ID</label>
                      <input
                          value={aggregateId}
                          onChange={(e) => setAggregateId(e.target.value)}
                          required
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Event Payload (JSON String)</label>
                    <textarea
                        rows={3}
                        value={eventPayload}
                        onChange={(e) => setEventPayload(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-amber-300 font-mono"
                    />
                  </div>
                  <button
                      type="submit"
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium py-2.5 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    Olayı Outbox & Kafka Hattına Gönder
                  </button>
                </form>
              </div>
          )}

          {/* 5. AUDIT LOGS */}
          {activeTab === 'audit' && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Zaman</th>
                    <th className="py-3 px-4">Entity</th>
                    <th className="py-3 px-4">Aksiyon</th>
                    <th className="py-3 px-4">Aktör</th>
                    <th className="py-3 px-4">Açıklama</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                  {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('tr-TR')}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-300">
                          {log.entityType} ({log.entityId})
                        </td>
                        <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 font-mono">
                        {log.action}
                      </span>
                        </td>
                        <td className="py-3 px-4 text-slate-200 font-medium">{log.actor}</td>
                        <td className="py-3 px-4 text-slate-400">{log.reason}</td>
                      </tr>
                  ))}
                  </tbody>
                </table>
              </div>
          )}
        </main>
      </div>
  );
}

export default App;