import serverless from 'serverless-http';
import { createApp } from '../../server';

type ServerlessHandler = ReturnType<typeof serverless>;

let cachedHandler: ServerlessHandler | null = null;

export const handler = async (event: unknown, context: unknown) => {
  if (!cachedHandler) {
    const app = await createApp({ serverless: true });
    cachedHandler = serverless(app);
  }
  return cachedHandler(event as never, context as never);
};
