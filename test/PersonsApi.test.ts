import { PersonsApi } from '../generated/typescript-fetch';
import { API_KEY, API_PATH, configuration, wiremock } from './Config';

const personId = '22222222-2222-4222-8222-222222222222';
const apiKeyHeader = { 'api-key': API_KEY, Accept: 'application/json' };

describe('PersonsApi', () => {
  const personsApi = new PersonsApi(configuration);

  test('getPerson sends the api key header and classification parameters', async () => {
    await wiremock.register(
      {
        method: 'GET',
        endpoint: `${API_PATH}/persons/${personId}`,
        headers: apiKeyHeader,
        queryParameters: {
          idClassificationType: 'synchronisedUnifiedPerson',
          idClassification: 'SOURCE',
          fields: 'orcid',
        },
      },
      {
        status: 200,
        body: { uuid: personId, orcid: '0000-0000-0000-0001', name: { firstName: 'Jane', lastName: 'Researcher' } },
      },
    );

    const person = await personsApi.getPerson({
      id: personId,
      idClassificationType: 'synchronisedUnifiedPerson',
      idClassification: 'SOURCE',
      fields: ['orcid'],
    });

    expect(person.orcid).toEqual('0000-0000-0000-0001');
    expect(person.name).toEqual({ firstName: 'Jane', lastName: 'Researcher' });
  });

  test('listActivePersons sends the key only as a header', async () => {
    await wiremock.register(
      {
        method: 'GET',
        endpoint: `${API_PATH}/persons/active`,
        headers: apiKeyHeader,
        queryParameters: { q: 'Lead Researcher', size: '25', offset: '0' },
      },
      { status: 200, body: { count: 1, pageInformation: { offset: 0, size: 25 }, items: [{ uuid: personId }] } },
    );

    const result = await personsApi.listActivePersons({ q: 'Lead Researcher', size: 25, offset: 0 });
    expect(result.count).toEqual(1);
    expect(result.items?.[0].uuid).toEqual(personId);

    const [request] = (await wiremock.getAllRequests()) as { request: { url: string } }[];
    expect(request.request.url).not.toContain('apiKey');
  });

  test('listPersonProjects', async () => {
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/persons/${personId}/projects`, headers: apiKeyHeader },
      { status: 200, body: { count: 0, pageInformation: { offset: 0, size: 10 }, items: [] } },
    );

    const result = await personsApi.listPersonProjects({ id: personId });
    expect(result.items).toEqual([]);
  });

  test('listPersonApplications', async () => {
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/persons/${personId}/applications`, headers: apiKeyHeader },
      { status: 200, body: { count: 0, pageInformation: { offset: 0, size: 10 }, items: [] } },
    );

    const result = await personsApi.listPersonApplications({ id: personId });
    expect(result.count).toEqual(0);
  });

  test('a 401 response rejects', async () => {
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/persons/${personId}` },
      { status: 401, body: { code: 401, title: 'Unauthorized' } },
    );

    await expect(personsApi.getPerson({ id: personId })).rejects.toMatchObject({ status: 401 });
  });
});
