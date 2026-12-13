import { useEffect, useState } from 'react';
import { todayISO } from '@/utils/date';

/** Data de hoje (AAAA-MM-DD), atualizada se o app ficar aberto durante a virada do dia. */
export function useToday(): string {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = todayISO();
      setToday((prev) => (prev === now ? prev : now));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}
