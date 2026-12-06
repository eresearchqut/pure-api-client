import {
  ApplicationsApi,
  Configuration,
  ConfigurationParameters,
  Middleware,
  OrganisationalUnitsApi,
  PersonsApi,
  ProjectsApi,
} from '../generated/typescript-fetch';
import { PureApiError, pureErrorMiddleware } from './PureApiError';

// Works around two quirks of the unmodified Pure spec. It also declares the key as an `apiKey` query parameter, which would put it in the url and in server logs. And it lists application/xml first for POST queries, so the generator leaves the body as an object that fetch would send as "[object Object]".
const API_KEY_QUERY = /^apiKey(=|$)/;

function withoutApiKeyQuery(url: string): string {
  const separator = url.indexOf('?');
  if (separator === -1) {
    return url;
  }
  const parts = url.slice(separator + 1).split('&');
  const kept = parts.filter((part) => !API_KEY_QUERY.test(part));
  if (kept.length === parts.length) {
    return url;
  }
  return kept.length ? `${url.slice(0, separator)}?${kept.join('&')}` : url.slice(0, separator);
}

const specQuirksMiddleware: Middleware = {
  async pre({ url, init }) {
    try {
      const cleanUrl = withoutApiKeyQuery(url);
      const { body } = init;
      if (body === null || typeof body !== 'object' || Object.getPrototypeOf(body) !== Object.prototype) {
        return { url: cleanUrl, init };
      }
      const headers = new Headers(init.headers);
      headers.set('Content-Type', 'application/json');
      return { url: cleanUrl, init: { ...init, body: JSON.stringify(body), headers } };
    } catch (error) {
      throw new PureApiError({
        message: (error as Error)?.message ?? 'The request could not be prepared',
        method: init.method ?? 'GET',
        url: withoutApiKeyQuery(url),
        cause: error,
      });
    }
  },
};

export const DEFAULT_PURE_VERSION = '524';

export interface PureClientOptions {
  /** Origin of the Pure instance, for example `https://pure.example.edu`. */
  url: string;
  /** Web service version, the `524` in `/ws/api/524`. Defaults to `524`, the version this client is generated from. */
  version?: string;
  apiKey?: string;
  /** Adds HTTP basic auth, which some instances put in front of the web service. Needs both fields. */
  username?: string;
  password?: string;
  /** Extra request headers. A caller supplied `Accept` replaces the `application/json` default. */
  headers?: Record<string, string>;
  fetchApi?: ConfigurationParameters['fetchApi'];
}

export interface PureClient {
  persons: PersonsApi;
  organisationalUnits: OrganisationalUnitsApi;
  applications: ApplicationsApi;
  projects: ProjectsApi;
  configuration: Configuration;
  /** Resolves when Pure answers a one item request, and rejects with a `PureApiError` otherwise. Pure has no health endpoint and the client has no HEAD operation. */
  health(): Promise<void>;
}

export function createPureClient(options: PureClientOptions): PureClient {
  const { url, version = DEFAULT_PURE_VERSION, apiKey, username, password, headers, fetchApi } = options;
  if (!url) {
    throw new Error('createPureClient requires a url');
  }

  // Pure answers in XML unless JSON is requested, and the generated operations never set Accept.
  const requestHeaders: Record<string, string> = { ...headers };
  if (!Object.keys(requestHeaders).some((name) => name.toLowerCase() === 'accept')) {
    requestHeaders.Accept = 'application/json';
  }
  if (username && password) {
    for (const name of Object.keys(requestHeaders)) {
      if (name.toLowerCase() === 'authorization') {
        delete requestHeaders[name];
      }
    }
    requestHeaders.Authorization = `Basic ${Buffer.from(`${username}:${password}`, 'utf8').toString('base64')}`;
  }

  const configuration = new Configuration({
    basePath: `${url.replace(/\/+$/, '')}/ws/api/${version}`,
    apiKey,
    headers: requestHeaders,
    fetchApi,
    middleware: [specQuirksMiddleware, pureErrorMiddleware],
  });

  const organisationalUnits = new OrganisationalUnitsApi(configuration);

  return {
    persons: new PersonsApi(configuration),
    organisationalUnits,
    applications: new ApplicationsApi(configuration),
    projects: new ProjectsApi(configuration),
    configuration,
    health: async () => {
      await organisationalUnits.listActiveOrganisationalUnits({ size: 1, fields: ['externalId'] });
    },
  };
}
