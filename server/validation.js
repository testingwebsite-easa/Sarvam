import fs from 'node:fs';
import { z } from 'zod';

const catalogRaw = fs.readFileSync(
  new URL('../src/config/eventsCatalog.json', import.meta.url),
  'utf8'
);
export const defaultEventsCatalog = JSON.parse(catalogRaw);

const scheduleRaw = fs.readFileSync(
  new URL('../src/config/scheduleSeed.json', import.meta.url),
  'utf8'
);
export const defaultScheduleData = JSON.parse(scheduleRaw);

const ALLOWED_YEARS = ['I Year', 'II Year', 'III Year', 'IV Year', 'V Year', 'PG / Masters'];
const ALLOWED_TOPICS = ['General Query', 'Event Rules', 'Sponsorship & Partners', 'Group Contingent'];
const ALLOWED_EVENT_CATEGORIES = [
  'Performing Arts',
  'Stage & Theatre',
  'Visual & Fine Arts',
  'Digital & Technical',
];
const ALLOWED_IMAGE_KEYS = [
  'solo-dance',
  'group-dance',
  'solo-singing',
  'battle-of-bands',
  'fashion-show',
  'photography',
  'short-film',
  'mime',
  'drama',
  'drawing',
  'rangoli',
  'gaming',
  'technical-events',
];

export function createUniqueEventSlug(title, existingEvents) {
  const base =
    String(title || 'event')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'custom-event';

  const used = new Set((existingEvents || []).map((e) => e.id));
  if (!used.has(base)) return base;
  let counter = 2;
  while (used.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

const sanitizePlainText = (val) =>
  String(val || '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function buildRegistrationSchema(eventsById) {
  return z
    .object({
      studentName: z
        .string()
        .transform(sanitizePlainText)
        .pipe(
          z
            .string()
            .min(2, 'Enter at least 2 characters for full name.')
            .max(100, 'Name is too long.')
        ),
      collegeName: z
        .string()
        .transform(sanitizePlainText)
        .pipe(z.string().min(3, 'Enter your full college or university name.').max(150)),
      department: z
        .string()
        .transform(sanitizePlainText)
        .pipe(z.string().min(2, 'Enter your department (e.g., CSE, ECE, Visual Comm).').max(80)),
      yearOfStudy: z.enum(ALLOWED_YEARS, {
        error: 'Select a valid year of study.',
      }),
      email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(150),
      mobile: z
        .string()
        .trim()
        .refine((val) => {
          const digits = val.replace(/\D/g, '');
          return digits.length >= 10 && digits.length <= 13;
        }, 'Enter a valid 10-digit mobile number.'),
      eventId: z.string().trim().optional().default(''),
      teamName: z.string().optional().default('').transform(sanitizePlainText),
      teamMembers: z
        .array(
          z.object({
            name: z.string().transform(sanitizePlainText),
            department: z.string().optional().default('').transform(sanitizePlainText),
          })
        )
        .optional()
        .default([]),
      events: z
        .array(
          z.object({
            eventId: z.string().trim().min(1, 'Select an event category.'),
            teamName: z.string().optional().default('').transform(sanitizePlainText),
            teamMembers: z
              .array(
                z.object({
                  name: z.string().transform(sanitizePlainText),
                  department: z.string().optional().default('').transform(sanitizePlainText),
                })
              )
              .optional()
              .default([]),
          })
        )
        .max(25, 'Too many events in a single registration.')
        .optional()
        .default([]),
      paymentMethod: z
        .enum(['UPI', 'Card', 'NetBanking', 'Desk Verification', 'Not Required'])
        .optional()
        .default('Not Required'),
      paymentReference: z.string().optional().default('').transform(sanitizePlainText),
      acceptedGuidelines: z.literal(true, {
        error: 'Please accept the festival code of conduct and rulebook.',
      }),
    })
    .superRefine((data, ctx) => {
      const entries =
        Array.isArray(data.events) && data.events.length > 0
          ? data.events
          : data.eventId
          ? [
              {
                eventId: data.eventId,
                teamName: data.teamName,
                teamMembers: data.teamMembers,
              },
            ]
          : [];

      if (entries.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['eventId'],
          message: 'Select at least one event to proceed.',
        });
        return;
      }

      const seenEventIds = new Set();
      let anyPaidRequired = false;

      entries.forEach((entry, idx) => {
        if (seenEventIds.has(entry.eventId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['eventId'],
            message: 'Duplicate event selected in the same registration.',
          });
          return;
        }
        seenEventIds.add(entry.eventId);

        const ev = eventsById.get(entry.eventId);
        if (!ev) {
          ctx.addIssue({
            code: 'custom',
            path: ['eventId'],
            message: 'Selected event is not part of the active SARVAM 2027 catalog.',
          });
          return;
        }

        if (ev.paymentRequired && Number(ev.feeAmount) > 0) {
          anyPaidRequired = true;
        }

        const activeMembers = (entry.teamMembers || []).filter((m) => m.name.length >= 2);
        if (ev.isTeam && ev.minTeamSize > 1) {
          if (!entry.teamName || entry.teamName.length < 2) {
            ctx.addIssue({
              code: 'custom',
              path: entries.length > 1 ? ['events', idx, 'teamName'] : ['teamName'],
              message: `Team name is required for ${ev.title}.`,
            });
          }
          const totalCount = 1 + activeMembers.length;
          if (totalCount < ev.minTeamSize) {
            ctx.addIssue({
              code: 'custom',
              path: entries.length > 1 ? ['events', idx, 'teamMembers'] : ['teamMembers'],
              message: `${ev.title} requires at least ${ev.minTeamSize} participants (add ${
                ev.minTeamSize - totalCount
              } more team member${ev.minTeamSize - totalCount === 1 ? '' : 's'}).`,
            });
          }
          if (totalCount > ev.maxTeamSize) {
            ctx.addIssue({
              code: 'custom',
              path: entries.length > 1 ? ['events', idx, 'teamMembers'] : ['teamMembers'],
              message: `${ev.title} allows a maximum of ${ev.maxTeamSize} participants.`,
            });
          }
        }
      });

      if (anyPaidRequired) {
        if (!data.paymentReference || data.paymentReference.length < 6) {
          ctx.addIssue({
            code: 'custom',
            path: ['paymentReference'],
            message: 'Enter a valid UPI / payment reference ID (minimum 6 characters).',
          });
        }
      } else if (
        ['UPI', 'Card', 'NetBanking'].includes(data.paymentMethod) &&
        (!data.paymentReference || data.paymentReference.length < 6)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['paymentReference'],
          message: 'Enter a valid payment reference / transaction ID (minimum 6 characters).',
        });
      }
    });
}

