import { isAsyncIterable, isIterable } from "./_internal/utils";

type ReturnJoinType<T extends Iterable<unknown> | AsyncIterable<unknown>> =
  T extends Iterable<unknown>
    ? string
    : T extends AsyncIterable<unknown>
    ? Promise<string>
    : never;

const toStr = (item: unknown) => (item == null ? "" : `${item}`);

function sync<A>(sep: string, iterable: Iterable<A>) {
  let res = "";
  let isFirst = true;
  for (const item of iterable) {
    res += isFirst ? toStr(item) : `${sep}${toStr(item)}`;
    isFirst = false;
  }
  return res;
}

async function async<A>(sep: string, iterable: AsyncIterable<A>) {
  let res = "";
  let isFirst = true;
  for await (const item of iterable) {
    res += isFirst ? toStr(item) : `${sep}${toStr(item)}`;
    isFirst = false;
  }
  return res;
}

/**
 * Returns all elements in the given iterable into a string separated by separator.
 * Like `Array.prototype.join`, `null` and `undefined` elements become empty strings.
 *
 * @example
 * ```ts
 * const joined = join('~', ['a', 'b', 'c']); // 'a~b~c'
 *
 * // with pipe
 * pipe(
 *  [1, 2, 3, 4],
 *  map(a => a + 10),
 *  filter(a => a % 2 === 0)
 *  join('-'),
 * ); // '12-14'
 *
 * await pipe(
 *  Promise.resolve([1, 2, 3, 4]),
 *  join('-'),
 * ); // '1-2-3-4'
 *
 * // with toAsync
 * await pipe(
 *  [Promise.resolve(1), Promise.resolve(2), Promise.resolve(3), Promise.resolve(4)],
 *  toAsync,
 *  join('-'),
 * ); // '1-2-3-4'
 * ```
 */
function join<A extends readonly []>(sep: string, iterable: A): "";

function join<A>(sep: string, iterable: Iterable<A>): string;

function join<A>(sep: string, iterable: AsyncIterable<A>): Promise<string>;

function join<A extends Iterable<unknown> | AsyncIterable<unknown>>(
  sep: string,
): (iterable: A) => ReturnJoinType<A>;

function join<A extends Iterable<unknown> | AsyncIterable<unknown>>(
  sep: string,
  iterable?: A,
): string | Promise<string> | ((iterable: A) => ReturnJoinType<A>) {
  if (iterable === undefined) {
    return (iterable: A): ReturnJoinType<A> => {
      return join(sep, iterable as any) as ReturnJoinType<A>;
    };
  }

  if (Array.isArray(iterable) && iterable.length === 0) return "";

  if (isIterable(iterable)) {
    return sync(sep, iterable);
  }

  if (isAsyncIterable(iterable)) {
    return async(sep, iterable);
  }

  throw new TypeError("'iterable' must be type of Iterable or AsyncIterable");
}

export default join;
