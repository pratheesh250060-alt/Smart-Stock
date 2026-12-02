import { useMemo, useState } from 'react';
import {
  Store, MapPin, Phone, User, ShieldCheck, ArrowRight,
  Loader2, ScanLine, ShoppingBag, Sparkles
} from 'lucide-react';
import { api } from '../api';

export default function LoginView({ stores, config, onStart }) {
  const firstShop = stores[0] || null;
  const [shopId, setShopId] = useState(firstShop ? String(firstShop.id) : '');
  const [branchId, setBranchId] = useState(firstShop?.branches?.[0] ? String(firstShop.branches[0].id) : '');
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const selectedShop = useMemo(
    () => stores.find((shop) => String(shop.id) === String(shopId)) || null,
    [stores, shopId]
  );
  const branches = selectedShop?.branches || [];
  const mobileValid = /^[0-9]{10}$/.test(mobile.trim());

  function handleShopChange(event) {
    const value = event.target.value;
    setShopId(value);
    const shop = stores.find((item) => String(item.id) === String(value));
    setBranchId(shop?.branches?.[0] ? String(shop.branches[0].id) : '');
  }

  async function handleSendOtp() {
    setError(null);
    setNotice(null);
    if (!mobileValid) {
      setError('Enter a valid 10-digit mobile number first.');
      return;
    }
    setSendingOtp(true);
    try {
      const data = await api('/self-scan/otp/request', {
        method: 'POST',
        body: { mobile: mobile.trim() }
      });
      setOtpSent(true);
      if (data.devOtp) {
        setDevOtp(String(data.devOtp));
        setNotice('Development mode: the OTP is shown below.');
      } else {
        setNotice(`A verification code was sent to ${mobile.trim()}.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (!shopId || !branchId) {
      setError('Please choose a store and branch.');
      return;
    }
    if (!mobileValid) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (config.otpEnabled && !otp.trim()) {
      setError('Request and enter the OTP sent to your mobile.');
      return;
    }

    setBusy(true);
    try {
      const data = await api('/self-scan/sessions', {
        method: 'POST',
        body: {
          mobile: mobile.trim(),
          name: name.trim(),
          shopId: Number(shopId),
          branchId: Number(branchId),
          otp: otp.trim()
        }
      });
      onStart(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-full bg-gradient-to-b from-brand-800 via-brand-700 to-brand-900">
      <div className="safe-top mx-auto flex min-h-full max-w-md flex-col px-5 pb-8 pt-10">
        <header className="mb-8 text-center text-white">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur">
            <ScanLine className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">SmartStock Scan &amp; Go</h1>
          <p className="mt-1 text-sm text-brand-100">
            Scan products with your phone, pay at the counter, skip the queue.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl bg-white p-5 shadow-2xl shadow-brand-950/30"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <ShoppingBag className="h-4 w-4 text-brand-700" />
            Start your shopping trip
          </div>

          {stores.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-800">
              No stores are available right now. Please ask a staff member for help.
            </p>
          ) : (
            <>
              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Store className="h-3.5 w-3.5" /> Store
                </span>
                <select
                  value={shopId}
                  onChange={handleShopChange}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
                >
                  {stores.map((shop) => (
                    <option key={shop.id} value={shop.id}>{shop.name}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <MapPin className="h-3.5 w-3.5" /> Branch
                </span>
                <select
                  value={branchId}
                  onChange={(event) => setBranchId(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}{branch.code ? ` (${branch.code})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Phone className="h-3.5 w-3.5" /> Mobile number
            </span>
            <input
              value={mobile}
              onChange={(event) => setMobile(event.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
              inputMode="numeric"
              autoComplete="tel"
              placeholder="10-digit mobile"
              className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
            />
          </label>

          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <User className="h-3.5 w-3.5" /> Name <span className="font-normal normal-case text-slate-400">(optional)</span>
            </span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              placeholder="Your name"
              className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
            />
          </label>

          {config.otpEnabled && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5" /> Verification
              </div>
              <div className="flex gap-2">
                <input
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                  inputMode="numeric"
                  placeholder="6-digit OTP"
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-200"
                />
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={sendingOtp || !mobileValid}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-600 px-3 py-2.5 text-sm font-semibold text-brand-700 disabled:opacity-50"
                >
                  {sendingOtp ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  {otpSent ? 'Resend' : 'Send'}
                </button>
              </div>
              {devOtp && (
                <p className="flex items-center gap-1.5 text-xs text-brand-700">
                  <Sparkles className="h-3.5 w-3.5" /> Dev OTP: <span className="font-mono font-bold">{devOtp}</span>
                </p>
              )}
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>
          )}
          {notice && !error && (
            <p className="rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-800">{notice}</p>
          )}

          <button
            type="submit"
            disabled={busy || stores.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3.5 text-base font-semibold text-white shadow-lg shadow-brand-900/20 transition active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowRight className="h-5 w-5" />}
            Start shopping
          </button>

          <p className="text-center text-[11px] leading-relaxed text-slate-400">
            Your phone becomes a barcode scanner. No app install needed.
          </p>
        </form>
      </div>
    </div>
  );
}
