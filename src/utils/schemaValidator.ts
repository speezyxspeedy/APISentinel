import { SchemaValidationError, SchemaValidationResult } from '../types/sentinel';

type JsonSchemaNode = {
  type?: string | string[];
  required?: string[];
  properties?: Record<string, JsonSchemaNode>;
  additionalProperties?: boolean | JsonSchemaNode;
  items?: JsonSchemaNode | JsonSchemaNode[];
  enum?: unknown[];
  const?: unknown;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minItems?: number;
  maxItems?: number;
  nullable?: boolean;
  format?: string;
};

function getJsonType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function matchesType(value: unknown, expectedType: string): boolean {
  if (expectedType === 'integer') {
    return typeof value === 'number' && Number.isInteger(value);
  }
  if (expectedType === 'number') {
    return typeof value === 'number' && !Number.isNaN(value);
  }
  if (expectedType === 'array') {
    return Array.isArray(value);
  }
  if (expectedType === 'null') {
    return value === null;
  }
  if (expectedType === 'object') {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
  return typeof value === expectedType;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }
  if (typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const keysA = Object.keys(a as Record<string, unknown>);
    const keysB = Object.keys(b as Record<string, unknown>);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) =>
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])
    );
  }
  return false;
}

function validateFormat(value: string, format: string): boolean {
  switch (format) {
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    case 'uri':
    case 'url':
      try {
        const parsed = new URL(value);
        return Boolean(parsed.protocol);
      } catch {
        return false;
      }
    case 'date-time':
      return !Number.isNaN(Date.parse(value)) && value.includes('T');
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(value);
    case 'uuid':
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    case 'ipv4':
      return /^((25[0-5]|(2[0-4]|1\d|[1-9]|)\d)\.?\b){4}$/.test(value);
    default:
      return true;
  }
}

