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
});
