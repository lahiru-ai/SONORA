export function assertPositiveInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(`Invalid ${fieldName}: expected positive integer.`);
  }
  return value;
}

export function assertString(value: unknown, fieldName: string, maxLength = 5000): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid ${fieldName}: expected string.`);
  }
  if (value.length > maxLength) {
    throw new Error(`Invalid ${fieldName}: exceeds maximum length of ${maxLength}.`);
  }
  return value;
}

export function assertOptionalString(value: unknown, fieldName: string, maxLength = 5000): string | undefined {
  if (value === undefined || value === null) return undefined;
  return assertString(value, fieldName, maxLength);
}

export function assertBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid ${fieldName}: expected boolean.`);
  }
  return value;
}

export function assertIntArray(value: unknown, fieldName: string): number[] {
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'number' && Number.isInteger(v) && v > 0)) {
    throw new Error(`Invalid ${fieldName}: expected array of positive integers.`);
  }
  return value;
}

export function assertPlainObject(value: unknown, fieldName: string): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Invalid ${fieldName}: expected object.`);
  }
  return value as Record<string, any>;
}