export const inquirySchema = z.object({
  name: z
    .string()
    .transform(sanitizePlainText)
    .pipe(z.string().min(2, 'Enter your name.').max(100)),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(150),
  organization: z.string().optional().default('').transform(sanitizePlainText),
  topic: z.enum(ALLOWED_TOPICS, {
    error: 'Select a valid inquiry topic.',
  }),
  message: z
    .string()
    .transform(sanitizePlainText)
    .pipe(z.string().min(10, 'Please enter at least 10 characters in your message.').max(1200)),
});

export const loginSchema = z.object({
  username: z.string().trim().min(2, 'Enter username.').max(64),
  password: z.string().min(4, 'Enter password.').max(128),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(4, 'Enter current password.'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128)
      .regex(/[A-Za-z]/, 'New password must include at least one letter.')
      .regex(/\d/, 'New password must include at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New password confirmation does not match.',
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ['newPassword'],
    message: 'New password must differ from current password.',
  });

export const unblockIpSchema = z.object({
  ipAddress: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F:.]{3,45}$/, 'Provide a valid IPv4 or IPv6 address.'),
});

export function buildCheckoutOrderSchema(eventsById) {
  return z
    .object({
      studentName: z
        .string()
        .transform(sanitizePlainText)
        .pipe(
          z
            .string()
            .min(2, 'Enter at least 2 characters for full name.')
            .max(100, 'Name is too long.')
        ),
      collegeName: z
        .string()
        .transform(sanitizePlainText)
        .pipe(z.string().min(3, 'Enter your full college or university name.').max(150)),
      department: z
        .string()
        .transform(sanitizePlainText)
        .pipe(z.string().min(2, 'Enter your department (e.g., CSE, ECE, Visual Comm).').max(80)),
      yearOfStudy: z.enum(ALLOWED_YEARS, {
        error: 'Select a valid year of study.',
      }),
      email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(150),
      mobile: z
        .string()
        .trim()
        .refine((val) => {
          const digits = val.replace(/\D/g, '');
          return digits.length >= 10 && digits.length <= 13;
        }, 'Enter a valid 10-digit mobile number.'),
      events: z
        .array(
          z.object({
            eventId: z.string().trim().min(1, 'Select an event category.'),
            teamName: z.string().optional().default('').transform(sanitizePlainText),
            teamMembers: z
              .array(
                z.object({
                  name: z.string().transform(sanitizePlainText),
                  department: z.string().optional().default('').transform(sanitizePlainText),
                })
              )
              .optional()
              .default([]),
          })
        )
        .min(1, 'Select at least one event to proceed.')
        .max(25, 'Too many events in a single registration.'),
      acceptedGuidelines: z.literal(true, {
        error: 'Please accept the festival code of conduct and rulebook.',
      }),
      idempotencyKey: z.string().trim().max(128).optional().default(''),
    })
    .superRefine((data, ctx) => {
      const seen = new Set();
      data.events.forEach((entry, idx) => {
        if (seen.has(entry.eventId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['eventId'],
            message: 'Duplicate event selected in the same registration.',
          });
          return;
        }
        seen.add(entry.eventId);

        const ev = eventsById.get(entry.eventId);
        if (!ev) {
          ctx.addIssue({
            code: 'custom',
            path: ['eventId'],
            message: 'Selected event is not part of the active SARVAM 2027 catalog.',
          });
          return;
        }
        if (ev.isActive === false) {
          ctx.addIssue({
            code: 'custom',
            path: ['eventId'],
            message: `${ev.title} registration is currently disabled by organizers.`,
          });
          return;
        }
        if (!(Number(ev.feeAmount) > 0)) {
          ctx.addIssue({
            code: 'custom',
            path: ['eventId'],
            message: `${ev.title} does not have a valid payable registration fee configured.`,
          });
          return;
        }

        const activeMembers = (entry.teamMembers || []).filter((m) => m.name.length >= 2);
        if (ev.isTeam && ev.minTeamSize > 1) {
          if (!entry.teamName || entry.teamName.length < 2) {
            ctx.addIssue({
              code: 'custom',
              path: ['events', idx, 'teamName'],
              message: `Team name is required for ${ev.title}.`,
            });
          }
          const totalCount = 1 + activeMembers.length;
          if (totalCount < ev.minTeamSize) {
            ctx.addIssue({
              code: 'custom',
              path: ['events', idx, 'teamMembers'],
              message: `${ev.title} requires at least ${ev.minTeamSize} participants (add ${
                ev.minTeamSize - totalCount
              } more team member${ev.minTeamSize - totalCount === 1 ? '' : 's'}).`,
            });
          }
          if (totalCount > ev.maxTeamSize) {
            ctx.addIssue({
              code: 'custom',
              path: ['events', idx, 'teamMembers'],
              message: `${ev.title} allows a maximum of ${ev.maxTeamSize} participants.`,
            });
          }
        }
      });
    });
}

