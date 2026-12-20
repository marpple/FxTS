import { isAsyncIterable } from "../_internal/utils";
import type { Reject, Resolve } from "../types/Utils";

export class Concurrent {
  length: number;

  constructor(length: number) {
    this.length = length;
  }

  static of(length: number) {
    return new Concurrent(length);
  }
}

export const isConcurrent = (concurrent: unknown): concurrent is Concurrent => {
  return concurrent instanceof Concurrent;
};

/**
 * The concurrency signal that lazy operators thread *backwards* through the
 * iterator protocol's `next(value)` argument — i.e. the generator's `TNext`
 * slot. A `Concurrent` instance turns on concurrent evaluation for the
 * upstream chain; `undefined` means sequential.
 *
 * Use this as the third type argument of `AsyncIterator`/`AsyncIterableIterator`
 * for the upstream iterator an operator pulls from, so the marker can be
 * forwarded without `as any`.
 */
export type ConcurrentArg = Concurrent | undefined;

/**
 * Concurrent is used to balance the load of multiple asynchronous requests.
 * The first argument receives a number that controls the number of loads, and the second argument is an AsyncIterable.
 * See {@link https://fxts.dev/api/toAsync | toAsync} to create an AsyncIterable .
 *
 * @example
 * ```ts
 * await pipe(
 *   [1, 2, 3, 4, 5, 6],
 *   toAsync,
 *   map((a) => delay(1000, a)),
 *   concurrent(3),
 *   each(console.log), // log 1, 2, 3, 4, 5, 6
 * ); // 2 seconds
 *
 * // evaluation
 * //              ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐
 * //              │  1  │──│  2  │──│  3  │──│  4  │──│  5  │──│  6  │
 * //              └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘
 * //      map        │        │        │        │        │        │
 * // concurrent(3)  (1)      (1)      (1)      (2)      (2)      (2)
 * //                 │        │        │        │        │        │
 * //                 ▼        ▼        ▼        ▼        ▼        ▼
 *
 * await pipe(
 *   [1, 2, 3, 4, 5, 6],
 *   toAsync,
 *   map((a) => delay(1000, a)),
 *   each(console.log), // log 1, 2, 3, 4, 5, 6
 * ); // 6 seconds
 *
 * // evaluation
 * //              ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐
 * //              │  1  │──│  2  │──│  3  │──│  4  │──│  5  │──│  6  │
 * //              └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘
 * //      map        │        │        │        │        │        │
 * //                (1)      (2)      (3)      (4)      (5)      (6)
 * //                 │        │        │        │        │        │
 * //                 ▼        ▼        ▼        ▼        ▼        ▼
 * ```
 *
 * {@link https://codesandbox.io/s/fxts-concurrent-4x58c | Try It}
 *
 * see {@link https://fxts.dev/api/pipe | pipe}, {@link https://fxts.dev/api/toAsync | toAsync}, {@link https://fxts.dev/api/toArray | toArray}
 * {@link https://fxts.dev/api/each | each}, {@link https://fxts.dev/api/map | map}
 */
function concurrent<A>(
  length: number,
  iterable: AsyncIterable<A>,
): AsyncIterableIterator<A>;

function concurrent<A>(
  length: number,
  iterable?: AsyncIterable<A>,
): (iterable: AsyncIterable<A>) => AsyncIterableIterator<A>;

function concurrent<A>(
  length: number,
  iterable?: AsyncIterable<A>,
):
  | AsyncIterableIterator<A>
  | ((iterable: AsyncIterable<A>) => AsyncIterableIterator<A>) {
  if (iterable === undefined) {
    return (iterable) => {
      return concurrent(length, iterable);
    };
  }

  if (!Number.isFinite(length) || length <= 0) {
    throw new RangeError("'length' must be positive integer");
  }

  if (!isAsyncIterable(iterable)) {
    throw new TypeError("'iterable' must be type of AsyncIterable");
  }

  const iterator: AsyncIterator<A, unknown, ConcurrentArg> =
    iterable[Symbol.asyncIterator]();
  const buffer: PromiseSettledResult<IteratorResult<A>>[] = [];
  let prev = Promise.resolve();
  let nextCallCount = 0;
  let resolvedItemCount = 0;
  let finished = false;
  let pending = false;
  const settlementQueue: [Resolve<A>, Reject][] = [];

  const consumeBuffer = () => {
    while (buffer.length > 0 && nextCallCount > resolvedItemCount) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const p = buffer.shift()!;
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const [resolve, reject] = settlementQueue.shift()!;
      if (p.status === "fulfilled") {
        resolvedItemCount++;
        resolve(p.value);
        if (p.value.done) {
          finished = true;
          // The source ended before every concurrent next() got a result.
          // Settle the remaining waiters as done instead of leaving them pending.
          while (settlementQueue.length > 0) {
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            const [resolve] = settlementQueue.shift()!;
            resolve({ value: undefined, done: true });
          }
          buffer.length = 0;
          break;
        }
      } else {
        reject(p.reason);
        finished = true;
        // Remaining waiters can never receive a value - settle them as done
        // instead of leaving their promises pending forever.
        while (settlementQueue.length > 0) {
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          const [resolve] = settlementQueue.shift()!;
          resolve({ value: undefined, done: true });
        }
        buffer.length = 0;
        break;
      }
    }
  };

  const fillBuffer = () => {
    if (pending) {
      prev = prev.then(
        () =>
          void (!finished && nextCallCount > resolvedItemCount && fillBuffer()),
      );
    } else {
      const nextItems = Promise.allSettled(
        Array.from({ length }, () => iterator.next(Concurrent.of(length))),
      );
      pending = true;
      prev = prev
        .then(() => nextItems)
        .then((nextItems) => {
          buffer.push(...nextItems);
          pending = false;
          recur();
        });
    }
  };

  function recur() {
    if (finished || nextCallCount === resolvedItemCount) {
      return;
    } else if (buffer.length > 0) {
      consumeBuffer();
    } else {
      fillBuffer();
    }
  }

  return {
    [Symbol.asyncIterator]() {
      return this;
    },
    next() {
      nextCallCount++;
      if (finished) {
        // next() must return a Promise to satisfy the AsyncIterator protocol
        return Promise.resolve({ done: true, value: undefined });
      }
      return new Promise((resolve, reject) => {
        settlementQueue.push([resolve, reject]);
        recur();
      });
    },
  } as AsyncIterableIterator<A>;
}

export default concurrent;
