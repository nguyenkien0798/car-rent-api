import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export type SupportedLang = 'vi' | 'en';

const langStorage = new AsyncLocalStorage<SupportedLang>();

export function parseAcceptLanguage(header?: string | string[]): SupportedLang {
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) {
    return 'en';
  }
  const primary = raw.split(',')[0]?.trim().toLowerCase() ?? '';
  if (primary.startsWith('vi')) {
    return 'vi';
  }
  return 'en';
}

export function getRequestLang(): SupportedLang {
  return langStorage.getStore() ?? 'en';
}

export function runWithLang<T>(lang: SupportedLang, fn: () => T): T {
  return langStorage.run(lang, fn);
}

@Injectable()
export class LanguageMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    const lang = parseAcceptLanguage(req.headers['accept-language']);
    langStorage.run(lang, () => next());
  }
}
