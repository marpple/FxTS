import { isAsyncIterable } from "../_internal/utils";
import identity from "../identity";
import type { Reject, Resolve } from "../types/Utils";
import { Concurrent, type ConcurrentArg } from "./concurrent";
import map from "./map";

type Item<T> = {
  fail?: unknown;
  success:
    | { value: undefined; done: true } // done
    | { value: T; done: false };
};

/**
 * Ensures consistency in the level of concurrency based on the given number of concurrent tasks.
 *
 * @example
 * ```ts
 * await pipe(
 *   [1, 2, 3, 4, 5, 6],
 *   toAsync,
 *   map((a) => delay(100 * a, a)),
 *   concurrentPool(3),
 *   each(console.log), // log 1, 2, 3, 4, 5, 6
 * ); // 0.9 seconds
 * ```
 */
function concurrentPool<A>(
  length: number,
  iterable: AsyncIterable<A>,
): AsyncIterableIterator<A>;

function concurrentPool<A>(
  length: number,
  iterable?: AsyncIterable<A>,
): (iterable: AsyncIterable<A>) => AsyncIterableIterator<A>;

function concurrentPool<A>(
  length: number,
  iterable?: AsyncIterable<A>,
):
  | AsyncIterableIterator<A>
  | ((iterable: AsyncIterable<A>) => AsyncIterableIterator<A>) {
  if (iterable === undefined) {
    return (iterable) => {
      return concurrentPool(length, iterable);
    };
  }

  if (!Number.isFinite(length) || length <= 0) {
    throw new RangeError("'length' must be positive integer");
  }
  if (!isAsyncIterable(iterable)) {
    throw new TypeError("'iterable' must be type of AsyncIterable");
  }

  if (length === 1) {
    return map(identity, iterable);
  }

  let fillId = 1;
  let consumeId = 1;
  let idleWorkers = length;

  const consumer: [Resolve<A>, Reject, number][] = [];
  const itemMap: Map<number, Item<A>> = new Map();
  const iterator: AsyncIterator<A, unknown, ConcurrentArg> =
    iterable[Symbol.asyncIterator]();

  let finished = false;
  let prev = Promise.resolve();

  async function fetchNextItem() {
    if (idleWorkers <= 0 || finished) {
      return;
    }
    // While a consumer is waiting, keep the pool saturated regardless of the
    // buffer (order-preserving pools must buffer past a slow head item, as
    // p-map does). Only when nobody is waiting is prefetch capped at the
    // pool size, so a slow consumer cannot grow the buffer unboundedly.
    if (consumer.length === 0 && itemMap.size >= idleWorkers) {
      return;
    }

    idleWorkers--;
    const id = fillId++;
    fillId = fillId % Number.MAX_SAFE_INTEGER;
    try {
      const item = {
        success: await iterator.next(Concurrent.of(length)),
      } as Item<A>;
      idleWorkers++;

      itemMap.set(id, item);
      chainItem(item);
    } catch (error) {
      idleWorkers++;
      finished = true;

      const item = {
        success: { done: false },
        fail: error,
      } as Item<A>;

      itemMap.set(id, item);
      chainItem(item);
    }
  }

  function chainItem(item: Item<A>) {
    prev = prev.then(() => item).then(pullItem);
    return item;
  }

  function doneQueue() {
    while (consumer.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const [resolve] = consumer.shift()!;
      resolve({
        value: undefined,
        done: true,
      });
    }
  }

  function deliverFromBuffer() {
    while (consumer.length > 0) {
      const id = consumer[0][2];
      if (!itemMap.has(id)) {
        break;
      }
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const [resolve, reject] = consumer.shift()!;
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const value = itemMap.get(id)!;
      itemMap.delete(id);
      if (value.fail) {
        reject(value.fail);
        doneQueue();
      } else {
        resolve(value.success);
      }
    }
  }

  async function pullItem(item: Item<A>): Promise<void> {
    deliverFromBuffer();

    if (!item.success.done && consumer.length > 0) {
      fetchNextItem();
    }
  }

  async function processQueue() {
    if (idleWorkers == 0) {
      return;
    }

    return Promise.all(
      Array.from({ length: idleWorkers }, () => fetchNextItem()),
    );
  }

  function slide() {
    // After a failure, once nothing is in flight and the buffer is drained,
    // remaining consumers can only ever receive `done`.
    if (finished && idleWorkers === length && itemMap.size === 0) {
      doneQueue();
    } else {
      processQueue();
    }
  }

  return {
    [Symbol.asyncIterator]() {
      return this;
    },
    async next() {
      return new Promise((resolve, reject) => {
        const id = consumeId++;
        consumeId = consumeId % Number.MAX_SAFE_INTEGER;
        const task: [Resolve<A>, Reject, number] = [resolve, reject, id];

        consumer.push(task);
        // Serve already-buffered results immediately - delivery must not
        // depend on a future fetch settling.
        deliverFromBuffer();
        slide();
      });
    },
  } as AsyncIterableIterator<A>;
}

export default concurrentPool;
