import { VedikaClient } from '../../src/client';
import type { AnswerFile, ChatPass, ChatPassFile, StreamEvent } from '../../src/index';

export async function downloadAll(client: VedikaClient): Promise<Uint8Array[]> {
  const answer = await client.askQuestion({ question: 'q' } as never);
  return Promise.all((answer.files ?? []).map((file) => client.downloadFile(file.id)));
}

export function idOfStreamedFile(event: StreamEvent): string | undefined {
  return event.type === 'file' ? event.data.id : undefined;
}

export const sent: AnswerFile = { format: 'file', id: 'file_1', title: 'dates.csv', mimeType: 'text/csv', sizeBytes: 12 };
export const bare: AnswerFile = { format: 'file', id: 'file_2', title: 'chart.pdf' };
export const inBox: ChatPassFile = { format: 'file', title: 'dates.csv', download: 'sealed' };

// @ts-expect-error The API no longer sends file content for your app to build.
export const old: AnswerFile = { format: 'word', title: 't', text: 'x' };

export function questionsOf(pass: ChatPass): unknown {
  // @ts-expect-error The pass reply holds no count of questions.
  return pass.maxQuestions;
}
