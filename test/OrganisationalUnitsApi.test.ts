import { OrganisationalUnitsApi } from '../generated/typescript-fetch';
import { API_KEY, API_PATH, configuration, wiremock } from './Config';

const unitId = '11111111-1111-4111-8111-111111111111';
const apiKeyHeader = { 'api-key': API_KEY, Accept: 'application/json' };

describe('OrganisationalUnitsApi', () => {
  const unitsApi = new OrganisationalUnitsApi(configuration);

  test('getOrganisationalUnit', async () => {
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/organisational-units/${unitId}`, headers: apiKeyHeader },
      { status: 200, body: { uuid: unitId, name: { text: [{ locale: 'en_GB', value: 'Example School' }] } } },
    );

    const unit = await unitsApi.getOrganisationalUnit({ id: unitId });
    expect(unit.name?.text?.[0].value).toEqual('Example School');
  });

  test('queryOrganisationalUnits posts the query as a json body', async () => {
    await wiremock.register(
      {
        method: 'POST',
        endpoint: `${API_PATH}/organisational-units`,
        headers: { ...apiKeyHeader, 'Content-Type': 'application/json' },
        body: { size: 100, offset: 0 },
      },
      { status: 200, body: { count: 1, pageInformation: { offset: 0, size: 100 }, items: [{ uuid: unitId }] } },
    );

    const result = await unitsApi.queryOrganisationalUnits({ body: { size: 100, offset: 0 } });
    expect(result.items?.[0].uuid).toEqual(unitId);
  });
});
