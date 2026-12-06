import { OrganisationalUnitsApi, PersonsApi, collect, paginate } from '../src';
import { API_KEY, API_PATH, configuration, wiremock } from './Config';

const apiKeyHeader = { 'api-key': API_KEY, Accept: 'application/json' };
const uuids = (...ids: string[]) => ids.map((uuid) => ({ uuid }));

describe('paginate', () => {
  const unitsApi = new OrganisationalUnitsApi(configuration);
  const personsApi = new PersonsApi(configuration);

  const stubUnitsPage = (offset: number, items: { uuid: string }[]) =>
    wiremock.register(
      {
        method: 'POST',
        endpoint: `${API_PATH}/organisational-units`,
        headers: { ...apiKeyHeader, 'Content-Type': 'application/json' },
        body: { size: 2, offset },
      },
      { status: 200, body: { count: 5, pageInformation: { offset, size: items.length }, items } },
    );

  test('collects every page of a POST query until count is reached', async () => {
    await stubUnitsPage(0, uuids('a', 'b'));
    await stubUnitsPage(2, uuids('c', 'd'));
    await stubUnitsPage(4, uuids('e'));

    const units = await collect(
      paginate((offset, size) => unitsApi.queryOrganisationalUnits({ body: { offset, size } }), { size: 2 }),
    );
    expect(units.map((unit) => unit.uuid)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  test('passes offset and size in the query string of a GET list', async () => {
    await wiremock.register(
      { method: 'GET', endpoint: `${API_PATH}/persons`, headers: apiKeyHeader, queryParameters: { offset: '0', size: '10' } },
      { status: 200, body: { count: 1, items: uuids('p1') } },
    );

    const persons = await collect(paginate((offset, size) => personsApi.listPersons({ offset, size }), { size: 10 }));
    expect(persons.map((person) => person.uuid)).toEqual(['p1']);
  });

  test('stops requesting pages when the caller stops iterating', async () => {
    await stubUnitsPage(0, uuids('a', 'b'));

    for await (const unit of paginate((offset, size) => unitsApi.queryOrganisationalUnits({ body: { offset, size } }), { size: 2 })) {
      expect(unit.uuid).toEqual('a');
      break;
    }
  });

  test('ends on an empty page when count is missing', async () => {
    await stubUnitsPage(0, uuids('a', 'b'));
    await wiremock.register(
      {
        method: 'POST',
        endpoint: `${API_PATH}/organisational-units`,
        headers: { ...apiKeyHeader, 'Content-Type': 'application/json' },
        body: { size: 2, offset: 2 },
      },
      { status: 200, body: { items: [] } },
    );

    const units = await collect(
      paginate((offset, size) => unitsApi.queryOrganisationalUnits({ body: { offset, size } }), { size: 2 }),
    );
    expect(units).toHaveLength(2);
  });
});
