import type { Plugin } from 'vite';

export function compressRapierInitializer(code: string): string;
export function b4CompressionPlugin(): Plugin;
export function reduceB4FontFallbacks(html: string): string;
export function finalizeB4Html(html: string): string;
