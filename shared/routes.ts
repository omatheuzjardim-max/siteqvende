import { z } from 'zod';
import { insertContactSchema, insertNewsletterSchema, contactSubmissions, newsletterSubscribers } from './schema';

export const api = {
  contact: {
    submit: {
      method: 'POST' as const,
      path: '/api/contact',
      input: insertContactSchema,
      responses: {
        201: z.custom<typeof contactSubmissions.$inferSelect>(),
        400: z.object({ message: z.string() }),
        500: z.object({ message: z.string() }),
      },
    },
  },
  newsletter: {
    subscribe: {
      method: 'POST' as const,
      path: '/api/newsletter',
      input: insertNewsletterSchema,
      responses: {
        201: z.custom<typeof newsletterSubscribers.$inferSelect>(),
        400: z.object({ message: z.string() }),
        409: z.object({ message: z.string() }), // Conflict/Duplicate
      },
    },
  },
};
