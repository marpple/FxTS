import { apply, map, pipe, range, toArray } from "../src";
import * as Test from "../src/types/Test";

const { checks, check } = Test;

const res1 = apply(Math.max, [1, 2, 3, 4, 5]);
const res2 = pipe(range(1, 6), toArray, apply(Math.max));

const repeat = (text: string, count: number) => text.repeat(count);
const args = ["a", 2] as const;
const direct = apply(repeat, args);
const curried = apply(repeat)(args);
const mapped = pipe([args], map(apply(repeat)), toArray);

// @ts-expect-error The argument order must match the function parameters.
apply(repeat)([2, "a"] as const);
// @ts-expect-error The count is required.
apply(repeat, ["a"] as const);

checks([
  check<typeof res1, ReturnType<typeof Math.max>, Test.Pass>(),
  check<typeof res2, ReturnType<typeof Math.max>, Test.Pass>(),
  check<typeof direct, string, Test.Pass>(),
  check<typeof curried, string, Test.Pass>(),
  check<typeof mapped, string[], Test.Pass>(),
]);
