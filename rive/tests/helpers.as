import { Expect } from "rive/test";

/// Asserts that `actual` is within `tolerance` of the number the web game produced.
@editTime
export function near(expect: Expect, actual: f64, want: f64, tolerance: f64 = 0.000001): void {
    expect.that(Math.abs(actual - want)).lessThanOrEqual(tolerance);
}
