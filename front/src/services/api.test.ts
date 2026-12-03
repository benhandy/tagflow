import type { AxiosInstance } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';

import { apiClient } from './api';

describe('ApiClient authentication', () => {
  const instance = (apiClient as unknown as { api: AxiosInstance }).api;
  const originalAdapter = instance.defaults.adapter;

  afterEach(() => {
    localStorage.removeItem('token');
    instance.defaults.adapter = originalAdapter;
  });

  it('adds the saved bearer token to API requests', async () => {
    localStorage.setItem('token', 'test-session-token');
    let authorization: string | undefined;

    instance.defaults.adapter = async (config) => {
      const header = config.headers.get('Authorization');
      authorization = typeof header === 'string' ? header : undefined;
      return {
        data: [],
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await apiClient.getProjects();

    expect(authorization).toBe('Bearer test-session-token');
  });

  it('sends one document using the dedicated multipart upload endpoint', async () => {
    const file = new File(['short text'], 'note.txt', { type: 'text/plain' });
    let requestUrl: string | undefined;
    let submittedFile: FormDataEntryValue | null = null;

    instance.defaults.adapter = async (config) => {
      requestUrl = config.url;
      submittedFile = (config.data as FormData).get('file');
      return {
        data: { id: 'new-document' },
        status: 201,
        statusText: 'Created',
        headers: {},
        config,
      };
    };

    const response = await apiClient.uploadTextDocument('project-id', file);

    expect(requestUrl).toBe('/api/projects/project-id/documents');
    expect(submittedFile).toBeInstanceOf(File);
    expect((submittedFile as File).name).toBe(file.name);
    expect(response).toEqual({ id: 'new-document' });
  });
});
