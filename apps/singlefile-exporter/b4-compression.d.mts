import type { Plugin } from 'vite';

export function encodeB4Radix85(bytes: Uint8Array): string;
export function compressRapierInitializer(code: string): string;
export function b4CompressionPlugin(): Plugin;
export function reduceB4FontFallbacks(html: string): string;
export function finalizeB4Html(html: string): string;
