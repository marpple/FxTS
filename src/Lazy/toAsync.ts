import { isPromise } from "../_internal/utils";

/**
 * Converts an `Iterable` to an `AsyncIterable`. It awaits each Promise value
 * as the iterable is consumed.
 *
 * When filtering a synchronous `Iterable` with an async predicate, call
 * `toAsync` first so `filter` can await the result.
 *
 * @example
 * ```ts
 * let acc = 0;
 * for await (const item of toAsync([1, 2, 3, 4, 5])) {
 *   acc += item;
 * }
 * // acc: 15
 *
 * // map receives the resolved numbers.
 * await pipe(
 *   [Promise.resolve(1), Promise.resolve(2), Promise.resolve(3)],
 *   toAsync,
 *   map((value) => value + 10),
 *   toArray,
 * ); // [11, 12, 13]
 *
 * // filter awaits the predicate for each number.
 * await pipe(
 *   [1, 2, 3],
 *   toAsync,
 *   filter(async (value) => value > 1),
 *   toArray,
 * ); // [2, 3]
 * ```
 *
 * {@link https://codesandbox.io/s/fxts-toasync-00nxr | Try It}
 *
 * see {@link https://fxts.dev/api/pipe | pipe}, {@link https://fxts.dev/api/toAsync | toAsync},
 * {@link https://fxts.dev/api/toArray | toArray}
 */
function toAsync<T>(iter: Iterable<T | Promise<T>>): AsyncIterableIterator<T> {
  const iterator = iter[Symbol.iterator]();
  return {
    async next() {
      const { value, done } = iterator.next();
      if (isPromise(value)) {
        return value.then((value) => ({ done, value }));
      } else {
        return { done, value };
      }
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}

export default toAsync;
