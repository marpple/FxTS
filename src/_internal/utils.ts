import type { Iter } from "../types/Utils";

export function isIterable<T = unknown>(
  a: Iter<T> | unknown,
): a is Iterable<T> {
  return typeof (a as any)?.[Symbol.iterator] === "function";
}

export function isAsyncIterable<T = unknown>(
  a: Iter<T> | unknown,
): a is AsyncIterable<T> {
  return typeof (a as any)?.[Symbol.asyncIterator] === "function";
}

export function isIterator<T = unknown>(
  a: Iter<T> | unknown,
): a is Iterator<T> | Iterator<Promise<T>> | AsyncIterator<T> {
  return typeof (a as any)?.next === "function";
}

export function toIterator<T>(iterable: Iterable<T>): Iterator<T>;
export function toIterator<T>(iterable: AsyncIterable<T>): AsyncIterator<T>;
export function toIterator<T>(iterable: Iterable<T> | AsyncIterable<T>) {
  if (isIterable(iterable)) {
    return iterable[Symbol.iterator]();
  }
  if (isAsyncIterable(iterable)) {
    return iterable[Symbol.asyncIterator]();
  }
  throw new TypeError(
    "toIterator: iterable must be type of Iterable or AsyncIterable",
  );
}

// eslint-disable-next-line @typescript-eslint/no-empty-function
export const empty = function* () {};

// eslint-disable-next-line @typescript-eslint/no-empty-function
export const asyncEmpty = async function* () {};

export const isNotNullable = <T>(a: T): a is NonNullable<T> =>
  a !== null && a !== undefined;

export const isPromise = <T>(a: Promise<T> | T): a is Promise<T> => {
  if (a instanceof Promise) {
    return true;
  }

  if (
    a !== null &&
    typeof a === "object" &&
    typeof (a as any).then === "function" &&
    typeof (a as any).catch === "function"
  ) {
    return true;
  }

  return false;
};

export const hasOwn = (obj: object, key: PropertyKey): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key);

/**
 * Sets an own property of `obj`. Unlike an assignment, this also works for the
 * key `__proto__`, which would otherwise change the prototype.
 */
export const setOwn = (obj: object, key: PropertyKey, value: unknown): void => {
  if (key === "__proto__") {
    Object.defineProperty(obj, key, {
      value,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  } else {
    (obj as Record<PropertyKey, unknown>)[key] = value;
  }
};
