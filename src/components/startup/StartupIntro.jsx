import { useEffect, useRef, useState } from 'react';
import './startupIntro.css';

const INTRO_KEY = 'netflix:intro-played';

export default function StartupIntro({ onComplete }) {
  const [visible, setVisible] = useState(true);
  const completeRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const logoRef = useRef(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      // Continue safely when storage is unavailable.
    }

    let completeTimer;
    const finish = () => {
      if (completeRef.current) return;
      completeRef.current = true;
      setVisible(false);
      completeTimer = window.setTimeout(() => {
        onCompleteRef.current?.();
      }, 350);
    };

    const fallback = window.setTimeout(finish, 5000);
    const logo = logoRef.current;
    logo?.addEventListener('animationend', finish, { once: true });

    return () => {
      window.clearTimeout(fallback);
      window.clearTimeout(completeTimer);
      logo?.removeEventListener('animationend', finish);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="startup-intro" role="presentation" aria-label="NETFLIX startup">
      <div className="startup-intro-light" aria-hidden="true" />
      <div className="startup-intro-streak startup-intro-streak-left" aria-hidden="true" />
      <div className="startup-intro-streak startup-intro-streak-right" aria-hidden="true" />
      <img
        ref={logoRef}
        className="startup-intro-logo"
        src="/assets/branding/netflix-logo.png"
        alt="NETFLIX"
      />
    </div>
  );
}
