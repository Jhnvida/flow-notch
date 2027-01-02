export function logIpcError(context: string, error: unknown): void {
    if (import.meta.env.DEV) {
        console.warn(`[FlowNotch IPC] ${context}:`, error);
    }
}
