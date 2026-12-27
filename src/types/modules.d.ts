declare module 'mammoth' {
  export function extractRawText(options: { buffer: Buffer }): Promise<{ value: string }>;
  export function convertToMarkdown(options: { buffer: Buffer }): Promise<{ value: string }>;
}
