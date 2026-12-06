import { createPureClient, PureApiError } from '../src';
import { API_KEY, API_PATH, wiremock } from './Config';

const origin = `http://${global.__TESTCONTAINERS_PURE_IP__}:${global.__TESTCONTAINERS_PURE_PORT_8080__}`;
const emptyPage = { count: 0, pageInformation: { offset: 0, size: 1 }, items: [] };

describe('createPureClient', () => {
  test('builds the base path, sends the api key and asks for JSON', async () => {
    await wiremock.register(
      {
        method: 'GET',
        endpoint: `${API_PATH}/persons/active`,
        headers: { 'api-key': API_KEY, Accept: 'application/json' },
      },
      { status: 200, body: emptyPage },
    );

    const { persons } = createPureClient({ url: `${origin}/`, apiKey: API_KEY });

    await expect(persons.listActivePersons({ size: 1 })).resolves.toMatchObject({ count: 0 });
  });

  test('adds basic auth only when both username and password are set', async () => {
    await wiremock.register(
      {
        method: 'GET',
        endpoint: `${API_PATH}/persons/active`,
        headers: { Authorization: `Basic ${Buffer.from('user:secret').toString('base64')}` },
      },
      { status: 200, body: emptyPage },
    );

    await createPureClient({ url: origin, version: '524', username: 'user', password: 'secret' }).persons.listActivePersons();

    const half = createPureClient({ url: origin, username: 'user' });
    expect(half.configuration.headers).toEqual({ Accept: 'application/json' });
  });

  test('basic auth replaces a caller supplied authorization header in any casing', () => {
    const { configuration } = createPureClient({ url: origin, username: 'user', password: 'secret', headers: { authorization: 'Bearer old' } });

    expect(configuration.headers).toEqual({ Accept: 'application/json', Authorization: `Basic ${Buffer.from('user:secret').toString('base64')}` });
  });

  test('a caller supplied Accept replaces the default regardless of case', () => {
    const { configuration } = createPureClient({ url: origin, headers: { accept: 'application/xml' } });

    expect(configuration.headers).toEqual({ accept: 'application/xml' });
  });

  test('health resolves on success and rejects when Pure fails', async () => {
    const { health } = createPureClient({ url: origin, apiKey: API_KEY });

    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/organisational-units/active`, queryParameters: { size: '1', fields: 'externalId' } },
      { status: 200, body: emptyPage },
    );
    await expect(health()).resolves.toBeUndefined();

    await wiremock.clearAll();
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/organisational-units/active` },
      { status: 503, body: { code: 503, title: 'Unavailable' } },
    );
    await expect(health()).rejects.toMatchObject({ status: 503 });
  });

  test('a non-2xx response throws a PureApiError with the request context and body', async () => {
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/persons/missing` },
      { status: 404, body: { code: 404, title: 'Not Found' } },
    );
    const { persons } = createPureClient({ url: origin });

    const error = await persons.getPerson({ id: 'missing' }).catch((e) => e);

    expect(error).toBeInstanceOf(PureApiError);
    expect(error).toMatchObject({
      message: 'Request failed with status code 404',
      method: 'GET',
      status: 404,
      body: { code: 404, title: 'Not Found' },
    });
    expect(error.url).toContain(`${API_PATH}/persons/missing`);
  });

  test('a network failure throws a PureApiError with the code and no status', async () => {
    const { persons } = createPureClient({ url: 'http://127.0.0.1:59999' });

    const error = await persons.listActivePersons().catch((e) => e);

    expect(error).toBeInstanceOf(PureApiError);
    expect(error.status).toBeUndefined();
    expect(error.code).toBe('ECONNREFUSED');
    expect(error.method).toBe('GET');
  });

  test('a request body that cannot be serialised throws a PureApiError with no status', async () => {
    const { organisationalUnits } = createPureClient({ url: 'http://127.0.0.1:59999', apiKey: API_KEY });
    const body: Record<string, unknown> = {};
    body.self = body;

    const error = await organisationalUnits.queryOrganisationalUnits({ body }).catch((e) => e);

    expect(error).toBeInstanceOf(PureApiError);
    expect(error.status).toBeUndefined();
    expect(error.method).toBe('POST');
  });

  test('a serialisation failure does not expose the api key in the error url', async () => {
    const { organisationalUnits } = createPureClient({ url: 'http://127.0.0.1:59999', apiKey: API_KEY });

    const error = await organisationalUnits.queryOrganisationalUnits({ body: { size: BigInt(1) as unknown as number } }).catch((e) => e);

    expect(error).toBeInstanceOf(PureApiError);
    expect(error.url).toContain('/organisational-units');
    expect(error.url).not.toContain('apiKey');
    expect(error.url).not.toContain(API_KEY);
  });

  test('a caller supplied content-type in another casing is replaced, not duplicated', async () => {
    await wiremock.register(
      { method: 'POST', endpoint: `${API_PATH}/organisational-units`, headers: { 'Content-Type': 'application/json' } },
      { status: 200, body: { count: 0, items: [] } },
    );
    const { organisationalUnits } = createPureClient({ url: origin, headers: { 'content-type': 'application/json' } });

    await organisationalUnits.queryOrganisationalUnits({ body: { size: 1 } });
  });

  test('requires a url', () => {
    expect(() => createPureClient({ url: '' })).toThrow('url');
  });
});
