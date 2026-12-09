import { z } from 'zod';
import { storiesSchema } from './editorial';
import { parseNavigationLinks } from './navigation-links';
const safeUrl = z.union([
  z.literal(''),
  z.url().refine((s) => s.startsWith('https://'), 'Use an HTTPS URL'),
]);
const navLinks = z
  .string()
  .max(4800)
  .refine((source) => {
    try {
      return parseNavigationLinks(source).length <= 16;
    } catch {
      return false;
    }
  }, 'Use up to 16 label | URL lines with relative paths or HTTPS links.')
  .optional()
  .default('');
export const contentSchema = z.object({
  headerLinks: navLinks,
  footerLinks: navLinks,
  faqCopy: z.string().max(10000).optional().default(''),
  cancellationPolicy: z.string().max(10000).optional().default(''),
  sizeGuide: z.string().max(10000).optional().default(''),
  manifesto: z.string().max(10000).optional().default(''),
  hideNewsletter: z.enum(['', 'hide']).optional().default(''),
  announcement: z.string().max(180),
  heroTitle: z.string().max(100),
  heroCopy: z.string().max(250),
  heroImage: safeUrl,
  campaignImage: safeUrl,
  about: z.string().max(5000),
  contactEmail: z.union([z.literal(''), z.email()]),
  instagram: safeUrl,
  youtube: safeUrl,
  shippingPolicy: z.string().max(20000),
  returnsPolicy: z.string().max(20000),
  privacyPolicy: z.string().max(20000),
  termsPolicy: z.string().max(20000),
  editorialStories: z
    .string()
    .max(100000)
    .refine((value) => {
      try {
        return storiesSchema.safeParse(JSON.parse(value)).success;
      } catch {
        return false;
      }
    }, 'Invalid editorial stories')
    .optional()
    .default('[]'),
  upcomingDropTitle: z.string().max(180).optional().default(''),
  upcomingDropDate: z
    .string()
    .refine((value) => !value || !Number.isNaN(Date.parse(value)), 'Invalid release date')
    .optional()
    .default(''),
  upcomingDropImage: safeUrl.optional().default(''),
  upcomingDropCopy: z.string().max(2000).optional().default(''),
});
