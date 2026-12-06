const fs = require('fs');
const path = require('path');
const { openapiOverlay, parseFile } = require('openapi-format');

const OVERLAY = path.join(__dirname, 'pure.overlay.yaml');

// Pure serialises JSON with the names from its XML bindings, while the published spec lists the Java property names.
// Generating from the spec as published makes FromJSON read keys that never exist in a response.
function renameProperties(name, definition) {
  const properties = definition.properties;
  if (!properties) {
    return 0;
  }

  const renames = {};
  for (const [key, schema] of Object.entries(properties)) {
    const target = schema.xml && schema.xml.name;
    if (target && target !== key) {
      renames[key] = target;
    }
  }

  const keys = Object.keys(properties);
  const finalKeys = keys.map((key) => renames[key] || key);
  if (new Set(finalKeys).size !== finalKeys.length) {
    throw new Error(`Renaming properties of ${name} would collide`);
  }

  definition.properties = Object.fromEntries(keys.map((key) => [renames[key] || key, properties[key]]));
  if (definition.required) {
    definition.required = definition.required.map((key) => renames[key] || key);
  }
  return Object.keys(renames).length;
}

async function transformSpec(spec) {
  const overlaySet = await parseFile(OVERLAY);
  const { data, resultData } = await openapiOverlay(JSON.parse(JSON.stringify(spec)), { overlaySet });
  if (resultData.unusedActions.length > 0) {
    const targets = resultData.unusedActions.map((action) => action.target).join('\n  ');
    throw new Error(`Overlay actions matched nothing in the spec:\n  ${targets}`);
  }
  let count = 0;
  for (const [name, definition] of Object.entries(data.definitions || {})) {
    count += renameProperties(name, definition);
  }
  return { spec: data, count };
}

const DEFAULT_SPEC_URL = 'https://api.elsevierpure.com/ws/api/524/swagger.json';

async function main() {
  const url = process.env.PURE_SPEC_URL || DEFAULT_SPEC_URL;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download ${url}: ${response.status}`);
  }
  const output = path.join(__dirname, '..', 'generated');
  const original = await response.json();
  const { spec, count } = await transformSpec(original);
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'spec.json'), JSON.stringify(original, null, 2));
  fs.writeFileSync(path.join(output, 'spec.transformed.json'), JSON.stringify(spec, null, 2));
  console.log(`Downloaded ${url} and applied the overlay and renamed ${count} properties to their JSON names`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { transformSpec };
