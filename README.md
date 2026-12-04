# pure-api-client

OpenAPI client for the Pure API, generated from Elsevier's published Pure 524 spec.

## Installation

```
npm install @eresearchqut/pure-api-client
```

Releases are published to npm from `main`.

### Prereleases

Prereleases of other branches are published to GitHub Packages by the manual `publish-prerelease` workflow, under a `pre-<branch>` dist tag. To install one:

1. Create a GitHub personal access token (PAT) with the `read:packages` scope.
2. Add an `.npmrc` file to your project's root directory:
   ```
   @eresearchqut:registry=https://npm.pkg.github.com/
   ```
3. Log in to the registry, using your GitHub username and the PAT as the password:
   ```
   npm login --scope=@eresearchqut --registry=https://npm.pkg.github.com
   ```
4. Install the prerelease:
   ```
   npm install @eresearchqut/pure-api-client@pre-<branch>
   ```

While that `.npmrc` is in place, every `@eresearchqut` package installs from GitHub Packages rather than npm.

## Usage

```ts
import { createPureClient } from '@eresearchqut/pure-api-client';

const { persons, organisationalUnits, applications, projects } = createPureClient({
  url: process.env.PURE_URL,
  apiKey: process.env.PURE_API_KEY,
});

const active = await persons.listActivePersons({ size: 10 });
```

`createPureClient` builds the base path as `<url>/ws/api/<version>`, with `version` defaulting to `524`. It sends the key in the `api-key` header, and adds HTTP basic auth when both `username` and `password` are given. It also accepts extra `headers` and a `fetchApi`, and returns the underlying `configuration`. `health()` makes a one item `listActiveOrganisationalUnits` request projected to `externalId` and rejects if Pure does not answer, because Pure has no health endpoint and the client has no HEAD operation. Every failed request rejects with a `PureApiError`, whether Pure answered with a non-2xx status or the request never reached it. It carries `method`, `url` and `message`, plus `status` and the parsed JSON `body` for a response, or the network `code` (such as `ECONNREFUSED`) otherwise. The generated `ResponseError` and `FetchError` are not thrown by clients made this way. The generated `Configuration` and API classes are still exported if you want to build them yourself. Every model is exported by its generated name (`WSPerson`) and also under a `Pure` namespace (`Pure.WSPerson`).

To read every page of a list endpoint, pass a page function to `paginate`, which yields items lazily, or to `collect`, which returns them all. Pure pages with `offset` and `size` and reports the total in `count`, so the helper stops once it has that many items, or on an empty page. `size` defaults to 100. The page function puts `offset` and `size` wherever the endpoint wants them:

```ts
import { collect, paginate } from '@eresearchqut/pure-api-client';

const units = await collect(
  paginate((offset, size) => organisationalUnits.queryOrganisationalUnits({ body: { ...query, offset, size } })),
);

for await (const person of paginate((offset, size) => persons.listPersons({ offset, size }), { size: 50 })) {
  // break to stop requesting pages
}
```

`createPureClient` sends `Accept: application/json` by default, because Pure answers with XML otherwise and the generated operations never set `Accept`. Pass `headers: { Accept: ... }` to override it. If you build a `Configuration` yourself, set the header too.

## Development

The spec is not committed. The build downloads the Swagger 2.0 document for the versioned Pure web service, which is the API version used by the Data Management Planner (`/ws/api/524`), from `https://api.elsevierpure.com/ws/api/524/swagger.json`, so building needs network access. Set `PURE_SPEC_URL` to use another source, such as `<PURE_URL>/ws/api/524/swagger.json` on your own instance. In GitHub Actions, the `build` workflow reads the `PURE_SPEC_URL` repository variable, and the manual `publish-prerelease` workflow takes a `spec_url` input; both fall back to the default when blank. An instance only serves the modules it has enabled (QUT's lists 27 paths, Elsevier's public copy 167), so the generated API classes depend on the source. The newer unversioned API at `/ws/api/openapi.yaml` is a different, larger API and is not used here.

Generation first runs `scripts/transformSpec.js`, which downloads the spec and writes `generated/spec.transformed.json` (git-ignored), and the client is generated from that. The transform does one thing. Pure serialises JSON with the names from its XML bindings, while the spec lists the Java property names, so the generated `FromJSON` functions would silently drop fields such as `organisationalUnit`, `ids`, `type` and `fieldOfResearch`. The script renames each property to its `xml.name`, plus the boolean `primaryAssociation` to `isPrimaryAssociation`, which `xml.name` does not describe. It fails if a rename would collide with another property. It currently renames 92 properties, so property names match the real JSON rather than the published spec.

Other quirks of the unmodified spec remain:

- Model names keep Pure's `WS` prefix (`WSPerson`), and projects are `WSUPMProject`. The `POST` list operations are renamed from the numbered ids in the spec, so `listOrganisationalUnits_1` is generated as `queryOrganisationalUnits`.
- The spec declares the key both as an `api-key` header and as an `apiKey` query parameter, and lists `application/xml` first for `POST` bodies. `createPureClient` removes the query parameter so the key never reaches the url, and sends `POST` bodies as JSON.

Pure answers in XML unless the request asks for JSON, and the generated operations never set `Accept`. `createPureClient` therefore sends `Accept: application/json` by default, and you can override it in `headers`. If you build a `Configuration` by hand, set `Accept` yourself.

Generation runs the `@openapitools/openapi-generator-cli` npm package, so it needs Java 21 or later on the machine. The generator version is pinned in `openapitools.json`. The generator runs with `--skip-operation-example`. Pure's schemas are recursive, so building the example responses for the generated docs expands without limit and fails with a Jackson `TextBuffer overrun`. The examples only appear in the generated docs, which are not published, and skipping them also removes the need for a large Java heap.

`test/Contract.test.ts` deserialises responses recorded from Pure 524 (`test/fixtures`) and asserts that the fields the Data Management Planner reads survive, so it fails if the transform stops matching the real JSON.

Tests run against a WireMock container started by `jest-testcontainers`. Each test registers its own stubs with [wiremock-captain](https://github.com/wbd-open-source/wiremock-captain), and `test/setup.ts` fails any test that sends a request no stub matched.

```
npm run build
npm test
```
