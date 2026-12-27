import { parseDocument, type ParseDocumentOptions } from './documentParser';
import { chunkDocument } from './chunker';

export async function readDocument(options: ParseDocumentOptions, chunk: boolean) {
  const parsedDoc = await parseDocument(options);
  return { parsedDoc, chunkResult: chunk ? chunkDocument(parsedDoc) : undefined };
}
