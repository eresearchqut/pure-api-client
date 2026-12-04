const fs = require('fs');
const path = require('path');

// Pure serialises JSON with the names from its XML bindings, while the published spec lists the Java property names.
// Generating from the spec as published makes FromJSON read keys that never exist in a response.
// `primaryAssociation` is the one rename that xml.name does not describe: the JSON key carries an `is` prefix.
const EXPLICIT = { primaryAssociation: 'isPrimaryAssociation' };

function renameProperties(name, definition) {
  const properties = definition.properties;
  if (!properties) {
    return 0;
  }

  const renames = {};
  for (const [key, schema] of Object.entries(properties)) {
    const target = EXPLICIT[key] && schema.type === 'boolean' ? EXPLICIT[key] : schema.xml && schema.xml.name;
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

// The spec gives the POST variant of a list operation the same operationId as the GET one plus a numeric suffix, which the generator turns into `listPersons1`.
function renamePostOperations(spec) {
  for (const methods of Object.values(spec.paths || {})) {
    const operation = methods.post;
    const match = operation && /^list(.+)_\d+$/.exec(operation.operationId || '');
    if (match) {
      operation.operationId = `query${match[1]}`;
    }
  }
}

function transformSpec(spec) {
  const result = JSON.parse(JSON.stringify(spec));
  renamePostOperations(result);
  let count = 0;
  for (const [name, definition] of Object.entries(result.definitions || {})) {
    count += renameProperties(name, definition);
  }
  return { spec: result, count };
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
  const { spec, count } = transformSpec(JSON.parse(JSON.stringify(original)));
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'spec.json'), JSON.stringify(original, null, 2));
  fs.writeFileSync(path.join(output, 'spec.transformed.json'), JSON.stringify(spec, null, 2));
  console.log(`Downloaded ${url} and renamed ${count} properties to their JSON names`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { transformSpec };
