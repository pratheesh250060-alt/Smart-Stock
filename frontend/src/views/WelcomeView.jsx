import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_LANGUAGES } from '../i18n';
import {
  Boxes, ShieldCheck, QrCode, Sparkles, ArrowRight,
  Store, CheckCircle2, AlertCircle, ShoppingBag, Pill, Shirt,
  Laptop, Heart, Wrench, Building, Languages
} from 'lucide-react';

export default function WelcomeView({ onLoginSuccess }) {
  const { login, register, t, language, setLanguage } = useAuth();
  const [authMode, setAuthMode] = useState('LANDING'); // 'LANDING', 'SIGN_IN', 'REGISTER'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Sign In Form State
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');

  // Register Form State (Step 2)
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  const handleSignIn = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(signInEmail, signInPassword);
      onLoginSuccess && onLoginSuccess();
    } catch (err) {
      setError(err.message || 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (regPassword !== regConfirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    try {
      await register({
        fullName: regFullName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        confirmPassword: regConfirmPassword
      });
      onLoginSuccess && onLoginSuccess();
    } catch (err) {
      setError(err.message || 'Failed to register account');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      await login('demo@smartstock.ai', 'password123');
      onLoginSuccess && onLoginSuccess();
    } catch (err) {
      setError(err.message || 'Failed to start demo');
    } finally {
      setLoading(false);
    }
  };

  const retailTypes = [
    { name: 'Grocery Stores', icon: ShoppingBag, color: 'text-emerald-600 bg-emerald-50' },
    { name: 'Pharmacies', icon: Pill, color: 'text-blue-600 bg-blue-50' },
    { name: 'Clothing Stores', icon: Shirt, color: 'text-purple-600 bg-purple-50' },
    { name: 'Electronics', icon: Laptop, color: 'text-cyan-600 bg-cyan-50' },
    { name: 'Cosmetics', icon: Heart, color: 'text-pink-600 bg-pink-50' },
    { name: 'Hardware', icon: Wrench, color: 'text-amber-600 bg-amber-50' },
    { name: 'Department Stores', icon: Building, color: 'text-indigo-600 bg-indigo-50' }
  ];

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-between selection:bg-emerald-500 selection:text-white">
      
      {/* Top Navbar */}
      <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-8 py-4 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center font-black text-xl shadow-lg shadow-emerald-500/20">
            S
          </div>
          <div>
            <span className="font-extrabold text-xl tracking-tight text-white flex items-center gap-1.5">
              SmartStock <span className="text-emerald-400 font-black text-xs px-2 py-0.5 bg-emerald-950/60 border border-emerald-500/30 rounded-full">AI</span>
            </span>
            <p className="text-[11px] text-slate-400 font-medium tracking-wide">{t('auth.tagline')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <label className="flex items-center gap-1.5 px-2.5 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-slate-300">
            <Languages className="w-4 h-4 text-emerald-400" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent text-slate-200 text-xs font-semibold focus:outline-none"
              aria-label={t('common.language')}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="bg-slate-900 text-white">
                  {lang.native}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => { setAuthMode('SIGN_IN'); setError(null); }}
            className="px-4 py-2 text-sm font-semibold text-slate-300 hover:text-white transition"
          >
            {t('auth.signIn')}
          </button>
          <button
            onClick={() => { setAuthMode('REGISTER'); setError(null); }}
            className="hidden sm:block px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm rounded-xl transition shadow-lg shadow-emerald-600/30"
          >
            {t('auth.createAccount')}
          </button>
        </div>
      </nav>

      {/* Main Body */}
      <div className="max-w-6xl mx-auto px-6 py-12 flex-1 flex flex-col justify-center">
        
        {/* LANDING OVERVIEW */}
        {authMode === 'LANDING' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Next-Gen Retail Inventory Platform
              </div>

              <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight leading-tight">
                Smart Inventory.<br />
                <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                  Better Control.
                </span>
              </h1>

              <p className="text-slate-300 text-base md:text-lg max-w-xl font-normal leading-relaxed">
                SmartStock AI guides you seamlessly from shop setup to QR scanning, batch expiry tracking, and physical shelf mapping. Tailored for groceries, pharmacies, clothing, electronics, and general retail.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => { setAuthMode('REGISTER'); setError(null); }}
                  className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl transition flex items-center gap-2 shadow-xl shadow-emerald-600/30 active:scale-95"
                >
                  <span>Get Started Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={handleQuickDemo}
                  disabled={loading}
                  className="px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-sm rounded-xl border border-emerald-500/30 transition flex items-center gap-2 active:scale-95"
                >
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>Launch Live Demo Store</span>
                </button>
              </div>

              {/* Supported shop types pill list */}
              <div className="pt-6 border-t border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Designed for Multiple Retail Formats
                </p>
                <div className="flex flex-wrap gap-2">
                  {retailTypes.map(t => (
                    <span key={t.name} className="px-3 py-1.5 bg-slate-800/80 border border-slate-700/80 rounded-lg text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <t.icon className="w-3.5 h-3.5 text-emerald-400" />
                      {t.name}
                    </span>
                  ))}
                </div>
              </div>

            </div>

            {/* Feature Highlights Graphic Card */}
            <div className="lg:col-span-5 bg-gradient-to-b from-slate-800/90 to-slate-900/90 border border-slate-700 p-8 rounded-3xl shadow-2xl space-y-6">
              
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-600/20 text-emerald-400 rounded-2xl border border-emerald-500/20">
                  <Boxes className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Full Inventory Journey</h3>
                  <p className="text-xs text-slate-400">Step 1 to 15 completely integrated</p>
                </div>
              </div>

              <div className="space-y-3.5 text-sm">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block font-medium">Physical Shop Structure</strong>
                    <span className="text-slate-400 text-xs">Section, Rack & Shelf mapping with AI camera assistance</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block font-medium">3-Tier QR & Barcode System</strong>
                    <span className="text-slate-400 text-xs">Product QR, Location QR, and Batch Trace QR generation</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block font-medium">Dynamic Batch & Expiry Rules</strong>
                    <span className="text-slate-400 text-xs">Auto-prevent expired sales; real-time low stock warnings</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block font-medium">Traceable Historical Pricing</strong>
                    <span className="text-slate-400 text-xs">Separate purchase vs selling prices with permanent audit logs</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-white block font-medium">Role-Based Staff Access</strong>
                    <span className="text-slate-400 text-xs">Owner and Staff isolation with backend permission guards</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-700/60">
                <button
                  onClick={handleQuickDemo}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs transition uppercase tracking-wider shadow-lg"
                >
                  Explore Demo As Store Owner
                </button>
              </div>

            </div>

          </div>
        )}

        {/* SIGN IN FORM (Step 1) */}
        {authMode === 'SIGN_IN' && (
          <div className="max-w-md mx-auto w-full bg-slate-800/90 border border-slate-700 p-8 rounded-3xl shadow-2xl">
            <h2 className="text-2xl font-bold text-white">{t('auth.signInTitle')}</h2>
            <p className="text-xs text-slate-400 mt-1 mb-6">{t('auth.welcome')}</p>

            {error && (
              <div className="p-3 mb-4 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">{t('auth.emailOrStaffId')}</label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="name@store.com or STF-1001"
                  value={signInEmail}
                  onChange={(e) => setSignInEmail(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">{t('auth.password')}</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={signInPassword}
                  onChange={(e) => setSignInPassword(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-emerald-600/30"
              >
                {loading ? t('auth.signingIn') : t('auth.signIn')}
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-slate-700 flex flex-col gap-2 text-center text-xs text-slate-400">
              <div>
                {t('auth.noAccount')}{' '}
                <button
                  onClick={() => { setAuthMode('REGISTER'); setError(null); }}
                  className="text-emerald-400 font-bold hover:underline"
                >
                  {t('auth.createAccount')}
                </button>
              </div>
              <div>
                <button
                  onClick={handleQuickDemo}
                  className="text-slate-400 hover:text-emerald-300 font-medium"
                >
                  {t('auth.demo')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* REGISTER FORM (Step 2) */}
        {authMode === 'REGISTER' && (
          <div className="max-w-md mx-auto w-full bg-slate-800/90 border border-slate-700 p-8 rounded-3xl shadow-2xl">
            <h2 className="text-2xl font-bold text-white">{t('auth.registerTitle')}</h2>
            <p className="text-xs text-slate-400 mt-1 mb-6">{t('auth.welcome')}</p>

            {error && (
              <div className="p-3 mb-4 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">{t('auth.fullName')} *</label>
                <input
                  type="text"
                  required
                  placeholder="Harish V"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">{t('auth.email')} *</label>
                <input
                  type="email"
                  required
                  placeholder="owner@mystore.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">{t('auth.phoneOptional')}</label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">{t('auth.password')} *</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">{t('auth.confirmPassword')} *</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 mt-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-emerald-600/30"
              >
                {loading ? t('auth.registering') : t('auth.getStarted')}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-700 text-center text-xs text-slate-400">
              {t('auth.haveAccount')}{' '}
              <button
                onClick={() => { setAuthMode('SIGN_IN'); setError(null); }}
                className="text-emerald-400 font-bold hover:underline"
              >
                {t('auth.signIn')}
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-4 px-8 text-center text-xs text-slate-500">
        SmartStock AI — Intelligent Multi-Shop Inventory Management Platform
      </footer>

    </div>
  );
}
