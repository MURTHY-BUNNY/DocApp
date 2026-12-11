import spec from '../docs/openapi.js';

const pathCount = Object.keys(spec.paths).length;
const tagCount = spec.tags.length;
const schemaCount = Object.keys(spec.components.schemas).length;

console.log(`OpenAPI version : ${spec.openapi}`);
console.log(`Paths           : ${pathCount}`);
console.log(`Tags            : ${tagCount}`);
console.log(`Schemas         : ${schemaCount}`);
console.log(`Security scheme : ${Object.keys(spec.components.securitySchemes).join(', ')}`);

// Verify every path uses valid HTTP methods
const VALID_METHODS = new Set(['get','post','put','patch','delete','options','head']);
let errors = 0;
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const method of Object.keys(methods)) {
    if (!VALID_METHODS.has(method)) {
      console.error(`Invalid method "${method}" on ${path}`);
      errors++;
    }
    const op = methods[method];
    if (!op.operationId) {
      console.error(`Missing operationId on ${method.toUpperCase()} ${path}`);
      errors++;
    }
    if (!op.tags?.length) {
      console.error(`Missing tag on ${method.toUpperCase()} ${path}`);
      errors++;
    }
  }
}

// Check for duplicate operationIds
const seen = new Set();
for (const methods of Object.values(spec.paths)) {
  for (const op of Object.values(methods)) {
    if (op.operationId) {
      if (seen.has(op.operationId)) {
        console.error(`Duplicate operationId: ${op.operationId}`);
        errors++;
      }
      seen.add(op.operationId);
    }
  }
}

if (errors === 0) {
  console.log('\nSpec validation PASSED – no errors found.');
} else {
  console.error(`\nSpec validation FAILED – ${errors} error(s) found.`);
  process.exit(1);
}
