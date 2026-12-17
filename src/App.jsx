import { useEffect, useRef, useState } from 'react';
import PondCanvas from './components/PondCanvas.jsx';
import AskPage from './components/AskPage.jsx';

// Tiny hash router: "#ask" shows the inbox page, anything else shows the pond.
export default function App() {
  const [hash, setHash] = useState(location.hash);
  const [toast, setToast] = useState('');
  const timer = useRef();

  useEffect(() => {
    const onHash = () => setHash(location.hash);
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const showToast = (text) => {
    setToast(text); clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 1800);
  };
  const onPill = (pill) => (pill.action === 'ask' ? (location.hash = 'ask') : showToast(`${pill.label} — coming soon :)`));
  const ask = hash === '#ask';

  return (
    <>
      <PondCanvas active={!ask} onPill={onPill} />
      {ask && <AskPage />}
      <div className={'toast' + (toast ? ' show' : '')}>{toast}</div>
    </>
  );
}
