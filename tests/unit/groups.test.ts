import { describe, expect, it } from "vitest";
import { MAX_GROUP_NAME_LENGTH, validateGroupName } from "../../lib/groups";

describe("group name validation", () => {
  it("AC-3.1-2 rejects a blank group name", () => {
    expect(validateGroupName("   ")).toEqual({
      valid: false,
      message: "請輸入小組名稱",
    });
  });

  it("AC-3.1-2 rejects a name longer than the configured limit", () => {
    expect(validateGroupName("小".repeat(MAX_GROUP_NAME_LENGTH + 1))).toEqual({
      valid: false,
      message: `小組名稱不可超過 ${MAX_GROUP_NAME_LENGTH} 個字`,
    });
  });

  it("AC-3.1-1 trims and accepts a valid group name", () => {
    expect(validateGroupName("  週三讀書會  ")).toEqual({
      valid: true,
      name: "週三讀書會",
    });
  });
});
