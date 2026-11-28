export const MAX_GROUP_NAME_LENGTH = 32;

export type GroupNameValidation =
  | { valid: true; name: string }
  | { valid: false; message: string };

export function validateGroupName(name: string): GroupNameValidation {
  const normalizedName = name.trim();

  if (!normalizedName) {
    return { valid: false, message: "請輸入小組名稱" };
  }

  if (normalizedName.length > MAX_GROUP_NAME_LENGTH) {
    return {
      valid: false,
      message: `小組名稱不可超過 ${MAX_GROUP_NAME_LENGTH} 個字`,
    };
  }

  return { valid: true, name: normalizedName };
}
