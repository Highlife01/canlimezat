'use client';

import { useEffect, useState } from 'react';
import { formatRemaining } from '../lib-client/format';

export default function Countdown({ endsAt, prefix = '' }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remaining = typeof endsAt === 'number' ? Math.max(0, endsAt - now) : 0;
  return (
    <span className="num">
      {prefix}
      {formatRemaining(remaining)}
    </span>
  );
}
