import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App';
import { ErrorBoundary } from '../src/components/common/ErrorBoundary';
import { PublicFunnelView } from '../src/components/public/PublicFunnelView';
import './demo.css';
import { installDemoApi } from './api';
import { clearDemoData, doc, getDoc, restoreDemoData } from './firebaseFirestore';
import { seedDemo } from './seed';

let showToast: (text: string) => void = () => {};
const realClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
  if (this.download) showToast('Las descargas están desactivadas en la demo.');
  else realClick.call(this);
};

function Demo() {
  const [funnelId, setFunnelId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState('');

  useEffect(() => {
    showToast = setToast;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href*="funnel="]') as HTMLAnchorElement | null;
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      setFunnelId(new URL(link.href).searchParams.get('funnel'));
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [funnelId]);

  const openForm = async () => {
    const meta = await getDoc(doc(null, 'demo', 'meta'));
    setFunnelId(String(meta.data().funnelId));
  };
  const reset = async () => {
    clearDemoData();
    await seedDemo();
    setFunnelId(null);
    setVersion((v) => v + 1);
    setToast('Demo reiniciada.');
  };

  const button = 'min-h-11 px-3 rounded-lg bg-white/15 hover:bg-white/25 font-semibold text-white';
  return (
    <>
      <div className="bg-blue-700 text-white text-sm px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex-1 min-w-52">Demo con datos ficticios. Las respuestas de IA son ejemplos fijos y nada se envía.</span>
        <button type="button" className={button} onClick={funnelId ? () => setFunnelId(null) : openForm}>
          {funnelId ? 'Volver al panel' : 'Ver como interesado'}
        </button>
        <button type="button" className={button} onClick={reset}>Reiniciar</button>
      </div>
      {funnelId ? (
        <PublicFunnelView funnelId={funnelId} onExitToApp={() => setFunnelId(null)} />
      ) : (
        <App key={version} />
      )}
      {toast && (
        <div role="status" className="fixed z-[60] bottom-24 inset-x-4 mx-auto max-w-sm rounded-xl bg-slate-900 text-white text-sm p-3 text-center border border-slate-600">
          {toast}
        </div>
      )}
    </>
  );
}

installDemoApi();
if (!restoreDemoData()) await seedDemo();
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <Demo />
  </ErrorBoundary>,
);
