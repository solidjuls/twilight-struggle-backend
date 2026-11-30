export function logError(context: string, error: unknown): void {
  if (error && typeof error === 'object' && 'code' in error) {
    const prismaError = error as { code: string; message: string; meta?: unknown };
    console.error(`[${context}] Prisma error: code=${prismaError.code}, message=${prismaError.message}, meta=${JSON.stringify(prismaError.meta)}`);
  } else {
    console.error(`[${context}]`, error);
  }
}
