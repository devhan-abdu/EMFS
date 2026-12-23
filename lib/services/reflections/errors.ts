export type ReflectionErrorCode =
  | 'NO_ACTIVE_BATCH'
  | 'NO_ACTIVE_PACE_GROUP'
  | 'BOOK_NOT_ELIGIBLE'
  | 'DUPLICATE_REFLECTION'
  | 'INVALID_INPUT';

export class ReflectionError extends Error {
  code: ReflectionErrorCode;
  field?: string;

  constructor(code: ReflectionErrorCode, message: string, field?: string) {
    super(message);
    this.code = code;
    this.field = field;
    this.name = 'ReflectionError';
  }
}
