import { Nfc } from 'lucide-react';
import type { CardBrand, CardTheme, CreditCard } from '@/domain/types';
import { availableLimit } from '@/lib/finance';
import { formatBRL } from '@/utils/format';
import { cn } from '@/utils/cn';

export const CARD_THEMES: Record<CardTheme, { label: string; cls: string }> = {
  violet: { label: 'Violeta', cls: 'from-[#6d4ff0] via-[#5b3fd6] to-[#2d1f74]' },
  ocean: { label: 'Oceano', cls: 'from-[#2f7cf6] via-[#1f5fd0] to-[#0e2d6e]' },
  graphite: { label: 'Grafite', cls: 'from-[#3b4257] via-[#262c3d] to-[#12151f]' },
  emerald: { label: 'Esmeralda', cls: 'from-[#0f9f86] via-[#0b7a69] to-[#063b36]' },
  sunset: { label: 'Pôr do sol', cls: 'from-[#e2596a] via-[#b83f72] to-[#4b1f52]' },
};

export const CARD_BRANDS: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  elo: 'Elo',
  amex: 'American Express',
  hipercard: 'Hipercard',
};

/** Representação visual do cartão. Não exibe número: o app não armazena dados sensíveis. */
export function CreditCardVisual({ card, className }: { card: Pick<CreditCard, 'name' | 'brand' | 'theme' | 'limit' | 'usedLimit'>; className?: string }) {
  const theme = CARD_THEMES[card.theme];
  return (
    <div
      className={cn(
        'relative aspect-[1.586] w-full overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-2xl shadow-black/40 ring-1 ring-white/10 transition duration-300 hover:-translate-y-1 hover:shadow-black/60',
        theme.cls,
        className,
      )}
      aria-label={`Cartão ${card.name}, bandeira ${CARD_BRANDS[card.brand]}`}
      role="img"
    >
      <div className="pointer-events-none absolute -top-1/3 -right-1/4 size-3/4 rounded-full bg-white/10 blur-2xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-1/2 -left-1/4 size-3/4 rounded-full bg-black/20 blur-2xl" aria-hidden />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between">
          <p className="text-sm font-semibold tracking-tight">{card.name}</p>
          <Nfc className="size-5 opacity-80" aria-hidden />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-7 w-10 rounded-md bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500 opacity-90 shadow-inner" aria-hidden />
          <p className="font-mono text-xs tracking-[0.25em] text-white/60">•••• •••• •••• ••••</p>
        </div>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[10px] tracking-wider text-white/60 uppercase">Disponível</p>
            <p className="num text-lg font-semibold">{formatBRL(availableLimit(card))}</p>
          </div>
          <p className="text-sm font-bold tracking-wide italic opacity-90">{CARD_BRANDS[card.brand]}</p>
        </div>
      </div>
    </div>
  );
}
