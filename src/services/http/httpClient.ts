import type { SignedTicket } from '../contracts';

export interface HttpClientOptions {
  baseUrl?: string;
  getAuthToken?: () => string | null;
  fetchImpl?: typeof fetch;
}

export interface HttpRequestOptions {
  params?: Record<string, string | number | boolean | undefined | null>;
  signedTicket?: SignedTicket;
  headers?: Record<string, string>;
  responseType?: 'json' | 'blob';
  signal?: AbortSignal;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly getAuthToken?: () => string | null;
  private readonly fetchImpl: typeof fetch;

  constructor(options: HttpClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    this.getAuthToken = options.getAuthToken;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private buildUrl(path: string, params?: HttpRequestOptions['params']): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const full = `${this.baseUrl}${normalizedPath}`;
    if (!params) return full;
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) {
        search.set(k, String(v));
      }
    }
    const qs = search.toString();
    return qs ? `${full}?${qs}` : full;
  }

  private buildHeaders(options?: HttpRequestOptions, isFormData = false): Record<string, string> {
    const headers: Record<string, string> = {};
    if (!isFormData) {
      headers['Content-Type'] = 'application/json';
    }
    const token = this.getAuthToken?.();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options?.signedTicket !== undefined) {
      headers.signedTicket = String(options.signedTicket);
    }
    if (options?.headers) {
      Object.assign(headers, options.headers);
    }
    return headers;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    options?: HttpRequestOptions
  ): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const url = this.buildUrl(path, options?.params);
    const response = await this.fetchImpl(url, {
      method,
      headers: this.buildHeaders(options, isFormData),
      signal: options?.signal,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText} (${method} ${path})`);
    }
    if (options?.responseType === 'blob') {
      return (await response.blob()) as T;
    }
    return (await response.json()) as T;
  }

  get<T>(path: string, options?: HttpRequestOptions): Promise<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  post<T>(path: string, body?: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.request<T>('POST', path, body, options);
  }

  put<T>(path: string, body?: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.request<T>('PUT', path, body, options);
  }

  delete<T>(path: string, options?: HttpRequestOptions): Promise<T> {
    return this.request<T>('DELETE', path, undefined, options);
  }
}
