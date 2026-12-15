/** Deep copy for plain game data (objects, arrays, strings, numbers, booleans, null). */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
