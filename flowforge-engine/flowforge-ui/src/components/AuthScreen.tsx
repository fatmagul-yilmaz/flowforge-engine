import React, { useState } from 'react';
import { ShieldCheck, Lock, User, Mail, ArrowRight, Globe, Briefcase, Info } from 'lucide-react';
import apiClient from '../api/client';
import { translations, type Lang } from '../i18n/translations';

interface AuthScreenProps {
    lang: Lang;
    onToggleLang: () => void;
    onLoginSuccess: (token: string, username: string, roles: string[]) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ lang, onToggleLang, onLoginSuccess }) => {
    const t = translations[lang];
    const [isRegister, setIsRegister] = useState(false);
    const [username, setUsername] = useState('fatmagul');
    const [email, setEmail] = useState('fatmagul@flowforge.io');
    const [password, setPassword] = useState('Password123!');
    const [requestedRole, setRequestedRole] = useState('ROLE_USER');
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
                const res = await apiClient.post('/auth/register', {
                    username,
                    email,
                    password,
                    requestedRole,
                });
                setInfo(res.data?.message || t.registerSuccess);
                setIsRegister(false);
            } else {
                const res = await apiClient.post('/auth/login', { username, password });
                const token = res.data.token;
                const roles: string[] = res.data.roles || ['ROLE_USER'];
                localStorage.setItem('flowforge_token', token);
                localStorage.setItem('flowforge_user', username);
                localStorage.setItem('flowforge_roles', JSON.stringify(roles));
                onLoginSuccess(token, username, roles);
            }
        } catch (err: any) {
            const fieldErrors = err.response?.data?.fieldErrors;
            if (fieldErrors && typeof fieldErrors === 'object') {
                const firstMsg = Object.values(fieldErrors)[0] as string;
                setError(firstMsg);
            } else {
                setError(err.response?.data?.message || t.authError);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative">
            <button
                type="button"
                onClick={onToggleLang}
                className="absolute top-5 right-5 flex items-center gap-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs px-3 py-1.5 rounded-lg transition cursor-pointer"
            >
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                {lang === 'tr' ? 'Türkçe (TR)' : 'English (EN)'}
            </button>

            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-11 h-11 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                        <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-white tracking-tight">{t.appName}</h1>
                        <p className="text-xs text-slate-400">{t.appSubtitle}</p>
                    </div>
                </div>

                <h2 className="text-lg font-semibold text-slate-100 mb-1">
                    {isRegister ? t.registerTitle : t.loginTitle}
                </h2>
                <p className="text-sm text-slate-400 mb-6">
                    {isRegister ? t.registerSubtitle : t.loginSubtitle}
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
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.username}</label>
                        <div className="relative">
                            <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                            <input
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                    </div>

                    {isRegister && (
                        <>
                            <div>
                                <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.email}</label>
                                <div className="relative">
                                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                                    <input
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                                    {lang === 'tr' ? 'Departman / Pozisyon Seçimi' : 'Department / Role Selection'}
                                </label>
                                <div className="relative">
                                    <Briefcase className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                                    <select
                                        value={requestedRole}
                                        onChange={(e) => setRequestedRole(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                                    >
                                        <option value="ROLE_USER">
                                            {lang === 'tr' ? 'Çalışan (Standart Kullanıcı)' : 'Employee (Standard User)'}
                                        </option>
                                        <option value="ROLE_HR">
                                            {lang === 'tr' ? 'İnsan Kaynakları (İK Uzmanı - Müdür Onaylı)' : 'Human Resources (HR - Requires Manager Approval)'}
                                        </option>
                                        <option value="ROLE_ACCOUNTANT">
                                            {lang === 'tr' ? 'Muhasebe (Finans Uzmanı - Müdür Onaylı)' : 'Accounting (Requires Manager Approval)'}
                                        </option>
                                    </select>
                                </div>
                                {requestedRole !== 'ROLE_USER' && (
                                    <p className="mt-1.5 text-[11px] text-amber-300/90 flex items-start gap-1.5">
                                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                                        {lang === 'tr'
                                            ? 'Güvenlik gereği hesabınız önce Çalışan olarak açılır; seçtiğiniz departman yetkisi Müdür onayından sonra aktifleşir.'
                                            : 'For security, your account starts as Employee; department permissions activate after Manager approval.'}
                                    </p>
                                )}
                            </div>
                        </>
                    )}

                    <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">{t.password}</label>
                        <div className="relative">
                            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>
                        {isRegister && (
                            <p className="mt-1.5 text-[11px] text-slate-400">
                                {lang === 'tr'
                                    ? 'Şifre kuralı: En az 8 karakter, en az 1 büyük harf, 1 küçük harf ve 1 rakam içermelidir (Örn: Ceren123).'
                                    : 'Password rule: Min 8 chars, at least 1 uppercase, 1 lowercase, and 1 number (e.g., Ceren123).'}
                            </p>
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                        {loading ? t.processing : isRegister ? t.registerBtn : t.loginBtn}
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
                            if (!isRegister) {
                                setUsername('');
                                setEmail('');
                                setPassword('');
                                setRequestedRole('ROLE_USER');
                            }
                        }}
                        className="text-xs text-indigo-400 hover:text-indigo-300 transition cursor-pointer"
                    >
                        {isRegister ? t.hasAccount : t.noAccount}
                    </button>
                </div>
            </div>
        </div>
    );
};