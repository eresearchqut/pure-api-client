import { Middleware } from '../generated/typescript-fetch';

export interface PureApiErrorDetails {
  message: string;
  method: string;
  url: string;
  status?: number;
  body?: unknown;
  code?: string;
  cause?: unknown;
}

/** Thrown for every failed request made through `createPureClient`: a non-2xx response, or a request that never reached Pure. */
export class PureApiError extends Error {
  override name = 'PureApiError';
  readonly method: string;
  readonly url: string;
  /** Set when Pure answered with a non-2xx status. */
  readonly status?: number;
  /** The parsed JSON error body, when Pure sent one. */
  readonly body?: unknown;
  /** Set for network failures, for example `ECONNREFUSED`. */
  readonly code?: string;

  constructor({ message, method, url, status, body, code, cause }: PureApiErrorDetails) {
    super(message, { cause });
    this.method = method;
    this.url = url;
    this.status = status;
    this.body = body;
    this.code = code;
  }
}

export const pureErrorMiddleware: Middleware = {
  async post({ url, init, response }) {
    if (response.ok) {
      return undefined;
    }
    const body = await response.json().catch(() => undefined);
    throw new PureApiError({
      message: `Request failed with status code ${response.status}`,
      method: init.method ?? 'GET',
      url,
      status: response.status,
      body,
    });
  },
  async onError({ url, init, error }) {
    // fetch reports the system error one level down, as error.cause.code
    const cause = (error as { cause?: { message?: string; code?: string } })?.cause;
    throw new PureApiError({
      message: cause?.message ?? (error as Error)?.message ?? 'The request failed',
      method: init.method ?? 'GET',
      url,
      code: cause?.code ?? (error as { code?: string })?.code,
      cause: error,
    });
  },
};
