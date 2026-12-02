import { useEffect, useRef, useState } from 'react';
import { Loader2, WifiOff, RefreshCw } from 'lucide-react';
import {
  api,
  loadStoredSession,
  saveStoredSession,
  clearStoredSession
} from './api';
import LoginView from './views/LoginView';
import ShopView from './views/ShopView';
import OrderView from './views/OrderView';
import HistoryView from './views/HistoryView';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState(null);
  const [config, setConfig] = useState({ otpEnabled: false, allowMockPayment: false, reservationMinutes: 20 });
  const [stores, setStores] = useState([]);
  const [sessionToken, setSessionToken] = useState(null);
  const [session, setSession] = useState(null);
  const [view, setView] = useState('login');
  const [order, setOrder] = useState(null);

  const sessionRef = useRef(null);
  useEffect(() => { sessionRef.current = session; }, [session]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const [cfg, directory] = await Promise.all([
          api('/self-scan/config'),
          api('/self-scan/stores')
        ]);
        if (cancelled) return;
        setConfig(cfg);
        setStores(directory.stores || []);

        const stored = loadStoredSession();
        if (!stored) return;

        try {
          const data = await api(`/self-scan/sessions/${stored.sessionId}`, {
            sessionToken: stored.sessionToken
          });
          if (cancelled) return;
          setSessionToken(stored.sessionToken);
          setSession(data.session);
          if (data.session.currentOrder) {
            setOrder(data.session.currentOrder);
            setView('order');
          } else {
            setView('shop');
          }
        } catch (err) {
          clearStoredSession();
        }
      } catch (err) {
        if (!cancelled) setBootError(err.message);
      } finally {
        if (!cancelled) setBooting(false);
      }
    }

    bootstrap();
    return () => { cancelled = true; };
  }, []);

  function handleStart(data) {
    saveStoredSession({ sessionToken: data.sessionToken, sessionId: data.session.id });
    setSessionToken(data.sessionToken);
    setSession(data.session);
    setOrder(null);
    setView('shop');
  }

  function handleLogout() {
    clearStoredSession();
    setSessionToken(null);
    setSession(null);
    setOrder(null);
    setView('login');
  }

  async function refreshSession() {
    const current = sessionRef.current;
    const token = sessionToken;
    if (!current || !token) return null;
    try {
      const data = await api(`/self-scan/sessions/${current.id}`, { sessionToken: token });
      setSession(data.session);
      return data.session;
    } catch (err) {
      if (err.status === 401) handleLogout();
      return null;
    }
  }

  function handleCartChange(cart) {
    setSession((prev) => (prev ? { ...prev, cart } : prev));
  }

  function handleCheckout(newOrder) {
    setOrder(newOrder);
    setView('order');
    setSession((prev) => (
      prev ? { ...prev, currentOrderId: newOrder.id, currentOrder: newOrder } : prev
    ));
  }

  function handleOrderUpdate(updated) {
    setOrder(updated);
    setSession((prev) => (prev ? { ...prev, currentOrder: updated } : prev));
    if (updated.status === 'COMPLETED') refreshSession();
  }

  async function handleBackToShop() {
    setOrder(null);
    setView('shop');
    await refreshSession();
  }

  function handleOpenOrder(activeOrder) {
    setOrder(activeOrder);
    setView('order');
  }

  if (booting) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-slate-100 px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-lg">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
        <p className="text-sm font-medium text-slate-500">Connecting to the store…</p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-slate-100 px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <WifiOff className="h-8 w-8" />
        </div>
        <h1 className="text-lg font-semibold text-slate-800">Cannot reach the store server</h1>
        <p className="max-w-sm text-sm text-slate-500">{bootError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-semibold text-white shadow"
        >
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  if (view === 'login' || !session || !sessionToken) {
    return <LoginView stores={stores} config={config} onStart={handleStart} />;
  }

  if (view === 'order' && order) {
    return (
      <OrderView
        order={order}
        sessionToken={sessionToken}
        onUpdate={handleOrderUpdate}
        onBack={handleBackToShop}
        onHistory={() => setView('history')}
        onNewSession={handleLogout}
      />
    );
  }

  if (view === 'history') {
    return (
      <HistoryView
        sessionToken={sessionToken}
        onBack={() => setView(session?.currentOrder && order ? 'order' : 'shop')}
      />
    );
  }

  return (
    <ShopView
      session={session}
      sessionToken={sessionToken}
      onCartChange={handleCartChange}
      onCheckout={handleCheckout}
      onOpenOrder={handleOpenOrder}
      onHistory={() => setView('history')}
      onLogout={handleLogout}
      onNewSession={handleLogout}
      refreshSession={refreshSession}
    />
  );
}
