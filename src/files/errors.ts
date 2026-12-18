export interface FileOperationError {
  code: string;
  message: string;
}

export function isFileOperationError(value: unknown): value is FileOperationError {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { code?: unknown; message?: unknown };
  return typeof candidate.code === 'string' && typeof candidate.message === 'string';
}

export function fileErrorCode(error: unknown): string | null {
  return isFileOperationError(error) ? error.code : null;
}

export function fileErrorMessage(error: unknown): string {
  if (isFileOperationError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Ha ocurrido un error inesperado al acceder al archivo.';
}
