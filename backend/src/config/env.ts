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
  DEV_EMPLOYEE_ID: z.string().default('tenant-dev:employee-su-myat-noe'),
  DEV_EMPLOYEE_NAME: z.string().default('Su Myat Noe'),
  DEV_EMPLOYEE_DEPARTMENT: z.string().default('People Team'),
  DEV_ADMIN: z.enum(['true', 'false']).default('true'),
  POWER_AUTOMATE_ENABLED: z.enum(['true', 'false']).default('false'),
  POWER_AUTOMATE_URL: z.string().default(''),
  POWER_AUTOMATE_SECRET: z.string().default(''),
  THRIVE_STORAGE_FILE: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${z.prettifyError(parsed.error)}`);
}

export const env = {
  ...parsed.data,
  cosmosEnabled: parsed.data.COSMOS_ENABLED === 'true',
  entraEnabled: parsed.data.ENTRA_ENABLED === 'true',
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
