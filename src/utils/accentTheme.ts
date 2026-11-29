import { AccentColor } from '../types';

export interface AccentPalette {
  id: AccentColor;
  label: string;
  swatch: string;
  primaryBtn: string;
  activePill: string;
  ring: string;
  checkbox: string;
}

export const ACCENT_PALETTES: Record<AccentColor, AccentPalette> = {
  slate: {
    id: 'slate',
    label: 'Sobre',
    swatch: '#0F172A',
    primaryBtn: 'bg-slate-900 dark:bg-white text-white dark:text-slate-900',
    activePill: 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white',
    ring: 'focus:ring-slate-500',
    checkbox: 'accent-slate-900 dark:accent-white',
  },
  blue: {
    id: 'blue',
    label: 'Bleu',
    swatch: '#2563EB',
    primaryBtn: 'bg-blue-600 hover:bg-blue-500 text-white',
    activePill: 'bg-blue-600 text-white border-blue-600',
    ring: 'focus:ring-blue-500',
    checkbox: 'accent-blue-600',
  },
  emerald: {
    id: 'emerald',
    label: 'Vert',
    swatch: '#059669',
    primaryBtn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    activePill: 'bg-emerald-600 text-white border-emerald-600',
    ring: 'focus:ring-emerald-500',
    checkbox: 'accent-emerald-600',
  },
  amber: {
    id: 'amber',
    label: 'Ambre',
    swatch: '#D97706',
    primaryBtn: 'bg-amber-600 hover:bg-amber-500 text-white',
    activePill: 'bg-amber-600 text-white border-amber-600',
    ring: 'focus:ring-amber-500',
    checkbox: 'accent-amber-600',
  },
  rose: {
    id: 'rose',
    label: 'Rubis',
    swatch: '#E11D48',
    primaryBtn: 'bg-rose-600 hover:bg-rose-500 text-white',
    activePill: 'bg-rose-600 text-white border-rose-600',
    ring: 'focus:ring-rose-500',
    checkbox: 'accent-rose-600',
  },
  violet: {
    id: 'violet',
    label: 'Indigo',
    swatch: '#4F46E5',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    activePill: 'bg-indigo-600 text-white border-indigo-600',
    ring: 'focus:ring-indigo-500',
    checkbox: 'accent-indigo-600',
  },
};

export const ACCENT_LIST: AccentPalette[] = Object.values(ACCENT_PALETTES);

export function getAccent(color?: AccentColor): AccentPalette {
  return ACCENT_PALETTES[color || 'slate'] || ACCENT_PALETTES.slate;
}
