import { isAsyncIterable, isIterable } from "../_internal/utils";
import type ReturnIterableIteratorType from "../types/ReturnIterableIteratorType";
import concurrent, {
  isConcurrent,
  type Concurrent,
  type ConcurrentArg,
} from "./concurrent";

function* sync(sep: string, iterable: Iterable<string>) {
  if (typeof iterable === "string") {
    if (sep === "") {
      return yield* iterable;
    }
    if (iterable.length === 0) {
      return;
    }
    let from = 0;
    let at = iterable.indexOf(sep);
    while (at !== -1) {
      yield iterable.slice(from, at);
      from = at + sep.length;
      at = iterable.indexOf(sep, from);
    }
    yield iterable.slice(from);
    return;
  }

  if (sep === "") {
    for (const str of iterable) {
      yield* str;
    }
    return;
  }

  let acc = "";
  let rest = ""; // could be the start of a separator, so it is checked again
  let found = false;
  for (const str of iterable) {
    rest += str;
    let from = 0;
    let at = rest.indexOf(sep);
    while (at !== -1) {
      found = true;
      yield acc + rest.slice(from, at);
      acc = "";
      from = at + sep.length;
      at = rest.indexOf(sep, from);
    }
    const end = Math.max(rest.length - sep.length + 1, from);
    acc += rest.slice(from, end);
    rest = rest.slice(end);
  }

  acc += rest;
  if (found || acc.length > 0) {
    yield acc;
  }
}

async function* asyncSequential(sep: string, iterable: AsyncIterable<string>) {
  if (sep === "") {
    for await (const str of iterable) {
      for (const chr of str) {
        yield chr;
      }
    }
    return;
  }

  let acc = "";
  let rest = ""; // could be the start of a separator, so it is checked again
  let found = false;
  for await (const str of iterable) {
    rest += str;
    let from = 0;
    let at = rest.indexOf(sep);
    while (at !== -1) {
      found = true;
      yield acc + rest.slice(from, at);
      acc = "";
      from = at + sep.length;
      at = rest.indexOf(sep, from);
    }
    const end = Math.max(rest.length - sep.length + 1, from);
    acc += rest.slice(from, end);
    rest = rest.slice(end);
  }

  acc += rest;
  if (found || acc.length > 0) {
    yield acc;
  }
}

function async(
  sep: string,
  iterable: AsyncIterable<string>,
): AsyncIterableIterator<string> {
  let _iterator: AsyncIterator<string, unknown, ConcurrentArg>;
  return {
    async next(_concurrent?: Concurrent) {
      if (_iterator === undefined) {
        _iterator = isConcurrent(_concurrent)
          ? asyncSequential(sep, concurrent(_concurrent.length, iterable))
          : asyncSequential(sep, iterable);
      }
      return _iterator.next(_concurrent);
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}

/**
 * Splits string by separator.
 *
 * @example
 * ```ts
 * const iter = split(',', '1,2,3,4');
 * iter.next(); // 1
 * iter.next(); // 2
 * iter.next(); // 3
 * iter.next(); // 4
 * iter.next(); // undefined
 *
 * // with pipe
 * pipe(
 *  "1,2,3,4,5",
 *  split(','),
 *  toArray,
 * ); // ["1", "2", "3", "4", "5"]
 * ```
 *
 * see {@link https://fxts.dev/api/pipe | pipe}, {@link https://fxts.dev/api/toArray | toArray}
 */
function split(
  sep: string,
  iterable: Iterable<string>,
): IterableIterator<string>;

function split(
  sep: string,
  iterable: AsyncIterable<string>,
): AsyncIterableIterator<string>;

function split<A extends Iterable<string> | AsyncIterable<string>>(
  sep: string,
): (iterable: A) => ReturnIterableIteratorType<A, string>;

function split<A extends Iterable<string> | AsyncIterable<string>>(
  sep: string,
  iterable?: A,
):
  | IterableIterator<string>
  | AsyncIterableIterator<string>
  | ((iterable: A) => ReturnIterableIteratorType<A, string>) {
  if (iterable === undefined) {
    return (iterable: A): ReturnIterableIteratorType<A, string> => {
      return split(sep, iterable as any) as ReturnIterableIteratorType<
        A,
        string
      >;
    };
  }

  if (isIterable<string>(iterable)) {
    return sync(sep, iterable);
  }

  if (isAsyncIterable<string>(iterable)) {
    return async(sep, iterable);
  }

  throw new TypeError("'iterable' must be type of Iterable or AsyncIterable");
}

export default split;
