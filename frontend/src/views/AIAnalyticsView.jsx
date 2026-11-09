import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Brain, Sparkles, AlertTriangle, TrendingUp, Package, CalendarClock,
  Loader2, Send, RefreshCw, FileText, ArrowRight, CheckCircle2,
  Store, Layers, DollarSign, ShieldAlert
} from 'lucide-react';

const METRIC_KEYS = [
  { key: 'activeProducts', labelKey: 'ai.totalProducts', icon: Package, tone: 'text-slate-900' },
  { key: 'totalStock', labelKey: 'common.stock', icon: Layers, tone: 'text-slate-900' },
  { key: 'lowStockCount', labelKey: 'ai.lowStock', icon: AlertTriangle, tone: 'text-amber-600' },
  { key: 'expiredCount', labelKey: 'ai.expired', icon: ShieldAlert, tone: 'text-rose-600' },
  { key: 'nearExpiryCount', labelKey: 'ai.nearExpiry', icon: CalendarClock, tone: 'text-orange-600' },
  { key: 'inventoryRetailValue', labelKey: 'ai.inventoryValue', icon: DollarSign, tone: 'text-emerald-700', currency: true }
];

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function TextBlock({ text }) {
  if (!text) return null;
  return <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{text}</div>;
}

export default function AIAnalyticsView() {
  const { t, language, currentShop, allShops } = useAuth();
  const [status, setStatus] = useState(null);
  const [overview, setOverview] = useState(null);
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState(null);
  const [askError, setAskError] = useState(null);
  const [period, setPeriod] = useState('weekly');
  const [report, setReport] = useState(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const loadData = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [statusRes, overviewRes] = await Promise.all([
        apiRequest('/ai/status'),
        apiRequest('/ai/overview')
      ]);
      setStatus(statusRes);
      setOverview(overviewRes);
      await generateInsights();
    } catch (err) {
      setError(err.message || 'Failed to load AI analytics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const generateInsights = async () => {
    try {
      const res = await apiRequest('/ai/insights', 'POST', { language });
      setInsights(res);
    } catch (err) {
      setInsights((prev) => ({
        ...(prev || {}),
        aiEnabled: false,
        aiError: err.message || 'AI insights are temporarily unavailable.'
      }));
    }
  };

  useEffect(() => {
    loadData();
    // Reload when the active shop or interface language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentShop?.id, language]);

  const askAi = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await apiRequest('/ai/ask', 'POST', { question: trimmed, language });
      setAnswer(res);
    } catch (err) {
      setAskError(err.message || 'Failed to get an answer');
    } finally {
      setAsking(false);
    }
  };

  const generateReport = async () => {
    setGeneratingReport(true);
    setError(null);
    try {
      const res = await apiRequest('/ai/report', 'POST', { period, language });
      setReport(res);
    } catch (err) {
      setError(err.message || 'Failed to generate report');
    } finally {
      setGeneratingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <div className="py-24 text-center text-slate-400 text-xs flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
          {t('ai.loading')}
        </div>
      </div>
    );
  }

  const aggregate = overview?.aggregate;
  const totals = aggregate?.totals || {};
  const comparison = aggregate?.storeComparison || [];
  const aiConfigured = status?.configured;

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-violet-100 text-violet-700 rounded-xl">
              <Brain className="w-5 h-5" />
            </span>
            {t('ai.title')}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{t('ai.subtitle')}</p>
        </div>
        <button
          onClick={loadData}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold shadow-xs hover:bg-slate-50 transition disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? t('common.processing') : t('common.refresh')}
        </button>
      </div>

      {!aiConfigured && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{t('ai.notConfigured')}</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Data scope + verified metrics */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Store className="w-4 h-4 text-slate-500" />
            {t('ai.dataScope')}: {aggregate?.storeCount || 0} {t('common.active')}
          </div>
          <div className="text-[11px] text-slate-400">
            {t('ai.period')}: {overview?.scope?.dateRange?.start || '—'} → {overview?.scope?.dateRange?.end || '—'}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {METRIC_KEYS.map(({ key, labelKey, icon: Icon, tone, currency }) => (
            <div key={key} className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Icon className="w-3.5 h-3.5" />
                {t(labelKey)}
              </div>
              <div className={`text-lg font-black mt-1.5 ${tone}`}>
                {currency ? formatMoney(totals[key]) : (totals[key] ?? 0)}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">{t('ai.revenue')}</div>
            <div className="text-lg font-black text-emerald-800 mt-1">{formatMoney(totals.revenue)}</div>
          </div>
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('ai.grossProfit')}</div>
            <div className="text-lg font-black text-slate-800 mt-1">
              {totals.grossProfit === null || totals.grossProfit === undefined ? '—' : formatMoney(totals.grossProfit)}
            </div>
          </div>
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('ai.transactions')}</div>
            <div className="text-lg font-black text-slate-800 mt-1">{totals.transaction_count ?? 0}</div>
          </div>
        </div>
      </div>

      {/* Store comparison */}
      {comparison.length > 1 && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{t('ai.storeComparison')}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-5 font-bold">Store</th>
                  <th className="py-2.5 px-4 font-bold text-right">{t('ai.totalProducts')}</th>
                  <th className="py-2.5 px-4 font-bold text-right">{t('common.stock')}</th>
                  <th className="py-2.5 px-4 font-bold text-right">{t('ai.lowStock')}</th>
                  <th className="py-2.5 px-4 font-bold text-right">{t('ai.expired')}</th>
                  <th className="py-2.5 px-5 font-bold text-right">{t('ai.revenue')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparison.map((shop) => (
                  <tr key={shop.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-5 font-semibold text-slate-800">
                      {shop.name}
                      <span className="ml-2 text-[10px] text-slate-400">{shop.type}</span>
                    </td>
                    <td className="py-2.5 px-4 text-right">{shop.activeProducts}</td>
                    <td className="py-2.5 px-4 text-right">{shop.totalStock}</td>
                    <td className="py-2.5 px-4 text-right text-amber-700 font-semibold">{shop.lowStockCount}</td>
                    <td className="py-2.5 px-4 text-right text-rose-600 font-semibold">{shop.expiredCount}</td>
                    <td className="py-2.5 px-5 text-right font-semibold text-emerald-700">{formatMoney(shop.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Insights */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{t('ai.recommendations')}</h3>
          </div>
          {insights?.aiEnabled === false && (
            <span className="text-[10px] font-semibold text-amber-600">{insights?.aiError || t('ai.error')}</span>
          )}
        </div>

        {insights?.summary && (
          <div className="p-4 bg-violet-50/60 border border-violet-100 rounded-2xl">
            <div className="text-[10px] font-bold uppercase tracking-wider text-violet-700 mb-1">{t('ai.summary')}</div>
            <TextBlock text={insights.summary} />
          </div>
        )}

        {(insights?.recommendations || []).length > 0 ? (
          <div className="space-y-2">
            {insights.recommendations.map((item, idx) => (
              <div key={idx} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-xs font-bold text-slate-900">{item.issue}</h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase flex-shrink-0 ${
                    /high/i.test(item.urgency || '') ? 'bg-rose-100 text-rose-700'
                      : /medium/i.test(item.urgency || '') ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-200 text-slate-600'
                  }`}>
                    {item.urgency || t('ai.low')}
                  </span>
                </div>
                {item.evidence && (
                  <p className="text-[11px] text-slate-500 mt-1"><span className="font-semibold">{t('ai.evidence')}:</span> {item.evidence}</p>
                )}
                {item.whyItMatters && (
                  <p className="text-[11px] text-slate-500 mt-1"><span className="font-semibold">{t('ai.why')}:</span> {item.whyItMatters}</p>
                )}
                {item.action && (
                  <p className="text-[11px] text-emerald-700 mt-1 flex items-start gap-1">
                    <ArrowRight className="w-3 h-3 mt-0.5 flex-shrink-0" />
                    <span><span className="font-semibold">{t('ai.action')}:</span> {item.action}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">{t('ai.noRecommendations')}</p>
        )}

        {(insights?.risks?.length > 0 || insights?.opportunities?.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-rose-50/60 border border-rose-100 rounded-2xl">
              <div className="text-[10px] font-bold uppercase tracking-wider text-rose-700 mb-2 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> {t('ai.risks')}
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-600 list-disc pl-4">
                {(insights?.risks || []).map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
            <div className="p-4 bg-emerald-50/60 border border-emerald-100 rounded-2xl">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-2 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" /> {t('ai.opportunities')}
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-600 list-disc pl-4">
                {(insights?.opportunities || []).map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Ask AI */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-violet-600" />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{t('ai.ask')}</h3>
        </div>
        <form onSubmit={askAi} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('ai.askPlaceholder')}
            className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-violet-500 font-medium"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="px-5 py-2.5 bg-violet-600 text-white rounded-xl text-xs font-bold hover:bg-violet-700 shadow-md shadow-violet-600/20 transition active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {asking ? t('ai.analyzing') : t('ai.askButton')}
          </button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {['ai.ex1', 'ai.ex2', 'ai.ex3', 'ai.ex4', 'ai.ex5'].map((key) => (
            <button
              key={key}
              onClick={() => setQuestion(t(key))}
              className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-[10px] text-slate-600 font-medium transition"
            >
              {t(key)}
            </button>
          ))}
        </div>

        {askError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">{askError}</div>
        )}

        {answer?.answer && (
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('ai.answer')}</div>
              {answer.aiEnabled === false && (
                <span className="text-[10px] text-amber-600">{answer.aiError}</span>
              )}
            </div>
            <TextBlock text={answer.answer} />
          </div>
        )}
      </div>

      {/* Period report */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-cyan-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{t('ai.report')}</h3>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
            >
              <option value="daily">{t('ai.daily')}</option>
              <option value="weekly">{t('ai.weekly')}</option>
              <option value="monthly">{t('ai.monthly')}</option>
            </select>
            <button
              onClick={generateReport}
              disabled={generatingReport}
              className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition disabled:opacity-60 flex items-center gap-2"
            >
              {generatingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              {generatingReport ? t('common.processing') : t('ai.generateReport')}
            </button>
          </div>
        </div>

        {report && (
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
              <span>{t('ai.period')}: {report.range?.start} → {report.range?.end}</span>
              <span>{t('ai.generatedAt')}: {new Date(report.generatedAt).toLocaleString()}</span>
              {report.aiEnabled === false && <span className="text-amber-600">{report.aiError}</span>}
            </div>
            {report.narrative ? (
              <TextBlock text={report.narrative} />
            ) : (
              <div className="text-xs text-slate-500">
                <p className="font-semibold text-slate-700 mb-1">{t('ai.summary')}</p>
                <p>
                  {report.aggregate?.storeCount || 0} stores · {report.aggregate?.totals?.activeProducts || 0} {t('ai.totalProducts')} ·{' '}
                  {report.aggregate?.totals?.lowStockCount || 0} {t('ai.lowStock')} · {report.aggregate?.totals?.expiredCount || 0} {t('ai.expired')}
                </p>
              </div>
            )}
          </div>
        )}

        {report && (
          <div className="flex items-center gap-1.5 text-[10px] text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {t('ai.dataScope')}: {report.scope?.stores?.map((s) => s.name).join(', ')}
          </div>
        )}
      </div>

    </div>
  );
}
