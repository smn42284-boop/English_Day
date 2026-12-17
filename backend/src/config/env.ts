import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_ORIGINS: z.string().default('http://localhost:8080,http://localhost:8081,http://localhost:8082,http://localhost:3000,http://localhost:5173,http://localhost:5174'),
  COSMOS_ENABLED: z.enum(['true', 'false']).default('false'),
  COSMOS_ENDPOINT: z.string().default(''),
  COSMOS_DATABASE_NAME: z.string().default('THRIVE'),
  COSMOS_KEY: z.string().default(''),
  ENTRA_ENABLED: z.enum(['true', 'false']).default('false'),
  ENTRA_TENANT_ID: z.string().trim().default(''),
  ENTRA_API_AUDIENCE: z.string().trim().default(''),
  ENTRA_ISSUER: z.string().trim().default(''),
  ENTRA_REQUIRED_SCOPE: z.string().trim().default(''),
  ENTRA_ADMIN_ROLE: z.string().trim().default(''),
  DEV_AUTH_ENABLED: z.enum(['true', 'false']).default('false'),
  DEV_EMPLOYEE_ID: z.string().default('tenant-dev:employee-su-myat-noe'),
  DEV_EMPLOYEE_NAME: z.string().default('Su Myat Noe'),
  DEV_EMPLOYEE_DEPARTMENT: z.string().default('People Team'),
  DEV_ADMIN: z.enum(['true', 'false']).default('false'),
  POWER_AUTOMATE_ENABLED: z.enum(['true', 'false']).default('false'),
  POWER_AUTOMATE_URL: z.string().default(''),
  POWER_AUTOMATE_SECRET: z.string().default(''),
  THRIVE_STORAGE_FILE: z.string().default(''),
}).superRefine((config, context) => {
  const entraEnabled = config.ENTRA_ENABLED === 'true';
  const devAuthEnabled = config.DEV_AUTH_ENABLED === 'true';

  if (entraEnabled) {
    const requiredSettings = [
      ['ENTRA_TENANT_ID', config.ENTRA_TENANT_ID],
      ['ENTRA_API_AUDIENCE', config.ENTRA_API_AUDIENCE],
      ['ENTRA_ISSUER', config.ENTRA_ISSUER],
      ['ENTRA_REQUIRED_SCOPE', config.ENTRA_REQUIRED_SCOPE],
      ['ENTRA_ADMIN_ROLE', config.ENTRA_ADMIN_ROLE],
    ] as const;

    for (const [key, value] of requiredSettings) {
      if (!value) {
        context.addIssue({ code: 'custom', path: [key], message: `${key} is required when ENTRA_ENABLED=true.` });
      }
    }

    if (config.ENTRA_TENANT_ID && !z.string().uuid().safeParse(config.ENTRA_TENANT_ID).success) {
      context.addIssue({ code: 'custom', path: ['ENTRA_TENANT_ID'], message: 'ENTRA_TENANT_ID must be a tenant GUID.' });
    }

    if (config.ENTRA_ISSUER) {
      const expectedIssuer = `https://login.microsoftonline.com/${config.ENTRA_TENANT_ID}/v2.0`;
      if (config.ENTRA_ISSUER !== expectedIssuer) {
        context.addIssue({ code: 'custom', path: ['ENTRA_ISSUER'], message: 'ENTRA_ISSUER must be the v2.0 issuer for ENTRA_TENANT_ID.' });
      }
    }

    if (devAuthEnabled) {
      context.addIssue({ code: 'custom', path: ['DEV_AUTH_ENABLED'], message: 'DEV_AUTH_ENABLED cannot be combined with ENTRA_ENABLED.' });
    }
  }

  if (config.NODE_ENV === 'production' && devAuthEnabled) {
    context.addIssue({ code: 'custom', path: ['DEV_AUTH_ENABLED'], message: 'DEV_AUTH_ENABLED is only allowed in development or test.' });
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${z.prettifyError(parsed.error)}`);
}

export const env = {
  ...parsed.data,
  cosmosEnabled: parsed.data.COSMOS_ENABLED === 'true',
  entraEnabled: parsed.data.ENTRA_ENABLED === 'true',
  entraTenantId: parsed.data.ENTRA_TENANT_ID,
  entraApiAudience: parsed.data.ENTRA_API_AUDIENCE,
  entraIssuer: parsed.data.ENTRA_ISSUER,
  entraRequiredScope: parsed.data.ENTRA_REQUIRED_SCOPE,
  entraAdminRole: parsed.data.ENTRA_ADMIN_ROLE,
  devAuthEnabled: parsed.data.DEV_AUTH_ENABLED === 'true',
  devEmployeeId: parsed.data.DEV_EMPLOYEE_ID,
  devEmployeeName: parsed.data.DEV_EMPLOYEE_NAME,
  devEmployeeDepartment: parsed.data.DEV_EMPLOYEE_DEPARTMENT,
  powerAutomateEnabled: parsed.data.POWER_AUTOMATE_ENABLED === 'true',
  devAdmin: parsed.data.DEV_ADMIN === 'true',
  frontendOrigins: parsed.data.FRONTEND_ORIGINS
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
};
