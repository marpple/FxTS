import { AsyncFunctionException } from "./_internal/error";
import {
  hasOwn,
  isAsyncIterable,
  isIterable,
  isPromise,
  setOwn,
} from "./_internal/utils";
import reduce from "./reduce";
import type IterableInfer from "./types/IterableInfer";
import type Key from "./types/Key";
import type ReturnValueType from "./types/ReturnValueType";

function incSel<B extends Key>(parent: { [K in B]: number }, k: B) {
  if (hasOwn(parent, k)) {
    parent[k]++;
  } else {
    setOwn(parent, k, 1);
  }
  return parent;
}

/**
 * Returns a count for the number of objects in each group.
 * Similar to groupBy, but instead of returning a list of values,
 * it returns a count for the number of values in that group.
 *
 * @example
 * ```ts
 * const given = [
 *   { category: "clothes", desc: "good" },
 *   { category: "pants", desc: "bad" },
 *   { category: "shoes", desc: "not bad" },
 *   { category: "shoes", desc: "great" },
 *   { category: "pants", desc: "good" },
 * ];
 *
 * countBy((a) => a.category, given);
 * //{
 * //  clothes: 1,
 * //  pants: 2,
 * //  shoes: 2,
 * // };
 * ```
 *
 * {@link https://codesandbox.io/s/fxts-countby-09t7z | Try It}
 */

function countBy<const A, B extends Key>(
  f: (a: A) => B,
  iterable: Iterable<A>,
): { [K in B]: number };

function countBy<const A, B extends Key>(
  f: (a: A) => B | Promise<B>,
  iterable: AsyncIterable<A>,
): Promise<{ [K in B]: number }>;

function countBy<
  const A extends Iterable<unknown> | AsyncIterable<unknown>,
  B extends Key,
>(
  f: (a: IterableInfer<A>) => B | Promise<B>,
): (iterable: A) => ReturnValueType<A, { [K in B]: number }>;

function countBy<
  const A extends Iterable<unknown> | AsyncIterable<unknown>,
  B extends Key,
>(
  f: (a: IterableInfer<A>) => B | Promise<B>,
  iterable?: A,
):
  | { [K in B]: number }
  | Promise<{ [K in B]: number }>
  | ((iterable: A) => ReturnValueType<A, { [K in B]: number }>) {
  if (iterable === undefined) {
    return (iterable: A): ReturnValueType<A, { [K in B]: number }> => {
      return countBy(f, iterable as any) as ReturnValueType<
        A,
        { [K in B]: number }
      >;
    };
  }

  const obj = {} as { [K in B]: number };

  if (isIterable<IterableInfer<A>>(iterable)) {
    return reduce(
      (group, a) => {
        const key = f(a);
        if (isPromise(key)) {
          throw new AsyncFunctionException();
        }
        return incSel(group, key);
      },
      obj,
      iterable,
    );
  }

  if (isAsyncIterable<IterableInfer<A>>(iterable)) {
    return reduce(
      async (group, a) => {
        const key = await f(a);
        return incSel(group, key);
      },
      obj,
      iterable,
    );
  }

  throw new TypeError("'iterable' must be type of Iterable or AsyncIterable");
}

export default countBy;
