import React, { useState } from 'react';
import { ShieldCheck, Lock, User, Mail, ArrowRight } from 'lucide-react';
import apiClient from '../api/client';
import type { AuthResponse } from '../types';

interface AuthScreenProps {
    onLoginSuccess: (token: string, username: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLoginSuccess }) => {
    const [isRegister, setIsRegister] = useState(false);
    const [username, setUsername] = useState('admin');
    const [email, setEmail] = useState('admin@flowforge.io');
    const [password, setPassword] = useState('Password123!');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setInfo(null);

        try {
            if (isRegister) {
                await apiClient.post('/auth/register', { username, email, password });
                setInfo('Kayıt başarılı! Şimdi giriş yapabilirsiniz.');
                setIsRegister(false);
            } else {
                const res = await apiClient.post<AuthResponse>('/auth/login', { username, password });
                const token = res.data.token;
                localStorage.setItem('flowforge_token', token);
                localStorage.setItem('flowforge_user', username);
                onLoginSuccess(token, username);
            }
        } catch (err: any) {
            const msg =
                err.response?.data?.message ||
                (typeof err.response?.data === 'string' ? err.response.data : null) ||
                'Kimlik doğrulama başarısız. Bilgileri ve sunucu bağlantısını kontrol edin.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-11 h-11 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                        <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-white tracking-tight">FlowForge Engine</h1>
                        <p className="text-xs text-slate-400">Event-Driven Orchestration & Governance</p>
                    </div>
                </div>

                <h2 className="text-lg font-semibold text-slate-100 mb-1">
                    {isRegister ? 'Yeni Hesap Oluştur' : 'Yönetim Paneline Giriş'}
                </h2>
                <p className="text-sm text-slate-400 mb-6">
                    {isRegister
                        ? 'Sistem yöneticisi veya operatör hesabı tanımlayın.'
                        : 'Kuralları, onay görevlerini ve denetim kayıtlarını yönetin.'}
                </p>

                {error && (
                    <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                        {error}
                    </div>
                )}
                {info && (
                    <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                        {info}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Kullanıcı Adı</label>
                        <div className="relative">
                            <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                            <input
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                placeholder="admin"
                            />
                        </div>
                    </div>

                    {isRegister && (
                        <div>
                            <label className="block text-xs font-medium text-slate-300 mb-1.5">E-posta</label>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                    placeholder="admin@flowforge.io"
                                />
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">Şifre</label>
                        <div className="relative">
                            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                placeholder="••••••••"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                        {loading ? 'İşleniyor...' : isRegister ? 'Kayıt Ol' : 'Giriş Yap'}
                        <ArrowRight className="w-4 h-4" />
                    </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-800 text-center">
                    <button
                        type="button"
                        onClick={() => {
                            setIsRegister(!isRegister);
                            setError(null);
                            setInfo(null);
                        }}
                        className="text-xs text-indigo-400 hover:text-indigo-300 transition cursor-pointer"
                    >
                        {isRegister ? 'Zaten hesabınız var mı? Giriş yapın' : 'Hesabınız yok mu? Yeni kullanıcı oluşturun'}
                    </button>
                </div>
            </div>
        </div>
    );
};