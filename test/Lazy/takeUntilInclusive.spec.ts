import { AsyncFunctionException } from "../../src/_internal/error";
import {
  concurrent,
  delay,
  filter,
  fx,
  map,
  peek,
  pipe,
  range,
  takeUntilInclusive,
  toArray,
  toAsync,
} from "../../src/index";
import { Concurrent } from "../../src/Lazy/concurrent";
import { generatorMock } from "../utils";

describe("takeUntilInclusive", function () {
  describe("sync", function () {
    it("should be able to take the element until the callback result is truthy", function () {
      const res = [];
      for (const item of takeUntilInclusive((a) => a % 2 === 0, [1, 2, 3, 4])) {
        res.push(item);
      }
      expect(res).toEqual([1, 2]);

      const res1 = toArray(
        takeUntilInclusive((a) => a % 2 === 0, [1, 2, 3, 4]),
      );
      expect(res1).toEqual([1, 2]);

      const res2 = toArray(takeUntilInclusive((a) => a > 5, [1, 2, 3, 4]));
      expect(res2).toEqual([1, 2, 3, 4]);
    });

    it("should throw an erorr when the callback is asynchronous", function () {
      const res = () => [
        ...takeUntilInclusive(async (a) => a % 2 === 0, [1, 2, 3, 4]),
      ];
      expect(res).toThrowError(new AsyncFunctionException());
    });

    it("should be able to be used as a curried function in the pipeline", function () {
      const res = pipe(
        [1, 2, 3, 4],
        map((a) => a + 10),
        filter((a) => a % 2 === 0),
        takeUntilInclusive((a) => a > 12),
        toArray,
      );

      expect(res).toEqual([12, 14]);
    });

    it("should be able to be used as a chaining method in the `fx`", function () {
      const res = fx([1, 2, 3, 4])
        .map((a) => a + 10)
        .filter((a) => a % 2 === 0)
        .takeUntilInclusive((a) => a > 12)
        .toArray();

      expect(res).toEqual([12, 14]);
    });
  });

  describe("async", function () {
    it("should be able to take the element until the callback result is truthy", async function () {
      const res = [];
      // prettier-ignore
      for await (const item of takeUntilInclusive((a) => a % 2 === 0, toAsync([1, 2, 3, 4]))) {
      res.push(item);
    }
      expect(res).toEqual([1, 2]);

      // prettier-ignore
      const res1 = await toArray(takeUntilInclusive((a) => a % 2 === 0, toAsync([1, 2, 3, 4])));
      expect(res1).toEqual([1, 2]);

      const res2 = await toArray(
        takeUntilInclusive((a) => a > 5, toAsync([1, 2, 3, 4])),
      );
      expect(res2).toEqual([1, 2, 3, 4]);
    });

    it("should be able to take the element until the async callback result is truthy", async function () {
      const res = [];
      // prettier-ignore
      for await (const item of takeUntilInclusive((a) => a % 2 === 0, toAsync([1, 2, 3, 4]))) {
      res.push(item);
    }
      expect(res).toEqual([1, 2]);

      // prettier-ignore
      const res1 = await toArray(takeUntilInclusive(async(a) => a % 2 === 0, toAsync([1, 2, 3, 4])));
      expect(res1).toEqual([1, 2]);

      // prettier-ignore
      const res2 = await toArray(takeUntilInclusive(async(a) => a > 5, toAsync([1, 2, 3, 4])));
      expect(res2).toEqual([1, 2, 3, 4]);
    });

    it("should be able to be used as a curried function in the pipeline", async function () {
      const res = await pipe(
        toAsync([1, 2, 3, 4]),
        map((a) => a + 10),
        filter((a) => a % 2 === 0),
        takeUntilInclusive((a) => a > 12),
        toArray,
      );

      expect(res).toEqual([12, 14]);
    });

    it("should be able to be used as a chaining method in the `fx`", async function () {
      const res = await fx(toAsync([1, 2, 3, 4]))
        .map((a) => a + 10)
        .filter((a) => a % 2 === 0)
        .takeUntilInclusive((a) => a > 12)
        .toArray();

      expect(res).toEqual([12, 14]);
    });

    it("should be able to take the element", async function () {
      const fn = jest.fn();
      const res = await pipe(
        toAsync([3, 3, 1, 0, 0]),
        peek(fn),
        map((a) => delay(100, a)),
        takeUntilInclusive((a) => a < 3),
        toArray,
      );

      expect(fn).toHaveBeenCalledTimes(3);
      expect(res).toEqual([3, 3, 1]);
    }, 350);

    it("should be able to take the element until the callback result is truthy concurrently", async function () {
      const res = await pipe(
        toAsync(range(1, 20)),
        takeUntilInclusive((a) => a > 12),
        concurrent(4),
        toArray,
      );

      expect(res).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    });

    it("should be consumed 'AsyncIterable' as many times as called with 'next'", async function () {
      const res = pipe(
        toAsync(range(1, 500)),
        map((a) => delay(100, a + 10)),
        takeUntilInclusive((a) => a > 14),
        concurrent(2),
      );

      const { value: v1 } = await res.next();
      const { value: v2 } = await res.next();
      const { value: v3 } = await res.next();
      const { value: v4 } = await res.next();
      const { value: v5 } = await res.next();
      const { value: v6 } = await res.next();

      expect(v1 + v2 + v3 + v4 + v5).toEqual(11 + 12 + 13 + 14 + 15);
      expect(v6).toEqual(undefined);
    }, 350);

    it("should be consumed concurrently", async function () {
      const res = await pipe(
        toAsync(range(1, 500)),
        map((a) => delay(100, a + 10)),
        filter((a) => a % 2 === 0),
        takeUntilInclusive((a) => a > 20),
        concurrent(2),
        toArray,
      );
      expect(res).toEqual([12, 14, 16, 18, 20, 22]);
    }, 850);

    it("should be able to take the element until the async callback result is truthy concurrently", async function () {
      const res1 = await pipe(
        toAsync([6, 3, 1]),
        takeUntilInclusive((a) => delay(a * 10, a % 3 === 0)),
        concurrent(2),
        toArray,
      );
      expect(res1).toEqual([6]);

      const res2 = await pipe(
        toAsync([5, 6, 1, 2]),
        takeUntilInclusive((a) => delay(a * 10, a % 3 === 0)),
        concurrent(4),
        toArray,
      );
      expect(res2).toEqual([5, 6]);
    });

    it("should be passed concurrent object when job works concurrently", async function () {
      const mock = generatorMock();
      const iter = takeUntilInclusive((a) => a, mock);
      const concurrent = Concurrent.of(2) as any;

      await iter.next(concurrent);
      expect((mock as any).getConcurrent()).toEqual(concurrent);
    });

    it("should be able to handle an error when asynchronous", async function () {
      await expect(
        pipe(
          range(Infinity),
          toAsync,
          map((a) => delay(100, a + 10)),
          filter((a) => a % 2 === 0),
          takeUntilInclusive((a) => {
            if (a > 15) {
              throw new Error("err");
            }
            return false;
          }),
          concurrent(5),
          toArray,
        ),
      ).rejects.toThrow("err");
    }, 350);

    it("should be controlled the order when concurrency", async function () {
      const res = await pipe(
        toAsync(
          (function* () {
            yield delay(500, 1);
            yield delay(400, 2);
            yield delay(300, 3);
            yield delay(200, 4);
            yield delay(100, 5);
            yield delay(500, 6);
            yield delay(400, 7);
            yield delay(300, 8);
            yield delay(200, 9);
          })(),
        ),
        takeUntilInclusive((a) => a > 8),
        concurrent(5),
        toArray,
      );
      expect(res).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    }, 1050);
  });
});