export const verifyOrderSchema = z.object({
  orderId: z
    .string()
    .trim()
    .regex(/^SARVAM27-ORDER-[A-Z0-9_-]{6,32}$/i, 'Invalid SARVAM 2027 Cashfree Order ID.'),
});

export const passCheckInSchema = z.object({
  registrationCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^SRV27-[A-Z0-9-]{4,24}$/,
      'Enter a valid SARVAM 2027 Pass Code (e.g., SRV27-XXXX-XXXX).'
    ),
});

export const eventUpdateSchema = z
  .object({
    title: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(80)),
    tagline: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(120)),
    category: z.enum(ALLOWED_EVENT_CATEGORIES),
    participationType: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(60)),
    isTeam: z.boolean(),
    minTeamSize: z.coerce.number().int().min(1).max(30),
    maxTeamSize: z.coerce.number().int().min(1).max(30),
    feeAmount: z.union([z.null(), z.coerce.number().min(0).max(50000)]),
    feeDisplay: z.string().transform(sanitizePlainText).pipe(z.string().min(1).max(60)),
    paymentRequired: z.boolean(),
    capacity: z.coerce.number().int().min(1).max(10000).optional().default(100),
    isActive: z.boolean().optional().default(true),
    scheduleDay: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(60)),
    timeSlot: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(100)),
    venue: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(120)),
    duration: z.string().transform(sanitizePlainText).pipe(z.string().min(1).max(60)),
    eligibility: z.string().transform(sanitizePlainText).pipe(z.string().min(5).max(300)),
    description: z.string().transform(sanitizePlainText).pipe(z.string().min(10).max(600)),
    rules: z.array(z.string().transform(sanitizePlainText)).min(1, 'Provide at least 1 rule.'),
    imageKey: z.enum(ALLOWED_IMAGE_KEYS).optional(),
    accent: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Accent must be a valid hex color.')
      .optional(),
    coordinator: z.object({
      name: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(100)),
      role: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(80)),
      contact: z.string().transform(sanitizePlainText).pipe(z.string().min(3).max(150)),
    }),
  })
  .refine((d) => d.maxTeamSize >= d.minTeamSize, {
    path: ['maxTeamSize'],
    message: 'Max team size must be greater than or equal to min team size.',
  });

export const scheduleUpdateSchema = z.object({
  configNote: z.string().transform(sanitizePlainText).pipe(z.string().min(4).max(250)),
  days: z
    .array(
      z.object({
        id: z.string().transform(sanitizePlainText).pipe(z.string().min(1).max(40)),
        label: z.string().transform(sanitizePlainText).pipe(z.string().min(1).max(40)),
        title: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(100)),
        dateLabel: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(100)),
        accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Accent must be a valid hex color.'),
        items: z.array(
          z.object({
            id: z.string().transform(sanitizePlainText).pipe(z.string().min(1).max(60)),
            timeSlot: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(80)),
            title: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(120)),
            venue: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(120)),
            category: z.string().transform(sanitizePlainText).pipe(z.string().min(2).max(60)),
            description: z.string().transform(sanitizePlainText).pipe(z.string().min(4).max(360)),
            highlight: z.boolean(),
          })
        ),
      })
    )
    .min(1),
});

export function formatZodErrors(zodError) {
  const fieldErrors = {};
  for (const issue of zodError.issues || []) {
    const fullKey = issue.path?.length ? issue.path.map(String).join('.') : '_form';
    const rootKey = issue.path?.[0] ? String(issue.path[0]) : '_form';
    if (!fieldErrors[fullKey]) {
      fieldErrors[fullKey] = issue.message;
    }
    if (!fieldErrors[rootKey]) {
      fieldErrors[rootKey] = issue.message;
    }
  }
  return fieldErrors;
}
