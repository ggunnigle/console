import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { ModelTotalsSchema } from "@/gen/mill/v1/mill_pb";
import { fmtUsd, sumTokens, sumUsd } from "./cost";

const total = (model: string, inputTokens: number, outputTokens: number) =>
  create(ModelTotalsSchema, { model, inputTokens: BigInt(inputTokens), outputTokens: BigInt(outputTokens) });

describe("sumTokens", () => {
  it("sums input and output tokens across every row", () => {
    expect(sumTokens([total("claude-opus-5", 100, 20), total("claude-opus-5", 50, 10)])).toBe(180);
  });

  it("is zero over no rows", () => {
    expect(sumTokens([])).toBe(0);
  });
});

describe("sumUsd", () => {
  it("is undefined when no row carries a priced model", () => {
    expect(sumUsd([total("claude-haiku-4-5-20251001", 1000, 100)])).toBeUndefined();
  });

  it("sums only the priced rows, skipping unpriced ones", () => {
    const priced = total("claude-opus-5", 1_000_000, 0); // $15/M in
    const unpriced = total("claude-haiku-4-5-20251001", 1_000_000, 0);
    expect(sumUsd([priced, unpriced])).toBe(15);
  });
});

describe("fmtUsd", () => {
  it("is an em dash when there is nothing to show", () => {
    expect(fmtUsd(undefined)).toBe("—");
  });

  it("scales precision down as the number grows", () => {
    expect(fmtUsd(1.234)).toBe("$1.23");
    expect(fmtUsd(12.34)).toBe("$12.3");
    expect(fmtUsd(123.4)).toBe("$123");
  });
});
