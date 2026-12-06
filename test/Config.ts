import { inject } from 'vitest';
import { EndpointFeature, WireMock } from 'wiremock-captain';
import { FetchAPI } from '../generated/typescript-fetch';
import { createPureClient } from '../src';

export const API_VERSION = '524';
export const API_KEY = 'test-api-key';
export const API_PATH = `/ws/api/${API_VERSION}`;

const { host, port } = inject('wiremock');
export const origin = `http://${host}:${port}`;

export const wiremock = new WireMock(origin, { requestEndpointFeature: EndpointFeature.UrlPath });

export const configuration = createPureClient({
  url: origin,
  version: API_VERSION,
  apiKey: API_KEY,
  fetchApi: fetch as unknown as FetchAPI,
}).configuration;
