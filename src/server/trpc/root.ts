import { accompagnementRouter } from '@/features/accompagnement/server/accompagnement-router';
import { accountRouter } from '@/features/auth/server/account-router';
import { overviewRouter } from '@/features/dashboard/server/overview-router';
import { authRouter } from '@/features/auth/server/auth-router';
import { blogRouter } from '@/features/blog/server/blog-router';
import { budgetRouter } from '@/features/budget/server/budget-router';
import { checklistRouter } from '@/features/checklist/server/checklist-router';
import { clientFormsRouter } from '@/features/client-forms/server/client-forms-router';
import { crsRouter } from '@/features/crs/server/crs-router';
import { documentServicesRouter } from '@/features/document-services/server/document-services-router';
import { accountsRouter } from '@/features/accounts/server/accounts-router';
import { consultationAdminRouter } from '@/features/consultation/server/consultation-admin-router';
import { consultationSpaceRouter } from '@/features/consultation/server/consultation-space-router';
import { consultationRouter } from '@/features/consultation/server/consultation-router';
import { promoCodesRouter } from '@/features/consultation/server/promo-router';
import { aiRouter } from '@/features/ai/server/ai-router';
import { cnpRouter } from '@/features/cnp/server/cnp-router';
import { creditsRouter } from '@/features/credits/server/credits-router';
import { contractsRouter } from '@/features/contracts/server/contracts-router';
import { invoicesRouter } from '@/features/invoices/server/invoices-router';
import { loeRouter } from '@/features/loe/server/loe-router';
import { meetingsRouter } from '@/features/meetings/server/meetings-router';
import { pdfToolsRouter } from '@/features/pdf-tools/server/history-router';
import { notificationsRouter } from '@/features/notifications/server/notifications-router';
import { dossiersRouter } from '@/features/dossiers/server/dossiers-router';
import { drawsRouter } from '@/features/draws/server/draws-router';
import { financesRouter } from '@/features/finances/server/finances-router';
import { parcoursRouter } from '@/features/parcours/server/parcours-router';
import { reportsRouter } from '@/features/reports/server/reports-router';
import { signaturesRouter } from '@/features/signatures/server/signatures-router';

import { healthRouter } from './routers/health';
import { createCallerFactory, createTRPCRouter } from './trpc';

/**
 * The root tRPC router. Feature routers are mounted here as the app grows.
 */
export const appRouter = createTRPCRouter({
  accompagnement: accompagnementRouter,
  auth: authRouter,
  account: accountRouter,
  overview: overviewRouter,
  blog: blogRouter,
  budget: budgetRouter,
  checklist: checklistRouter,
  clientForms: clientFormsRouter,
  consultation: consultationRouter,
  consultationAdmin: consultationAdminRouter,
  consultationSpace: consultationSpaceRouter,
  promoCodes: promoCodesRouter,
  contracts: contractsRouter,
  cnp: cnpRouter,
  credits: creditsRouter,
  ai: aiRouter,
  crs: crsRouter,
  documentServices: documentServicesRouter,
  dossiers: dossiersRouter,
  finances: financesRouter,
  accounts: accountsRouter,
  invoices: invoicesRouter,
  loe: loeRouter,
  meetings: meetingsRouter,
  notifications: notificationsRouter,
  pdfTools: pdfToolsRouter,
  reports: reportsRouter,
  draws: drawsRouter,
  health: healthRouter,
  parcours: parcoursRouter,
  signatures: signaturesRouter,
});

export type AppRouter = typeof appRouter;

/**
 * Server-side caller, for invoking procedures without an HTTP round-trip (RSCs,
 * tests, background jobs).
 */
export const createCaller = createCallerFactory(appRouter);
