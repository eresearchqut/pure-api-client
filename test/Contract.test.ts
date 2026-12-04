import {
  WSApplicationListResultFromJSON,
  WSOrganisationListResultFromJSON,
  WSPersonFromJSON,
  WSPersonListResultFromJSON,
  WSUPMProjectListResultFromJSON,
} from '../generated/typescript-fetch';
import person from './fixtures/person.json';
import personsActive from './fixtures/persons-active.json';
import personApplications from './fixtures/person-applications.json';
import personProjects from './fixtures/person-projects.json';
import organisationalUnits from './fixtures/organisational-units.json';

// The generated FromJSON functions drop any field the spec does not name, so these tests fail
// when a spec property name drifts from the JSON that Pure 524 actually returns.
describe('Pure 524 recorded responses', () => {
  test('person staff associations keep isPrimaryAssociation and organisationalUnit', () => {
    const [association] = WSPersonFromJSON(person).staffOrganisationAssociations ?? [];

    expect(typeof association.isPrimaryAssociation).toBe('boolean');
    expect(association.organisationalUnit?.uuid).toBeDefined();
    expect(association.organisationalUnit?.name?.text?.[0].value).toBeDefined();
    expect(association.jobDescription).toBeDefined();
    expect(association.staffType?.uri).toBeDefined();
    expect(association.contractType?.uri).toBeDefined();
    expect(association.period?.startDate).toBeInstanceOf(Date);
  });

  test('person name variants and titles keep their type', () => {
    const result = WSPersonFromJSON(person);

    for (const variant of result.nameVariants ?? []) {
      expect(variant.name?.lastName).toBeDefined();
      expect(variant.type?.uri).toBeDefined();
    }
    for (const title of result.titles ?? []) {
      expect(title.type?.uri).toBeDefined();
    }
  });

  test('active persons keep staff associations', () => {
    const { items } = WSPersonListResultFromJSON(personsActive);
    const associations = items?.flatMap((item) => item.staffOrganisationAssociations ?? []) ?? [];

    expect(associations.length).toBeGreaterThan(0);
    expect(associations.every((a) => a.organisationalUnit?.uuid && a.isPrimaryAssociation !== undefined)).toBe(true);
  });

  test('applications keep applicants, expectedPeriod and fieldOfResearchAssociations', () => {
    const { items } = WSApplicationListResultFromJSON(personApplications);
    const [application] = items ?? [];

    expect(application.expectedPeriod?.startDate).toBeInstanceOf(Date);
    expect(application.expectedPeriod?.endDate).toBeInstanceOf(Date);
    expect(application.applicants?.[0].person?.externalId).toBeDefined();
    expect(application.applicants?.[0].person?.externalIdSource).toBeDefined();
    expect(application.applicants?.[0].person?.name?.text?.[0].value).toBeDefined();

    const field = items?.flatMap((item) => item.fieldOfResearchAssociations ?? [])[0];
    expect(field?.splitPercentage).toBeDefined();
    expect(field?.fieldOfResearch?.uri).toBeDefined();
    expect(field?.fieldOfResearch?.term?.text?.[0].value).toBeDefined();
  });

  test('projects keep participants and period', () => {
    const { items } = WSUPMProjectListResultFromJSON(personProjects);

    expect(items?.some((item) => item.period?.startDate instanceof Date)).toBe(true);
    expect(items?.[0].participants?.[0].person?.externalId).toBeDefined();
    expect(items?.[0].participants?.[0].person?.name?.text?.[0].value).toBeDefined();
  });

  test('organisational units keep nameVariants type', () => {
    const { items } = WSOrganisationListResultFromJSON(organisationalUnits);
    const variants = items?.flatMap((item) => item.nameVariants ?? []) ?? [];

    expect(variants.length).toBeGreaterThan(0);
    expect(variants.every((v) => v.type?.uri && v.value)).toBe(true);
  });
});
