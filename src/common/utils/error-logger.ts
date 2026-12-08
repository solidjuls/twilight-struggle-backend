export function logError(error: unknown, endpoint: string): void {
  const message = error instanceof Error
    ? (error.stack || error.message)
    : String(error);

  console.error(JSON.stringify({
    severity: 'ERROR',
    endpoint,
    message,
  }));
}