export function validateJsonAgainstSchema(jsonText: string, schemaText: string): SchemaValidationResult {
  let data: unknown;
  let schema: JsonSchemaNode;

  try {
    data = JSON.parse(jsonText);
  } catch (err) {
    return {
      valid: false,
      errors: [],
      checkedNodes: 0,
      parseError: `Invalid response JSON: ${err instanceof Error ? err.message : 'Unable to parse JSON.'}`,
    };
  }

  try {
    const parsedSchema = JSON.parse(schemaText);
    if (typeof parsedSchema !== 'object' || parsedSchema === null || Array.isArray(parsedSchema)) {
      return {
        valid: false,
        errors: [],
        checkedNodes: 0,
        schemaError: 'JSON Schema root must be a JSON object.',
      };
    }
    schema = parsedSchema as JsonSchemaNode;
  } catch (err) {
    return {
      valid: false,
      errors: [],
      checkedNodes: 0,
      schemaError: `Invalid JSON Schema: ${err instanceof Error ? err.message : 'Unable to parse schema.'}`,
    };
  }

  const errors: SchemaValidationError[] = [];
  let checkedNodes = 0;

  function validateNode(value: unknown, node: JsonSchemaNode, path: string): void {
    checkedNodes += 1;

    // Handle nullable
    if (value === null && node.nullable === true) {
      return;
    }

    // Type check
    if (node.type !== undefined) {
      const allowedTypes = Array.isArray(node.type) ? node.type : [node.type];
      const matchesAny = allowedTypes.some((t) => matchesType(value, t));
      if (!matchesAny) {
        const actualType = getJsonType(value);
        errors.push({
          path,
          keyword: 'type',
          expected: allowedTypes.join(' | '),
          actual: actualType,
          message: `Expected type "${allowedTypes.join(' | ')}", but received "${actualType}".`,
        });
        return; // Avoid cascading child errors on wrong type
      }
    }

    // Const check
    if (node.const !== undefined && !deepEqual(value, node.const)) {
      errors.push({
        path,
        keyword: 'const',
        expected: JSON.stringify(node.const),
        actual: JSON.stringify(value),
        message: `Value must equal ${JSON.stringify(node.const)}.`,
      });
    }

    // Enum check
    if (Array.isArray(node.enum)) {
      const allowed = node.enum.some((entry) => deepEqual(value, entry));
      if (!allowed) {
        errors.push({
          path,
          keyword: 'enum',
          expected: node.enum.map((v) => JSON.stringify(v)).join(', '),
          actual: JSON.stringify(value),
          message: `Value ${JSON.stringify(value)} is not in allowed enum [${node.enum
            .map((v) => JSON.stringify(v))
            .join(', ')}].`,
        });
      }
    }

    // String constraints
    if (typeof value === 'string') {
      if (typeof node.minLength === 'number' && value.length < node.minLength) {
        errors.push({
          path,
          keyword: 'minLength',
          expected: `>= ${node.minLength} chars`,
          actual: `${value.length} chars`,
          message: `String length ${value.length} is shorter than minLength (${node.minLength}).`,
        });
      }
      if (typeof node.maxLength === 'number' && value.length > node.maxLength) {
        errors.push({
          path,
          keyword: 'maxLength',
          expected: `<= ${node.maxLength} chars`,
          actual: `${value.length} chars`,
          message: `String length ${value.length} exceeds maxLength (${node.maxLength}).`,
        });
      }
      if (typeof node.pattern === 'string') {
        try {
          const regex = new RegExp(node.pattern);
          if (!regex.test(value)) {
            errors.push({
              path,
              keyword: 'pattern',
              expected: node.pattern,
              actual: value,
              message: `String does not match required pattern /${node.pattern}/.`,
            });
          }
        } catch {
          errors.push({
            path,
            keyword: 'pattern',
            message: `Invalid regex pattern "${node.pattern}" in schema.`,
          });
        }
      }
      if (typeof node.format === 'string' && !validateFormat(value, node.format)) {
        errors.push({
          path,
          keyword: 'format',
          expected: node.format,
          actual: value,
          message: `Value "${value}" does not match expected "${node.format}" format.`,
        });
      }
    }

    // Number constraints
    if (typeof value === 'number') {
      if (typeof node.minimum === 'number' && value < node.minimum) {
        errors.push({
          path,
          keyword: 'minimum',
          expected: `>= ${node.minimum}`,
          actual: String(value),
          message: `Value ${value} is less than minimum (${node.minimum}).`,
        });
      }
      if (typeof node.maximum === 'number' && value > node.maximum) {
        errors.push({
          path,
          keyword: 'maximum',
          expected: `<= ${node.maximum}`,
          actual: String(value),
          message: `Value ${value} exceeds maximum (${node.maximum}).`,
        });
      }
      if (typeof node.exclusiveMinimum === 'number' && value <= node.exclusiveMinimum) {
        errors.push({
          path,
          keyword: 'exclusiveMinimum',
          expected: `> ${node.exclusiveMinimum}`,
          actual: String(value),
          message: `Value ${value} must be greater than ${node.exclusiveMinimum}.`,
        });
      }
      if (typeof node.exclusiveMaximum === 'number' && value >= node.exclusiveMaximum) {
        errors.push({
          path,
          keyword: 'exclusiveMaximum',
          expected: `< ${node.exclusiveMaximum}`,
          actual: String(value),
          message: `Value ${value} must be less than ${node.exclusiveMaximum}.`,
        });
      }
    }

    // Object constraints
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;

      if (Array.isArray(node.required)) {
        for (const reqKey of node.required) {
          if (!(reqKey in obj) || obj[reqKey] === undefined) {
            errors.push({
              path: `${path}.${reqKey}`,
              keyword: 'required',
              expected: 'present',
              actual: 'missing',
              message: `Missing required property "${reqKey}".`,
            });
          }
        }
      }

      if (node.properties && typeof node.properties === 'object') {
        for (const [propKey, propSchema] of Object.entries(node.properties)) {
          if (propKey in obj) {
            validateNode(obj[propKey], propSchema, `${path}.${propKey}`);
          }
        }
      }

      if (node.additionalProperties === false && node.properties) {
        const allowedKeys = new Set(Object.keys(node.properties));
        for (const key of Object.keys(obj)) {
          if (!allowedKeys.has(key)) {
            errors.push({
              path: `${path}.${key}`,
              keyword: 'additionalProperties',
              expected: 'no extra properties',
              actual: key,
              message: `Unexpected additional property "${key}" is not allowed by schema.`,
            });
          }
        }
      } else if (
        typeof node.additionalProperties === 'object' &&
        node.additionalProperties !== null &&
        node.properties
      ) {
        const declared = new Set(Object.keys(node.properties));
        for (const [key, propVal] of Object.entries(obj)) {
          if (!declared.has(key)) {
            validateNode(propVal, node.additionalProperties, `${path}.${key}`);
          }
        }
      }
    }

    // Array constraints
    if (Array.isArray(value)) {
      if (typeof node.minItems === 'number' && value.length < node.minItems) {
        errors.push({
          path,
          keyword: 'minItems',
          expected: `>= ${node.minItems} items`,
          actual: `${value.length} items`,
          message: `Array has ${value.length} items, fewer than minItems (${node.minItems}).`,
        });
      }
      if (typeof node.maxItems === 'number' && value.length > node.maxItems) {
        errors.push({
          path,
          keyword: 'maxItems',
          expected: `<= ${node.maxItems} items`,
          actual: `${value.length} items`,
          message: `Array has ${value.length} items, more than maxItems (${node.maxItems}).`,
        });
      }
      if (node.items) {
        if (Array.isArray(node.items)) {
          node.items.forEach((tupleSchema, idx) => {
            if (idx < value.length) {
              validateNode(value[idx], tupleSchema, `${path}[${idx}]`);
            }
          });
        } else {
          value.forEach((item, idx) => {
            validateNode(item, node.items as JsonSchemaNode, `${path}[${idx}]`);
          });
        }
      }
    }
  }

  validateNode(data, schema, '$');

  return {
    valid: errors.length === 0,
    errors,
    checkedNodes,
  };
}

export function generateSchemaFromJson(sample: unknown): Record<string, unknown> {
  if (sample === null) {
    return { type: 'null' };
  }
  if (Array.isArray(sample)) {
    return {
      type: 'array',
      items: sample.length > 0 ? generateSchemaFromJson(sample[0]) : {},
    };
  }
  if (typeof sample === 'object') {
    const obj = sample as Record<string, unknown>;
    const properties: Record<string, unknown> = {};
    const required = Object.keys(obj);
    for (const [k, v] of Object.entries(obj)) {
      properties[k] = generateSchemaFromJson(v);
    }
    return {
      type: 'object',
      required,
      properties,
    };
  }
  if (typeof sample === 'number') {
    return { type: Number.isInteger(sample) ? 'integer' : 'number' };
  }
  return { type: typeof sample };
}
