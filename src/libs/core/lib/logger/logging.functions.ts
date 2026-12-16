export function error(message: unknown, messageContext?: object): void {
    // eslint-disable-next-line no-console
    console.error(message, ...(messageContext ? [messageContext] : []))
}
